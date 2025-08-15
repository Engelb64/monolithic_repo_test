// @ts-expect-error TS2305
import type { Dictionary } from "express-serve-static-core";
import { wordsToNumbers } from "jonrose-dev-words-to-numbers";
import _ from "lodash";

import type { ISearchListItemParams } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { ConditionOperator, LogicalOperator, type ICondition } from "@core/rule-builder";
import { ApiResponse } from "@core/service";

import { CIDElasticClient, VISIBILITY_RULES_INDEX, type IESListItem } from "../Elastic";
import { Fields } from "../Fields";
import type { ListItemRecord, ValidationProcessor } from "../importCSV/Types";
import { CanBeUsedOnType } from "../Snapshots";
import type { IFieldEvaluation, IFieldRecord } from "../Types";
import { forEachBatch, getConditionForRule } from "../utils";

enum MapConditionOperator {
  "greater than" = ConditionOperator.GT,
  "less than" = ConditionOperator.LT,
  "greater than or equal" = ConditionOperator.GTE,
  "less than or equal" = ConditionOperator.LTE,
  "is" = ConditionOperator.EQ,
  "is not" = ConditionOperator.NEQ,
}

const flippedConditionOperators = {
  [ConditionOperator.OF]: ConditionOperator.EQ,
  [ConditionOperator.NOF]: ConditionOperator.NEQ,
  [ConditionOperator.EQ]: ConditionOperator.OF,
  [ConditionOperator.NEQ]: ConditionOperator.NOF,
};

class ImportVisibilityRules {
  private readonly _currentVisibilityRulesMap: Dictionary<IFieldEvaluation>;

  private readonly _externalHeaders: string[];
  // map by name
  private _fieldsMap: Dictionary<IFieldRecord> = {};
  private _searchListItemParams: ISearchListItemParams[] = [];
  private _mapSearchListItemsByID: Dictionary<any> = {};
  private _mapCorrectOperator: Dictionary<string[]> = {
    amount: ["greater than", "less than", "greater than or equal", "less than or equal", "is"],
    other: ["is", "is not"],
  };

  // @ts-expect-error TS2322
  private _prevRule: IFieldEvaluation = null;

  private rulesToCreateMapByID = new Map<string, IFieldEvaluation>();
  // there are all rule ids
  // { ruleID: [listItemID] }
  private listItemsForRuleIDs = new Map<string, Set<string>>();
  // there are only rule ids from file
  // { ruleID: [listItemID] }
  private listItemsForRuleIDsFromFile = new Map<string, Set<string>>();

  // these two object are used to search
  // structure { key: value }
  // key = prepared rule as key: `if|[`property|operator|value|`, `property|operator|value|`]`
  // value = ruleID
  // NOTICE: if you update this.rulesToCreateMapByID or this._currentVisibilityRulesMap, you must update this.ruleIDsToCreateMapByRule or this.currentVisibilityRuleIDsMapByRule respectively and vice versa
  private currentVisibilityRuleIDsMapByRule = new Map<string, string>();
  private ruleIDsToCreateMapByRule = new Map<string, string>();

  constructor(
    ctx: IContext,
    externalHeaders: string[],
    currentVisibilityRules: IFieldEvaluation[] = [],
  ) {
    this._currentVisibilityRulesMap = _.keyBy(currentVisibilityRules, "ID");
    this._externalHeaders = externalHeaders;
    this.currentVisibilityRuleIDsMapByRule = this.getRuleIDsMapByRule(currentVisibilityRules);
  }

  set fieldsMap(fieldsMap: Dictionary<IFieldRecord>) {
    this._fieldsMap = fieldsMap;
  }

  get fieldsMap(): Dictionary<IFieldRecord> {
    return this._fieldsMap;
  }

  get searchListItemParams(): ISearchListItemParams[] {
    return this._searchListItemParams;
  }

  set searchListItemParams(searchListItemParams: ISearchListItemParams[]) {
    this._searchListItemParams = searchListItemParams;
  }

  set mapSearchListItemsByID(mapSearchListItemsByID: Dictionary<any>) {
    this._mapSearchListItemsByID = mapSearchListItemsByID;
  }

  get mapSearchListItemsByID(): Dictionary<any> {
    return this._mapSearchListItemsByID;
  }

  set prevRule(prevRule: IFieldEvaluation) {
    this._prevRule = prevRule;
  }

