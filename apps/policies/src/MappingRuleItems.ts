import _ from "lodash";

import { Forms, type IField } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import type { ElasticClient, IESRuleListItem } from "./Elastic";
import { MappingRuleItemsAdapter } from "./MappingRuleItemsAdapter";
import type {
  IConditions,
  IEvaluatedRuleListItem,
  IPolicyRuleRecord,
  IRuleItemsValidationResult,
  IRuleListItem,
  IRuleListItemView,
  ISetValue,
  SearchParams,
} from "./rules";
import {
  AMOUNT_ACTION_OPTIONS,
  SourceOfFields,
  SpecialValues,
  type IListItemsResponse,
  type IRuleItemsResponse,
} from "./Types";
import { Utils as PoliciesUtils } from "./utils";

export class MappingRuleItems {
  static fillMapFieldsByListItems({
    ctx,
    mapExistingFieldsByProperty,
    mapExistingListItems,
    haveNotExistListItems,
    mapFields,
  }: {
    ctx: IContext;
    haveNotExistListItems: object;
    mapExistingFieldsByProperty: object;
    mapExistingListItems: object;
    mapFields: object;
  }) {
    ctx.logger.verbose("Filling list items map before:", { mapFields });
    Object.keys(mapFields).forEach((p) => {
      const existingFieldItems = mapExistingListItems[p];
      const searchableProperty = "name";
      Object.keys(mapFields[p]).forEach((setValue) => {
        if (mapFields[p][setValue] !== null) {
          return;
        }
        const value =
          existingFieldItems?.find(
            (item) => _.toLower(item[searchableProperty].trim()) === _.toLower(setValue.trim()),
          ) || null;
        if (_.isNil(value)) {
          const err = `Cannot find ${setValue} value in ${p} field`;
          ctx.logger.verbose(err);
          // @ts-expect-error TS2367
          if (searchableProperty !== "ID") {
            ctx.logger.verbose(`Need to create ${setValue} for ${p} field`);
            if (!haveNotExistListItems[p]) {
              haveNotExistListItems[p] = {
                fieldID: mapExistingFieldsByProperty[p]?.ID || null,
                fieldProperty: p,
                values: [],
              };
            }
            haveNotExistListItems[p].values.push({
              name: setValue,
            });
          }
        } else {
          ctx.logger.verbose(
            `Store ${JSON.stringify(value)} into map fields by key ${p}.${setValue}`,
          );
          mapFields[p][setValue] = value;
        }
      });
    });
    ctx.logger.verbose("Map fields after filling list items:", { mapFields });
  }

  // This method checks for duplicate list items existing in the database for the field
  // If there are duplicates it doesn't know which one to map to the rule item so it reports back duplicates
  // because of the way it batches we need to filter out batch duplicates by ID and check names
  // if the IDs match it is a false duplicate
  static getDuplicatedListItems(listItems: any[]) {
    const seen = {};
    const duplicatedListItems = {};
    listItems.forEach((listItem) => {
      const fieldProperty = listItem.fieldProperty.toLowerCase();
      const name = listItem.name.toLowerCase();

      if (seen?.[fieldProperty]?.[name] && seen?.[fieldProperty]?.[name]?.ID !== listItem.ID) {
        duplicatedListItems[fieldProperty] ??= {
          fieldProperty: listItem.fieldProperty,
          values: [],
        };
        duplicatedListItems[fieldProperty].values.push({ name: listItem.name });
      } else {
        (seen[fieldProperty] ||= {})[name] = { ID: listItem.ID };
      }
    });
    return duplicatedListItems;
  }

  static getFieldPropertyByEvent(entityType: string, data) {
    const mapEntityTypeToFieldProperty = {
      [SourceOfFields.ExpenseType]: "expenseTypeID",
      [SourceOfFields.CostCenter]: "costCenterID",
      [SourceOfFields.GLCode]: "glCode",
      [SourceOfFields.User]: "userID",
    };
    if (mapEntityTypeToFieldProperty[entityType.toLowerCase()]) {
      return mapEntityTypeToFieldProperty[entityType.toLowerCase()];
    }
    if (entityType === "listitem") {
      return data.fieldProperty;
    }
  }

