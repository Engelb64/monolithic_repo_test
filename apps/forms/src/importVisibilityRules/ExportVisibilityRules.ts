import _ from "lodash";
import { toWords } from "number-to-words";

import type { ISearchListItemParams } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { ConditionOperator, type ICondition } from "@core/rule-builder";

import { Fields } from "../Fields";
import type { IFieldEvaluation, IFieldRecord } from "../Types";

const convertedOperator = {
  [ConditionOperator.OF]: ConditionOperator.EQ,
  [ConditionOperator.NOF]: ConditionOperator.NEQ,
  [ConditionOperator.EQ]: "Is",
  [ConditionOperator.NEQ]: "Is not",
  [ConditionOperator.GT]: "Greater Than",
  [ConditionOperator.LT]: "Less Than",
  [ConditionOperator.GTE]: "Greater Than Or Equal",
  [ConditionOperator.LTE]: "Less Than Or Equal",
};

enum ActionOnCondition {
  addConditionToExistSpreadRules = "addConditionToExistSpreadRules",
  addConvertedOperatorToExistSpreadRules = "addConvertedOperatorToExistSpreadRules",
  createRuleWithCondition = "createRuleWithCondition",
  createRulesWithConvertedOperator = "createRulesWithConvertedOperator",
}

class ExportVisibilityRules {
  private static getActionOnCondition(
    condition: ICondition,
    spreadRules: IFieldEvaluation[],
  ): ActionOnCondition {
    if ([ConditionOperator.OF, ConditionOperator.NOF].includes(condition.operator)) {
      if (spreadRules.length) {
        return ActionOnCondition.addConvertedOperatorToExistSpreadRules;
      }
      return ActionOnCondition.createRulesWithConvertedOperator;
    }
    if (spreadRules.length) {
      return ActionOnCondition.addConditionToExistSpreadRules;
    }
    return ActionOnCondition.createRuleWithCondition;
  }

  private static spreadRule(rule: IFieldEvaluation): IFieldEvaluation[] {
    let numberOfRepeatingAmount = 0;
    const getPropertyCondition = (condition: ICondition): string => {
      if (condition.property === "amount") {
        if (numberOfRepeatingAmount) {
          numberOfRepeatingAmount++;
          const word = toWords(numberOfRepeatingAmount);
          return `amount${word.charAt(0).toUpperCase() + word.slice(1)}`;
        }
        numberOfRepeatingAmount = 1;
        return condition.property;
      }
      return condition.property;
    };

    const spreadRules: IFieldEvaluation[] = [];

    _.cloneDeep(rule).conditions.forEach((condition) => {
      const conditionProperty = getPropertyCondition(condition);

      switch (this.getActionOnCondition(condition, spreadRules)) {
        case ActionOnCondition.addConvertedOperatorToExistSpreadRules: {
          spreadRules.forEach(function (spreadRule) {
            (condition.value as string[]).forEach((v) => {
              if (
                spreadRule.conditions.some((c) => c.property === conditionProperty && c.value === v)
              )
                return;

              if (spreadRule.conditions.some((c) => c.property === conditionProperty)) {
                spreadRules.push({
                  ...spreadRule,
                  conditions: spreadRule.conditions.map((c) =>
                    c.property === conditionProperty ? { ...c, value: v } : c,
                  ),
                });
              } else {
                spreadRule.conditions.push({
                  operator: convertedOperator[condition.operator],
                  value: v,
                  property: conditionProperty,
                });
              }
            });
          });

          break;
        }
        case ActionOnCondition.createRulesWithConvertedOperator: {
          (condition.value as string[]).forEach((v) => {
            const newConditionForSpreadRule = {
              operator: convertedOperator[condition.operator],
              value: v,
              property: conditionProperty,
            };
            spreadRules.push({ ...rule, conditions: [newConditionForSpreadRule] });
          });

          break;
        }
        case ActionOnCondition.addConditionToExistSpreadRules: {
          spreadRules.forEach((spreadRule) => {
            spreadRule.conditions.push({ ...condition, property: conditionProperty });
          });
          break;
        }
        case ActionOnCondition.createRuleWithCondition: {
          spreadRules.push({ ...rule, conditions: [condition] });
          break;
        }
      }
    });

    return spreadRules;
  }

  private static updateHeader(
    existingHeader: string[],
    conditionsRule: ICondition[],
    fieldsDictionary: Record<string, { fieldID: string; name: string }>,
  ): void {
    conditionsRule.forEach((conditionRule) => {
      const fieldName = this.getFieldName(conditionRule.property, fieldsDictionary);

      if (!existingHeader.includes(fieldName)) {
        existingHeader.push(...[fieldName, `${fieldName}:operator`]);
      }
    });
  }