  get prevRule(): IFieldEvaluation {
    return this._prevRule;
  }

  public getMissingRequiredColumns(headers: string[]): string[] {
    const columnsThatShouldBe = headers
      .filter((header) => header.endsWith(":operator"))
      .map((header) => header.split(":")[0]);

    // @ts-expect-error TS2345
    const missingColumns = columnsThatShouldBe.filter((column) => !headers.includes(column));

    // @ts-expect-error TS2322
    return missingColumns;
  }

  public findDuplicateColumns(headers: string[]): string[] {
    return headers.filter(
      (header, index) =>
        headers.indexOf(header) !== index && !this._externalHeaders.includes(header),
    );
  }

  public getConditionName(headers: string[]): string[] {
    return headers.filter(
      (header) =>
        ![...this._externalHeaders, "conditionrule"].includes(header.toLowerCase()) &&
        !header.toLowerCase().endsWith(":operator"),
    );
  }

  public getArrayOfPropertyAndOperator(
    conditions: ICondition[],
    needFlipOperator: boolean,
    isFullCondition = false,
  ): string[] {
    return conditions
      .map(
        ({ property, operator, value }) =>
          `${property}|${
            needFlipOperator && [ConditionOperator.OF, ConditionOperator.NOF].includes(operator)
              ? flippedConditionOperators[operator]
              : operator
          }${
            [
              "amount",
              "hasReceipts",
              "receipt",
              "receiptAffidavit.receiptAffidavitAvailable",
            ].includes(property) || isFullCondition
              ? `|${typeof value === "object" ? `|${JSON.stringify(value)}` : `|${value}`}`
              : ""
          }`,
      )
      .sort();
  }

  public getMapRuleCondition(conditions: ICondition[]) {
    return conditions.reduce((acc, condition) => {
      if (acc[condition.property] === "amount") {
        if (Array.isArray(acc[condition.property])) {
          acc[condition.property].push(condition);
        } else {
          acc[condition.property] = [condition];
        }
        return acc;
      }

      acc[condition.property] = condition;
      return acc;
    }, {} as any);
  }

  public async checkVisibilityRulesColumns(
    ctx: IContext,
    orgID: string,
    headers: string[],
  ): Promise<void> {
    if (_.isEmpty(this.fieldsMap)) {
      await this.generateFieldsMap(ctx, orgID);
    }
    const conditionName: string[] = this.getConditionName(headers);
    const invalidColumns: string[] = conditionName.filter((name) => {
      // amounttwo is correct, amountthre is not correct
      if (
        name.startsWith("amount") &&
        name !== "amountone" &&
        !Number.isNaN(Number(wordsToNumbers(name.replace("amount", ""))))
      ) {
        return false;
      }
      return _.isNil(_.get(this.fieldsMap, name));
    });

    if (invalidColumns.length) {
      ctx.logger.warn(
        "File contains Invalid Condition Criteria Names that cannot be matched to an existing field:",
        { invalidColumns },
      );
      throw ApiResponse.invalidRequest(
        `File contains Invalid Condition Criteria Name that cannot be matched to an existing field: ${invalidColumns.join(
          ", ",
        )}`,
      );
    }
  }

  public async updateSearchParams(
    ctx: IContext,
    orgID: string,
    record: ListItemRecord,
  ): Promise<void> {
    if (_.isEmpty(this.fieldsMap)) {
      await this.generateFieldsMap(ctx, orgID);
    }
    for (const [key, value] of Object.entries(record)) {
      if (
        [
          ...this._externalHeaders,
          "conditionrule",
          "receipt attached",
          "receipt",
          "receipt affidavit attached",
        ].includes(key) ||
        key.startsWith("amount") ||
        key.endsWith(":operator")
      )
        continue;
      const field = this.fieldsMap[key];
      const param = this.searchListItemParams.find(
        (params) => params.property === field.property || params.fieldID === field.ID,
      );
      if (!param) {
        this.searchListItemParams.push({
          property: field.property,
          listItems: [value],
          fieldID: field.ID,
        });
      }
      if (param?.listItems?.length && !param?.listItems?.includes(value)) {
        this.searchListItemParams.forEach((params) => {
          if (params.property === field.property || params.fieldID === field.ID) {
            // @ts-expect-error TS18048
            params.listItems.push(value);
          }
        });
      }
    }
  }