  static async updateSortValueInRuleItems({
    ctx,
    orgID,
    entityType,
    data,
    rules,
  }: {
    ctx: IContext;
    data: object;
    entityType: string;
    orgID: string;
    rules: IPolicyRuleRecord[];
  }) {
    if (rules.length === 0) {
      ctx.logger.verbose("Were not found rules to update sort value");
      return;
    }
    const updatedField = MappingRuleItems.getFieldPropertyByEvent(entityType, data);
    const rulesToUpdate = [];
    for (const rule of rules) {
      const criteriaFields = _.get(rule, ["evaluation", "actions", "0", "andSetValuesFrom"], []);

      if (criteriaFields.length === 0 || updatedField !== criteriaFields[0]) continue;
      // @ts-expect-error TS2345
      rulesToUpdate.push(rule);
    }
    const ruleItemsToUpdate: IESRuleListItem[] =
      // @ts-expect-error TS18048
      await ctx.params.ElasticClient.searchListItemsByCondition({
        orgID,
        fieldProperty: updatedField,
        fieldValue: data["ID"],
        ruleIDs: rulesToUpdate.map(({ ID }) => ID),
      });
    if (ruleItemsToUpdate.length === 0) {
      ctx.logger.verbose(
        `Were not found rule items which contain ${updatedField} field with ${data["name"]} value in conditions`,
      );
      return;
    } else {
      ctx.logger.verbose(
        `Were found ${ruleItemsToUpdate.length} rule items which contain ${updatedField} field with ${data["name"]} value in conditions`,
      );
    }
    const searchParams = [
      {
        property: updatedField,
        listItems: [],
      },
    ];
    ruleItemsToUpdate.forEach((ruleItem) => {
      if (ruleItem.conditions?.length) {
        const condition = ruleItem.conditions.find((cond) => cond.property === updatedField);
        if (!_.isNil(condition?.value)) {
          // @ts-expect-error TS18048
          const listItems = Array.isArray(condition?.value) ? condition.value : [condition.value];
          // @ts-expect-error TS2532
          searchParams[0].listItems = [...searchParams[0].listItems, ...listItems];
        }
      }
    });
    if (ctx.user.orgID === "synthetic") {
      ctx.user.orgID = orgID;
    }
    const listItems = await Forms.searchListItems(ctx, {
      searchParams,
      showDeleted: true,
      orgID,
    });
    if (listItems.length === 0) {
      ctx.logger.error("List items were not found.");
      return;
    }
    const mapListItemsByID = _.keyBy(listItems, "ID");
    for (const ruleItem of ruleItemsToUpdate) {
      const condition = ruleItem.conditions.find((cond) => cond.property === updatedField);
      if (!_.isNil(condition?.value)) {
        const innerListItems: string[] = (
          Array.isArray(condition?.value) ? condition?.value : [condition?.value]
        ) as string[];
        const [firstListItem] = _.sortBy(
          innerListItems.map((ID) => mapListItemsByID[ID]),
          "name",
        );
        if (firstListItem?.name === undefined) {
          ctx.logger.warn("List item was not found.");
          continue;
        }
        if (ruleItem.sortableValue !== firstListItem.name) {
          const ruleItemToUpdate: IESRuleListItem = {
            ...ruleItem,
            sortableValue: firstListItem.name,
          };
          ctx.logger.verbose(
            `Need to replace ${ruleItem.sortableValue} sortableValue with ${firstListItem.name} in ${ruleItem.ID} rule item`,
          );
          // @ts-expect-error TS18048
          await ctx.params.ElasticClient.updateRuleItemByID(
            ruleItem.ruleID,
            ruleItem.ID,
            ruleItemToUpdate,
          );
        }
      }
    }
  }