  private static generateFieldsDictionaryByProperty(
    fields: IFieldRecord[],
  ): Record<string, { fieldID: string; name: string }> {
    return fields.reduce((acc, field) => {
      acc[field.property] = { name: field.name, fieldID: field.ID };
      return acc;
    }, {});
  }

  private static getFieldName(
    property: string,
    dictionary: Record<string, { fieldID: string; name: string }>,
  ): string {
    return property.toLowerCase().includes("amount")
      ? property.charAt(0).toUpperCase() + property.slice(1)
      : // @ts-expect-error TS2532
        dictionary[property].name;
  }

  private static async getMapSearchedListItems(
    ctx: IContext,
    visibilityRules: IFieldEvaluation[],
    fieldsDictionary: Record<string, { fieldID: string; name: string }>,
  ) {
    const searchParams: ISearchListItemParams[] = [];
    for (const visibilityRule of visibilityRules) {
      for (const condition of visibilityRule.conditions) {
        if (Array.isArray(condition.value)) {
          for (const value of condition.value) {
            ExportVisibilityRules.updateSearchParams({
              searchParams,
              property: condition.property,
              listItem: value,
              fieldsDictionary,
            });
          }
        } else {
          ExportVisibilityRules.updateSearchParams({
            searchParams,
            property: condition.property,
            listItem: condition.value as string,
            fieldsDictionary,
          });
        }
      }
    }
    const listItems = await Fields.searchListItems({
      orgID: ctx.user.orgID,
      searchParams,
      showDeleted: true,
      ctx,
    });
    return _.keyBy(listItems, "ID");
  }

  private static updateSearchParams({
    searchParams,
    property,
    listItem,
    fieldsDictionary,
  }: {
    fieldsDictionary: Record<string, { fieldID: string; name: string }>;
    listItem: string;
    property: string;
    searchParams: ISearchListItemParams[];
  }): void {
    if (!["costCenterID", "expenseTypeID", "userID"].includes(property)) return;

    const param = searchParams.find(
      (params) =>
        // @ts-expect-error TS2532
        params.property === property || params.fieldID === fieldsDictionary[property].fieldID,
    );

    if (!param)
      searchParams.push({
        property,
        listItems: [listItem],
        // @ts-expect-error TS2532
        fieldID: fieldsDictionary[property].fieldID,
      });
    // use link on object
    if (param?.listItems?.length && !param?.listItems?.includes(listItem))
      param.listItems.push(listItem);
  }

  static async exportVisibilityRules({
    ctx,
    items,
    field,
    headers,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    headers: string[];
    items: string[][];
  }): Promise<string[][]> {
    ctx.logger.verbose("Start exporting visibility rules...");
    const orgFields = await Fields.getByOrgID({
      orgID: ctx.user.orgID,
      ctx,
      showDeleted: true,
      insertListItems: false,
      showCenterManagedFields: false,
    });
    const fieldsDictionary = this.generateFieldsDictionaryByProperty(orgFields);

    const indexRuleIDs = headers.indexOf("ruleIDs");
    const existingItemsAndRules = [[...headers.slice(0, indexRuleIDs), "conditionRule"]];

    let index = 0;
    const mapListItemsByID = await ExportVisibilityRules.getMapSearchedListItems(
      ctx,

      // @ts-expect-error TS2345
      field.visibilityRules,
      fieldsDictionary,
    );

    for await (const item of items) {
      if (!index) {
        index++;
        continue;
      }

      // @ts-expect-error TS18048
      const rule = field.visibilityRules.find(({ ID }) => ID === item[indexRuleIDs]);

      if (rule) {
        const spreadRules = this.spreadRule(rule);

        _.forEach(spreadRules, (spreadRule) => {
          const row: string[] = [];

          // @ts-expect-error TS2345
          this.updateHeader(existingItemsAndRules[0], spreadRule.conditions, fieldsDictionary);

          row.push(...[...item.slice(0, indexRuleIDs), spreadRule.if as string]);
          spreadRule.conditions.forEach((condition) => {
            const fieldName = this.getFieldName(condition.property, fieldsDictionary);

            // @ts-expect-error TS2532
            const nameIndex = existingItemsAndRules[0].indexOf(fieldName);

            // @ts-expect-error TS2532
            const operatorIndex = existingItemsAndRules[0].indexOf(`${fieldName}:operator`);
            const conditionValue = condition.property.toLowerCase().includes("amount")
              ? `$${Number(condition.value) / 100}`
              : (mapListItemsByID[condition.value as string]?.name ?? condition.value);

            row[nameIndex] = conditionValue as string;
            row[operatorIndex] = convertedOperator[condition.operator];
          });
          existingItemsAndRules.push(row);
        });
      } else {
        existingItemsAndRules.push(item.slice(0, indexRuleIDs));
      }
      index++;
    }

    ctx.logger.verbose("Finish exporting visibility rules...");
    return existingItemsAndRules;
  }
}

export default ExportVisibilityRules;