  public async checkVisibilityRulesRecord(
    ctx: IContext,
    orgID: string,
    record: ListItemRecord,
  ): Promise<string[]> {
    if (_.isEmpty(this.mapSearchListItemsByID)) {
      const listItems = [];
      const chunkSize = 10000;

      for (const item of this.searchListItemParams) {
        if (item?.listItems?.length) {
          for (let i = 0, listLength = item.listItems.length; i < listLength; i += chunkSize) {
            const chunkListItems = item?.listItems?.slice(i, i + chunkSize);
            const res = await Fields.searchListItems({
              orgID,
              searchParams: [
                {
                  ...item,
                  listItems: chunkListItems,
                },
              ],
              showDeleted: true,
              ctx,
              ignoreCase: true,
            });

            // @ts-expect-error TS2345
            listItems.push(...res);
          }
        }
      }

      this.mapSearchListItemsByID = _.keyBy(listItems, function (field) {
        // @ts-expect-error TS2339
        return field.name.toLowerCase();
      });
    }

    const errors: string[] = [];

    for (const [key, value] of Object.entries(record)) {
      if (this._externalHeaders.includes(key)) continue;

      const processor = this.validationProcessor(key).bind(this);

      // @ts-expect-error TS2345
      errors.push(processor(value, key, record));
    }

    return _.uniq(errors)
      .filter((error) => !_.isNil(error))
      .map(Fields.formatForExport);
  }