  static async exportMappingRules({
    ctx,
    ruleID,
    rule,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    ruleID: string;
  }): Promise<string[][]> {
    try {
      // getting all rule items for mapping rule
      const ruleItemsES: IRuleListItem[] = await this.getAllRuleItemsByRuleID(ctx, ruleID);
      const ruleItems: IRuleListItemView[] = ruleItemsES.map((item) =>
        MappingRuleItemsAdapter.convertModelToView(item),
      );
      // @ts-expect-error TS18048
      const multiSetRuleAction = rule.evaluation.actions.find(
        (action) => "multiSetElastic" === action.operator,
      );
      const setPrefix = "Set: ";
      // @ts-expect-error TS18048
      const setHeadKey = setPrefix + multiSetRuleAction.setValueToField;
      // @ts-expect-error TS18048
      const conditionsHeadKeys = multiSetRuleAction.andSetValuesFrom;
      const possibleAmountValues = AMOUNT_ACTION_OPTIONS.map((value) => value.name);

      // Create main matrix and fill headers
      const existingRules = [[]];
      // @ts-expect-error TS2532
      existingRules[0].push(...conditionsHeadKeys, setHeadKey);

      // filling main matrix with IDs
      ruleItems.reduce((acc: string[][], currentItem: IRuleListItemView): string[][] => {
        const currentSetValue = Object.values(currentItem.set)?.[0];
        const rowsToAdd = [];
        conditionsHeadKeys.forEach((key, index) => {
          if (key === "amount") {
            // @ts-expect-error TS2322
            rowsToAdd[index] = PoliciesUtils.getAmountConditions(currentItem.conditions);
          } else {
            // @ts-expect-error TS2322
            rowsToAdd[index] = _.isNull(currentItem.conditions[key])
              ? [SpecialValues.Blank]
              : currentItem.conditions[key] || [""];
          }
        });
        const res: string[][] = PoliciesUtils.cartesian(rowsToAdd).map((item: string[]) => {
          item.push(currentSetValue);
          return item.map((value) => {
            return value || SpecialValues.AnyValue;
          });
        });
        acc.push(...res);
        return acc;
      }, existingRules);

      // getting all valuable IDs for search
      // @ts-expect-error TS2532
      const searchParams = existingRules[0]
        .map((property: string, index: number) => {
          const prop = property.startsWith(setPrefix) ? property.replace(setPrefix, "") : property;
          const uniqueValues: any = new Set();
          const list = existingRules
            .map((row, j) => {
              const value = row[index];
              if (
                j !== 0 &&
                value !== SpecialValues.Blank &&
                value !== SpecialValues.AnyValue &&
                // @ts-expect-error TS2345
                !possibleAmountValues.includes(value) &&
                !uniqueValues.has(value)
              ) {
                uniqueValues.add(value);
                return value;
              }
              return null;
            })
            .filter((item) => !!item);
          return {
            property: prop,
            listItems: list,
          };
        })
        .filter((param) => param.listItems.length);

      // Replace IDs with names
      const listItems = [];
      let listItemsRequests = [];
      if (searchParams.length) {
        // @ts-expect-error TS2322
        listItemsRequests = searchParams.map(async (searchItem) => {
          return PoliciesUtils.forEachBatch(searchItem.listItems, async (items) => {
            const itemRes = await Forms.searchListItems(ctx, {
              searchParams: [
                {
                  property: searchItem.property,
                  listItems: items,
                },
              ],
              showDeleted: true,
            });
            // @ts-expect-error TS2345
            listItems.push(...itemRes);
          });
        });
      }
      await Promise.all(listItemsRequests);

      const searchObject = PoliciesUtils.convertArrToMap(listItems);
      existingRules.forEach((row, indexRow, array) => {
        if (indexRow !== 0) {
          row.forEach((id, index) => {
            // @ts-expect-error TS2532
            const property = array[0][index];
            // @ts-expect-error TS18048
            const fieldProperty = property.startsWith(setPrefix)
              ? // @ts-expect-error TS18048
                property.replace(setPrefix, "")
              : property;
            const currentField = searchObject[id];
            const name =
              currentField && ![SpecialValues.Blank, SpecialValues.AnyValue].includes(id)
                ? currentField.fieldProperty === fieldProperty
                  ? currentField.name
                  : currentField.fieldProperty
                : "";
            // @ts-expect-error TS2322
            row[index] =
              name && ![SpecialValues.Blank, SpecialValues.AnyValue].includes(name)
                ? `"${name.replace(/["]/g, '""')}"`
                : [SpecialValues.Blank, SpecialValues.AnyValue, ...possibleAmountValues].includes(
                      id,
                    )
                  ? id
                  : SpecialValues.AnyValue;
          });
        }
      });

      // Change header IDs to fields names
      const fields = await Forms.getExpenseFields(ctx, {
        insertListItems: false,
        showDeleted: true,
      });
      // @ts-expect-error TS2532
      existingRules[0] = existingRules[0].map((id) => {
        // @ts-expect-error TS2339
        const headID = id?.startsWith(setPrefix) ? id?.replace(setPrefix, "") : id;
        const innerField = fields.find((field) => field.property === headID);
        // @ts-expect-error TS2532
        return id?.replace(headID, innerField?.name) || id;
      });

      ctx.logger.verbose("CSV mapping rules are ready for export");
      return existingRules;
    } catch (err) {
      ctx.logger.warn("Error export list items", { err });
      throw err;
    }
  }