  /**
   *
   * Generate a rule from the record. Attempt to aggregate this new rule with the previous rule, if possible.
   * If a rule already exists, use it. After aggregation, remove the previous rule, if possible.
   * Add the rule ID and list item ID to the listItemsForRuleIDs object. Set the rule as the prevRule.
   * @param record: ListItemRecord, in simple terms this is one line from the file.
   * @param listItemID: string, list item id.
   * @param existingRuleIDs: array of existing rule ids, we can take this array from IFieldRecord.
   * @param isConsecutiveRows: boolean, it will be true if rules are consecutive.
   * @param willDeactivateRules: boolean, it will be true if deactivateExistingItems is true.
   * @return string | null: created or existed rule id.
   */
  public generateVisibilityRule({
    record,
    listItemID,
    existingRuleIDs,
    isConsecutiveRows,
    willDeactivateRules,
  }: {
    existingRuleIDs: string[];
    isConsecutiveRows: boolean;
    listItemID: string;
    record: ListItemRecord;
    willDeactivateRules: boolean;
  }): string | null {
    if (!isConsecutiveRows) {
      existingRuleIDs.forEach((existingRuleID) => {
        this.setValueByProperty(this.listItemsForRuleIDs, existingRuleID, listItemID);
      });
    }
    let isAggregateRule = false;
    let rule: IFieldEvaluation = {} as IFieldEvaluation;
    rule.if = (record.conditionrule?.toLowerCase() || LogicalOperator.All) as LogicalOperator;
    rule.conditions = [];
    rule.listItems = [];

    for (const [key, value] of Object.entries(record)) {
      if (
        [...this._externalHeaders, "conditionrule"].includes(key) ||
        key.endsWith(":operator") ||
        !value
      )
        continue;
      let conditionProperty: string;

      let conditionOperator: ConditionOperator =
        // @ts-expect-error TS2538
        MapConditionOperator[record[`${key}:operator`]?.toLowerCase()];
      if (
        key.startsWith("amount") &&
        key !== "amountone" &&
        !Number.isNaN(Number(wordsToNumbers(key.replace("amount", ""))))
      ) {
        conditionProperty = "amount";
        if (!conditionOperator) {
          conditionOperator = ConditionOperator.GT;
        }
      } else {
        conditionProperty = _.get(this.fieldsMap, [key, "property"]);
        if (!conditionOperator) {
          conditionOperator = ConditionOperator.EQ;
        }
      }
      let conditionValue;
      if (["costCenterID", "expenseTypeID", "userID"].includes(conditionProperty)) {
        // we must set ID for CC, ET, User
        conditionValue = this.mapSearchListItemsByID[value.toLowerCase()].ID;
      } else if (conditionProperty === "amount") {
        // convert dollars to cents
        conditionValue = Number(value.replace(/^\$/, "")) * 100;
      } else if (
        ["hasReceipts", "receipt", "receiptAffidavit.receiptAffidavitAvailable"].includes(
          conditionProperty,
        )
      ) {
        // true and false are only valid values
        conditionValue = !!value.toLowerCase();
      } else {
        conditionValue = this.mapSearchListItemsByID[value.toLowerCase()].name;
      }
      const condition: ICondition = {
        property: conditionProperty,
        operator: conditionOperator,
        value: conditionValue,
      };
      rule.conditions.push(getConditionForRule(condition));
    }

    if (!rule.conditions.length) {
      return null;
    }

    if (
      isConsecutiveRows &&
      !_.isNil(this.prevRule) &&
      this.canAggregateRules(this.prevRule, rule)
    ) {
      rule = this.aggregateTwoRules(this.prevRule, rule);
      isAggregateRule = true;
    }

    const ruleByKey = this.getRuleAsKey(rule);

    const existingRuleIDFromCurrentRules = this.currentVisibilityRuleIDsMapByRule.get(ruleByKey);
    const existingRuleIDFromRulesToCreate = this.ruleIDsToCreateMapByRule.get(ruleByKey);
    let ruleID: string;
    if (existingRuleIDFromCurrentRules) {
      ruleID = existingRuleIDFromCurrentRules;
      rule = _.cloneDeep(this._currentVisibilityRulesMap[existingRuleIDFromCurrentRules]);
    } else if (existingRuleIDFromRulesToCreate) {
      ruleID = existingRuleIDFromRulesToCreate;

      // @ts-expect-error TS2322
      rule = _.cloneDeep(this.rulesToCreateMapByID.get(existingRuleIDFromRulesToCreate));
    } else {
      rule.ID = Utils.newID();
      ruleID = rule.ID;
      this.rulesToCreateMapByID.set(ruleID, rule);
      this.ruleIDsToCreateMapByRule.set(ruleByKey, ruleID);
    }

    const canDeletePrevRule = isAggregateRule && ruleID !== this.prevRule.ID;
    if (canDeletePrevRule) {
      const prevRuleID = this.prevRule.ID;
      // remove the previous rule id, if the prev rule (after aggregation) does not have a list item or only has one.

      if (
        !this.listItemsForRuleIDs.get(prevRuleID) ||
        // @ts-expect-error TS2532
        this.listItemsForRuleIDs.get(prevRuleID).size === 1
      ) {
        this.rulesToCreateMapByID.delete(prevRuleID);
        const key = this.getRuleAsKey(this.prevRule);
        this.ruleIDsToCreateMapByRule.delete(key);
      }

      if (
        this.listItemsForRuleIDs.get(prevRuleID) && !willDeactivateRules
          ? !existingRuleIDs.includes(prevRuleID)
          : true
      ) {
        // @ts-expect-error TS2532
        this.listItemsForRuleIDs.get(prevRuleID).delete(listItemID);

        // @ts-expect-error TS2532
        this.listItemsForRuleIDsFromFile.get(prevRuleID).delete(listItemID);

        // @ts-expect-error TS2532
        if (!this.listItemsForRuleIDsFromFile.get(prevRuleID).size) {
          this.listItemsForRuleIDsFromFile.delete(prevRuleID);
        }
      }
    }

    this.setValueByProperty(this.listItemsForRuleIDsFromFile, ruleID, listItemID);

    if (existingRuleIDs.includes(ruleID)) {
      this.prevRule = rule;
      return ruleID;
    }

    this.setValueByProperty(this.listItemsForRuleIDs, ruleID, listItemID);
    this.prevRule = rule;
    return ruleID;
  }

  /**
   * Bulk create visibility rules, consists of 2 steps.
   *  - create visibility rules.
   *  - add rules to existing list items.
   *
   * @param ctx Context
   * @param orgID organization ID
   * @param fieldID field ID
   */
  public async bulkCreateVisibilityRules(
    ctx: IContext,
    orgID: string,
    fieldID: string,
  ): Promise<void> {
    ctx.logger.verbose("Creating visibility rules from file...");
    const esClient = CIDElasticClient.getInstance(ctx);
    if (this.rulesToCreateMapByID.size) {
      const createResult = await forEachBatch(
        [...this.rulesToCreateMapByID.values()],
        (rules) =>
          esClient.PostVisibilityRules({ orgID, fieldID, visibilityRules: rules, refresh: false }),
        10000,
      );
      await esClient.handleRefresh(VISIBILITY_RULES_INDEX);

      ctx.logger.verbose(
        `Created ${this.rulesToCreateMapByID.size} in ${createResult.length} result`,
      );
    } else {
      ctx.logger.verbose(`No visibility rules to create in fieldID: ${fieldID}`);
    }
    if (this.listItemsForRuleIDs.size) {
      const listItemsToUpdate = this.getListItemsToUpdate(this.listItemsForRuleIDs);
      const updateResult = await forEachBatch(
        listItemsToUpdate,
        (listItem) => esClient.UpdateListItems(orgID, fieldID, listItem),
        10000,
      );
      await esClient.handleRefresh();
      ctx.logger.verbose(`Updated ${listItemsToUpdate.length} in ${updateResult.length} result.`);
    } else {
      ctx.logger.verbose(`No list items with ruleIDs to update in fieldID: ${fieldID}`);
    }
  }