  static async getRuleItemsByRuleID({
    ctx,
    rule,
    offset,
    limit,
    excludedProperties,
  }: {
    ctx: IContext;
    rule: IPolicyRuleRecord;
    excludedProperties?: string[];
    limit?: number;
    offset?: string;
  }): Promise<IListItemsResponse<IRuleListItemView>> {
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    const response: IRuleItemsResponse = await elasticClient.getRuleItems({
      ruleID: rule.ID,
      offsetParam: offset,
      limit,
      excludedProperties,
    });

    if (!response.totalCount) {
      return {
        ...response,
        items: [],
      };
    }

    const ruleItems = response.items.map((item) =>
      MappingRuleItemsAdapter.convertModelToView(item),
    );

    const fillSearchParams = (searchParams: Record<string, any>, property: string, val) => {
      if (val?.length) {
        if (!_.has(searchParams, property)) {
          searchParams[property] = {
            property,
            listItems: new Set(),
          };
        }
        val.forEach((v) => searchParams[property].listItems.add(v));
      }
    };
    const searchParamsMap = {};
    const targetField = _.get(rule, ["evaluation", "actions", "0", "setValueToField"]);
    const criteriaFields = this.getCriteriaFields(rule).filter((p) => p !== "amount");
    for (const ruleItem of ruleItems) {
      criteriaFields.forEach((field) => {
        const value = _.get(ruleItem, ["conditions", field]);
        if (value?.length) {
          fillSearchParams(searchParamsMap, field, value);
        }
      });
      const value = _.get(ruleItem, ["set", targetField]);
      if (!_.isNil(value)) {
        fillSearchParams(searchParamsMap, targetField, [value]);
      }
    }
    const searchParams = Object.values<SearchParams>(searchParamsMap).map((item) => ({
      property: item.property,
      listItems: [...item.listItems],
    }));
    if (searchParams.length) {
      const searchResult = await Forms.searchListItems(ctx, {
        searchParams,
        showDeleted: true,
      });
      const mapListItemsByID = _.keyBy(searchResult, "ID");
      for (const ruleItem of ruleItems) {
        criteriaFields.forEach((field) => {
          const values: any = _.get(ruleItem, ["conditions", field]);
          if (values?.length) {
            values.forEach((val, index) => {
              if (!_.isNil(mapListItemsByID[val])) {
                values[index] = {
                  // @ts-expect-error TS2532
                  ID: mapListItemsByID[val].ID,
                  // @ts-expect-error TS2532
                  name: mapListItemsByID[val].name,
                };
              }
            });
          }
        });
        const value = _.get(ruleItem, ["set", targetField]);
        if (!_.isNil(value) && !_.isNil(mapListItemsByID[value])) {
          _.set(ruleItem, ["set", targetField], {
            // @ts-expect-error TS2532
            ID: mapListItemsByID[value].ID,
            // @ts-expect-error TS2532
            name: mapListItemsByID[value].name,
          });
        }
      }
    }

    return {
      ...response,
      items: ruleItems,
    };
  }

  static async getAllRuleItemsByRuleID(ctx: IContext, ruleID: string): Promise<IRuleListItem[]> {
    let ruleItems = [];
    let offset = null;
    let totalCount = 0;
    do {
      // @ts-expect-error TS18048
      const elasticClient = ctx.params.ElasticClient as ElasticClient;
      const { totalCount: resTotalCount, ...rest }: IRuleItemsResponse =
        await elasticClient.getRuleItems({
          ruleID,
          offsetParam: offset,
          limit: 9999,
          excludedProperties: null,
        });
      totalCount = resTotalCount || 0;
      if (_.isString(rest.offset)) {
        // @ts-expect-error TS2322
        offset = decodeURIComponent(rest.offset);
      }
      // @ts-expect-error TS2769
      ruleItems = [...ruleItems, ...rest.items];
    } while (ruleItems.length < totalCount);
    ctx.logger.verbose(`Have been got ${ruleItems.length} rule items.`);
    if (ruleItems.length !== totalCount) {
      ctx.logger.error(
        `Total count (${totalCount}) does not match the found number of rule items.`,
      );
      throw ApiResponse.serverError("Can't get all rule items");
    }

    return ruleItems;
  }

  static async getRuleItemByID(
    ruleID: string,
    itemID: string,
    ctx: IContext,
  ): Promise<IRuleListItemView> {
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    const esRuleItem = await elasticClient.getRuleItemByID(ruleID, itemID);

    // @ts-expect-error TS2322
    if (!esRuleItem) return null;
    const ruleItem = MappingRuleItemsAdapter.convertModelToView(esRuleItem);

    // Warning!!! By default evaluating doesn't use deleted list items of custom fields
    const evaluatedRuleItems = await Forms.evaluateRulesItems(ctx, [ruleItem]);
    return evaluatedRuleItems[0];
  }

  static getCriteriaFields(rule: IPolicyRuleRecord) {
    return _.get(rule, ["evaluation", "actions", "0", "andSetValuesFrom"]);
  }

  static async createRuleItem(
    rule: IPolicyRuleRecord,
    ruleItem: IEvaluatedRuleListItem,
    ctx: IContext,
  ): Promise<string> {
    // update ruleItemConditions
    const criteriaFields = this.getCriteriaFields(rule);
    const updateRuleItem = this.updateMultiSetRuleItem(ctx, ruleItem, criteriaFields);
    updateRuleItem.hashes = this.generateRuleItemHashes(
      updateRuleItem.conditions,
      criteriaFields,
      ctx,
    );
    updateRuleItem.orgID = ctx.user.orgID;
    updateRuleItem.ruleID = rule.ID;
    updateRuleItem.ID = Utils.newID();
    // add ID into new rule item
    const ruleItemToCreate: IESRuleListItem = MappingRuleItemsAdapter.convertViewToModel(
      updateRuleItem,
      rule,
    );

    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    const { ID } = await elasticClient.createRuleItem(rule.ID, ruleItemToCreate);
    return ID;
  }

  static async updateRuleItem({
    rule,
    itemID,
    ruleItem,
    ctx,
  }: {
    ctx: IContext;
    itemID: string;
    rule: IPolicyRuleRecord;
    ruleItem: IEvaluatedRuleListItem;
  }): Promise<void> {
    const criteriaFields = this.getCriteriaFields(rule);
    let updateRuleItem = this.updateMultiSetRuleItem(ctx, ruleItem, criteriaFields);
    updateRuleItem = {
      ...updateRuleItem,
      hashes: this.generateRuleItemHashes(updateRuleItem.conditions, criteriaFields, ctx),
      ruleID: rule.ID,
      orgID: ctx.user.orgID,
      ID: itemID,
    };
    const ruleItemToUpdate = MappingRuleItemsAdapter.convertViewToModel(updateRuleItem, rule);
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    await elasticClient.updateRuleItemByID(rule.ID, itemID, ruleItemToUpdate);
  }