  /**
   * Deactivate visibility rules that are not in the file. Algorithm: the first we need to get rule ids that were not in
   * the file, if the rule is not in the file we must remove it completely from the system. Before removing the rules,
   * we have to clear the ruleIDs in list items.
   *
   * 	- get list items with ruleIDs to be removed.
   * 	- clear list items, delete rule from list items.
   * 	- remove visibility rules from the system.
   *
   * @param ctx Context
   * @param orgID org id
   * @param field field
   */
  public async deactivateVisibilityRules(
    ctx: IContext,
    orgID: string,
    field: IFieldRecord,
  ): Promise<void> {
    ctx.logger.verbose("Deactivating visibility rules from file...");
    const fieldID = field.ID;
    const esClient = CIDElasticClient.getInstance(ctx);
    if (_.isEmpty(this._currentVisibilityRulesMap)) {
      ctx.logger.verbose("There are no rules for deactivation.");
      return;
    }
    const existingRuleIDs = Object.keys(this._currentVisibilityRulesMap);
    const rulesUse = await esClient.QueryRulesUseListItemIDs(orgID, fieldID, existingRuleIDs);
    // { listItemID: [ruleIDs] }
    const ruleIDsForListItemsThatNotInFile = new Map<string, Set<string>>();
    const ruleIDs: string[] = _.without(
      existingRuleIDs,
      ...this.listItemsForRuleIDsFromFile.keys(),
    );
    for (const [ruleID, listItems] of Object.entries(rulesUse)) {
      listItems.forEach((l) => {
        if (!this.listItemsForRuleIDsFromFile.get(ruleID)?.has(l)) {
          this.setValueByProperty(ruleIDsForListItemsThatNotInFile, l, ruleID);
        }
      });
    }

    const listItemsToUpdateArray: IESListItem[][] = await forEachBatch(
      [...ruleIDsForListItemsThatNotInFile.keys()],
      (items) => esClient.QueryListItemsByIDs({ IDs: items, showDeleted: true, orgID }),
      10000,
    );

    const listItemsToUpdate = listItemsToUpdateArray.flat();
    listItemsToUpdate.forEach((listItem) => {
      // @ts-expect-error TS18048
      listItem.ruleIDs = listItem.ruleIDs.filter(
        // @ts-expect-error TS2532
        (ruleID) => !ruleIDsForListItemsThatNotInFile.get(listItem.ID).has(ruleID),
      );
    });

    await forEachBatch(
      listItemsToUpdate,
      (listItems) =>
        esClient.PostListItems({ orgID, items: listItems, fieldID: field.ID, refresh: false }),
      10000,
    );
    await esClient.handleRefresh();

    await forEachBatch(
      [...ruleIDs],
      (ids) => Fields.deleteVisibilityRulesFromField({ orgID, field, ruleIDs: ids, ctx }),
      10000,
    );
    ctx.logger.verbose("Finish deactivating visibility rules from file.", {
      numberOfRules: ruleIDs.length,
    });
  }