  static async updateMappingSetRuleItems({
    rule,
    itemIDs,
    set,
    ctx,
  }: {
    ctx: IContext;
    itemIDs: string[];
    rule: IPolicyRuleRecord;

    set: object;
  }): Promise<void> {
    const setField = _.get(rule, ["evaluation", "actions", "0", "setValueToField"]);
    const updateRuleSet = {
      property: setField,
      value: _.isObject(_.get(set, setField)) ? _.get(set[setField], "ID") : _.get(set, setField),
    };
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    return await elasticClient.updateSetMappingRuleItems(rule.ID, itemIDs, updateRuleSet);
  }

  static updateMultiSetRuleItem(
    ctx: IContext,
    ruleItem: IEvaluatedRuleListItem,
    ruleMappingColumns: string[],
  ): IRuleListItemView {
    const updateRuleConditions: IConditions = {};
    for (const key in ruleItem.conditions) {
      const condition = ruleItem.conditions[key];
      // @ts-expect-error TS2322
      updateRuleConditions[key] = _.isArray(condition)
        ? condition.map((item) => item.ID)
        : condition;
    }
    const updateRuleSet: ISetValue = {};
    for (const key in ruleItem.set) {
      const set = ruleItem.set[key];
      updateRuleSet[key] = _.isObject(set) ? set["ID"] : set;
    }
    let sortableValue = null;
    if (ruleMappingColumns?.length && ruleItem?.conditions) {
      // @ts-expect-error TS2538
      [sortableValue] = _.sortBy(ruleItem.conditions[ruleMappingColumns[0]], "name");
    }
    const newRuleItem: IRuleListItemView = {
      ...ruleItem,
      // @ts-expect-error TS2339
      sortableValue: sortableValue?.name || sortableValue,
      conditions: updateRuleConditions,
      set: updateRuleSet,
    };
    ctx.logger.verbose("Updated rule item: ", newRuleItem);
    return newRuleItem;
  }

  static async hardDeleteRuleItems(ruleID: string, ctx: IContext): Promise<void> {
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    return elasticClient.hardDeleteRuleItems(ruleID);
  }

  static async deleteRuleItems(ruleID: string, itemIDs: string[], ctx: IContext): Promise<void> {
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    return await elasticClient.deleteRuleItems(ruleID, itemIDs);
  }

  static async deleteRuleItemsConditions(
    ruleID: string,
    ruleItemsConditions: string[],
    ctx: IContext,
  ): Promise<void> {
    const conditions = _.flatMap(ruleItemsConditions, (item) =>
      item === "amount" ? ["amount_gt", "amount_lt", "amount_eq"] : item,
    );
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    return await elasticClient.deleteRuleItemsConditions(ruleID, conditions);
  }

  static generateRuleItemHashes(
    conditions: IConditions,
    listProperties: string[],
    ctx: IContext,
  ): string[] {
    try {
      if (_.isEmpty(conditions)) {
        return [];
      }

      const combine = ([firstLevel, ...[secondLevel, ...lastLevel]]: [
        string,
        string[] | undefined,
      ][]): string[] => {
        // it might happen only once for first conditional, if it is 'Blank'
        // @ts-expect-error TS18048
        if (firstLevel[1] === null) {
          // @ts-expect-error TS18048
          firstLevel[1] = [`${firstLevel[0]}-${String(firstLevel[1])}`];
        }

        // conditions are over
        // @ts-expect-error TS18048
        if (secondLevel === undefined) return firstLevel[1];

        const combined: [string, string[] | undefined] = _.isArray(secondLevel[1])
          ? [
              secondLevel[0],
              secondLevel[1].reduce((combinations: string[], next) => {
                return firstLevel?.[1]
                  ? [...combinations, ...(firstLevel?.[1] || []).map((f) => String(`${f}|${next}`))]
                  : [...combinations, ...[]];
              }, []),
            ]
          : [
              secondLevel[0],
              // @ts-expect-error TS18048
              firstLevel[1].map((f) => `${f}|${secondLevel[0]}-${String(secondLevel[1])}`),
            ];
        return combine([combined, ...lastLevel]);
      };
      return combine(
        listProperties.reduce((acc, p) => {
          if (p === "amount") {
            const amountValues: string[] = [];
            Object.keys(conditions).forEach((key) => {
              if (key.startsWith("amount_")) {
                // @ts-expect-error TS2345
                const conditionKey: string = String(conditions[key]) | "";
                amountValues.push(`${key}_${conditionKey}`);
              }
            });
            if (amountValues.length) {
              // @ts-expect-error TS2345
              acc.push([p, amountValues]);
              return acc;
            }
          }
          if (_.has(conditions, p)) {
            // @ts-expect-error TS2345
            acc.push([p, conditions[p]]);
            return acc;
          }
          return acc;
        }, []),
      );
    } catch (error) {
      ctx.logger.warn("Error during hashing rule item conditions. ", { error });
      return [];
    }
  }

  static async validateMappingConfigurationRuleItem(
    rule: IRuleListItemView,
    ctx: IContext,
  ): Promise<Error[]> {
    const errors: Error[] = [];
    // get all expense fields those can be used for mappingConfiguration
    const allExpenseFields: IField[] = await Forms.getExpenseFields(ctx, {
      insertListItems: false,
      showDeleted: false,
    });
    // check all fields those are specified in the rule 'conditions' and 'set' sections
    // check conditions
    if (!_.isEmpty(rule.conditions)) {
      _.keys(rule.conditions).forEach((conditionProperty) => {
        if (
          !_.startsWith(conditionProperty, "amount") &&
          !allExpenseFields.some(({ property }) => property === conditionProperty)
        ) {
          errors.push(new Error(`Field ${conditionProperty} doesn't exist`));
        }
        const conditionValues: any = rule.conditions[conditionProperty];
        if (
          _.startsWith(conditionProperty, "amount") &&
          !_.isNumber(conditionValues) &&
          !_.isNull(conditionValues)
        ) {
          errors.push(new Error(`${conditionProperty} condition values must be a number or null`));
        }
        if (
          !_.startsWith(conditionProperty, "amount") &&
          !_.isArray(conditionValues) &&
          !_.isNull(conditionValues)
        ) {
          errors.push(new Error(`${conditionProperty} condition values must be an array or null`));
        }
      });
    }
    // check 'set' action
    if (!_.isEmpty(rule.set)) {
      _.keys(rule.set).forEach((actionProperty) => {
        if (!allExpenseFields.some(({ property }) => property === actionProperty)) {
          errors.push(new Error(`Field ${actionProperty} doesn't exist`));
        }
      });
    }

    return errors;
  }

  static async validateRuleItems(
    ruleID: string,
    ctx: IContext,
  ): Promise<IRuleItemsValidationResult> {
    // @ts-expect-error TS18048
    const elasticClient = ctx.params.ElasticClient as ElasticClient;
    const invalidRuleItems = await elasticClient.findInvalidRuleItems(ruleID);
    await elasticClient.clearRuleItemValidationErrors(ruleID);
    await elasticClient.markDuplicatedRuleItems(ruleID, invalidRuleItems.duplicatedItemHashes);
    await elasticClient.markInvalidRuleItems(ruleID, invalidRuleItems.invalidItemIDs);
    return {
      hasInvalidRuleItems: _.values(invalidRuleItems).some((items) => !_.isEmpty(items)),
    };
  }

  static async updateHashesInRuleItems(ctx: IContext, ruleID: string, criteriaFields: string[]) {
    const ruleItems = await this.getAllRuleItemsByRuleID(ctx, ruleID);
    ctx.logger.verbose(`Were found ${ruleItems.length} rule items by ruleID ${ruleID}`);
    await PoliciesUtils.forEachBatch(ruleItems, async (items) => {
      items.forEach((item) => {
        item.conditions = item.conditions.filter((cond) => criteriaFields.includes(cond.property));
        item.hashes = MappingRuleItems.generateRuleItemHashes(
          MappingRuleItemsAdapter.transformModelValueToView(item.conditions),
          criteriaFields,
          ctx,
        );
      });
      // @ts-expect-error TS18048
      await ctx.params.ElasticClient.updateRuleItems(ruleID, items, false);
    });
    // @ts-expect-error TS18048
    await ctx.params.ElasticClient.handleRefreshMappingRules();
    await this.validateRuleItems(ruleID, ctx);
  }
}