  private async generateFieldsMap(ctx: IContext, orgID: string): Promise<void> {
    ctx.logger.verbose("Set fields map...");
    const allFields = await Fields.getByOrgID({
      orgID,
      ctx,
      showDeleted: true,
      insertListItems: false,
      showCenterManagedFields: false,
    });
    const fieldsThatCanBeUsedOnVisibilityRules = allFields.filter(
      ({ property, canBeUsedOn }) =>
        canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule) ||
        ["receiptAffidavit.receiptAffidavitAvailable", "hasReceipts"].includes(property),
    );
    this.fieldsMap = _.keyBy(fieldsThatCanBeUsedOnVisibilityRules, function (field) {
      return field.name.toLowerCase();
    });
  }

  /**
   * Aggregate two rules, if it is possible. We aggregate second rule to first rule.
   * The rules must be consecutive and belong to the same sheet item.
   * Please be careful and use this method only after canAggregateRules when the conditions described above are met.
   *
   * @param firstRule - first rule
   * @param secondRule - second rule
   * @returns Object of IFieldEvaluation type. Clone of the first rule.
   */
  private aggregateTwoRules(
    firstRule: IFieldEvaluation,
    secondRule: IFieldEvaluation,
  ): IFieldEvaluation {
    const firstRuleClone = _.cloneDeep(firstRule);
    const secondRuleClone = _.cloneDeep(secondRule);
    const mapFistRuleConditions = this.getMapRuleCondition(firstRuleClone.conditions);
    const mapSecondRuleConditions = this.getMapRuleCondition(secondRuleClone.conditions);

    for (const property of Object.keys(mapFistRuleConditions)) {
      if (
        (!Array.isArray(mapFistRuleConditions[property].value) &&
          mapFistRuleConditions[property].value !== mapSecondRuleConditions[property].value) ||
        (Array.isArray(mapFistRuleConditions[property].value) &&
          !mapFistRuleConditions[property].value.includes(mapSecondRuleConditions[property].value))
      ) {
        const operator = [ConditionOperator.EQ, ConditionOperator.NEQ].includes(
          mapFistRuleConditions[property].operator,
        )
          ? flippedConditionOperators[mapFistRuleConditions[property].operator]
          : mapFistRuleConditions[property].operator;
        const value = Array.isArray(mapFistRuleConditions[property].value)
          ? [...mapFistRuleConditions[property].value, mapSecondRuleConditions[property].value]
          : [mapFistRuleConditions[property].value, mapSecondRuleConditions[property].value];
        mapFistRuleConditions[property].operator = operator;
        mapFistRuleConditions[property].value = value;
      }
    }

    return firstRuleClone;
  }

  /**
   * The rules must have an equal number of 'if' statements and the same set of 'property' and 'operator' in the conditions.
   * For conditions involving amounts, use a  set of 'property', 'operator', and 'value'.
   * @param firstRule first rule.
   * @param secondRule second rule.
   * @returns A Boolean. Returns true if it is possible to aggregate two rules.
   */
  private canAggregateRules(firstRule: IFieldEvaluation, secondRule: IFieldEvaluation): boolean {
    const maxDiff = 1;

    if (firstRule.if !== secondRule.if) {
      return false;
    }

    if (
      !_.isEqual(
        this.getArrayOfPropertyAndOperator(firstRule.conditions, true),
        this.getArrayOfPropertyAndOperator(secondRule.conditions, true),
      )
    ) {
      return false;
    }
    const firstRuleConditions = this.getArrayOfPropertyAndOperator(
      firstRule.conditions,
      true,
      true,
    );
    const secondRuleConditions = this.getArrayOfPropertyAndOperator(
      secondRule.conditions,
      true,
      true,
    );

    if (firstRuleConditions.length !== secondRuleConditions.length) return false;

    // conditions can have max 1 value difference to be eligible for consolidation
    const diffArray = firstRuleConditions.filter((el) => !secondRuleConditions.includes(el));
    return diffArray.length <= maxDiff;
  }

  /**
   * @param listItemsForRuleIDs Dictionary where key is ruleID and value is array of listItemIDs
   * @return Array of listItemToUpdate
   */
  private getListItemsToUpdate(
    listItemsForRuleIDs: Map<string, Set<string>>,
  ): { ID: string; ruleIDs: string[] }[] {
    const listItemsToUpdate: { ID: string; ruleIDs: string[] }[] = [];

    for (const [ruleID, listItemIDs] of listItemsForRuleIDs.entries()) {
      listItemIDs.forEach((listItemID) => {
        const listItemToUpdate =
          listItemsToUpdate.find(({ ID }) => ID === listItemID) ??
          ({} as { ID: string; ruleIDs: string[] });
        if (_.isEmpty(listItemToUpdate)) {
          listItemToUpdate.ID = listItemID;
          listItemToUpdate.ruleIDs = [ruleID];
          listItemsToUpdate.push(listItemToUpdate);
        } else if (Array.isArray(listItemToUpdate.ruleIDs)) {
          listItemToUpdate.ruleIDs.push(ruleID);
        } else {
          listItemToUpdate.ruleIDs = [ruleID];
        }
      });
    }

    return listItemsToUpdate;
  }

  private setValueByProperty(
    object: Map<string, Set<string>>,
    property: string,
    value: string,
  ): void {
    if (object.get(property)) {
      // @ts-expect-error TS2532
      object.get(property).add(value);
    } else {
      object.set(property, new Set([value]));
    }
  }

  private validationProcessor(conditionName: string): ValidationProcessor {
    if (conditionName === "conditionrule") {
      return this.logicalOperatorValidationProcessor.bind(this);
    }
    if (conditionName.endsWith(":operator")) {
      // @ts-expect-error TS2322
      return this.conditionOperatorValidationProcessor.bind(this);
    }
    if (conditionName.startsWith("amount")) {
      // @ts-expect-error TS2322
      return this.amountValidationProcessor.bind(this);
    }
    if (["receipt attached", "receipt", "receipt affidavit attached"].includes(conditionName)) {
      // @ts-expect-error TS2322
      return this.receiptValidationProcessor.bind(this);
    }

    // @ts-expect-error TS2322
    return this.defaultValidationProcessor.bind(this);
  }

  private amountValidationProcessor(
    value: string,
    columnName: string,
    record: ListItemRecord,
  ): string {
    if (record[`${columnName}:operator`] && !value.length)
      return `'${columnName}' is missing value.`;
    // $10 is valid value
    if (Number.isNaN(Number(value.replace(/^\$/, "")))) {
      return `Invalid value '${value}' for column '${columnName}'.`;
    }

    // @ts-expect-error TS2322
    return null;
  }

  private defaultValidationProcessor(
    value: string,
    columnName: string,
    record: ListItemRecord,
  ): string {
    if (record[`${columnName}:operator`] && !value.length)
      return `'${columnName}' is missing value.`;
    if (value.length && _.isNil(this.mapSearchListItemsByID[value.toLowerCase()]))
      return `Non-existent rule value for column '${columnName}'.`;

    // @ts-expect-error TS2322
    return null;
  }

  private receiptValidationProcessor(
    value: string,
    columnName: string,
    record: ListItemRecord,
  ): string {
    if (record[`${columnName}:operator`] && !value.length)
      return `'${columnName}' is missing value.`;
    if (value.length && !["true", "false"].includes(value.toLowerCase()))
      return `Non-existent rule value for column '${columnName}'.`;
    const otherReceiptValueInRule = Object.entries(record).find(
      ([name, val]) =>
        ["receipt attached", "receipt", "receipt affidavit attached"].includes(name) &&
        name !== columnName &&
        val !== "",
    );
    if (!_.isEmpty(otherReceiptValueInRule) && value.length)
      return "There is only one value for receipt";

    // @ts-expect-error TS2322
    return null;
  }

  private conditionOperatorValidationProcessor(value: string, columnName: string): string {
    const key = columnName.includes("amount") && columnName !== "amountone" ? "amount" : "other";
    // not required
    if (value.length && !this._mapCorrectOperator[key].includes(value.toLowerCase())) {
      return `Invalid condition criteria operator '${value}' for column '${columnName}'.`;
    }

    // @ts-expect-error TS2322
    return null;
  }

  private logicalOperatorValidationProcessor(value: string): string {
    // not required
    if (
      value.length &&
      ![LogicalOperator.Any as string, LogicalOperator.All as string].includes(value.toLowerCase())
    )
      return "Incorrect rule operator.";

    // @ts-expect-error TS2322
    return null;
  }

  private getRuleIDsMapByRule(rules: IFieldEvaluation[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const rule of rules) {
      map.set(this.getRuleAsKey(rule), rule.ID);
    }
    return map;
  }

  private getRuleAsKey(rule: IFieldEvaluation): string {
    const conditions = _.orderBy(rule.conditions, ["property", "operator"]).map((condition) => {
      const pursedCondition = getConditionForRule(condition);
      return `${pursedCondition.property}|${pursedCondition.operator}|${
        // eslint-disable-next-line @typescript-eslint/restrict-template-expressions, @typescript-eslint/no-base-to-string
        Array.isArray(pursedCondition.value) ? pursedCondition.value.sort() : pursedCondition.value
      }`;
    });
    // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
    return `${rule.if}|${conditions}`;
  }
}

export default ImportVisibilityRules;
