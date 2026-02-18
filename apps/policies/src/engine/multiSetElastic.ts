import _ from "lodash";

import type { IBatchEvent, IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import type { IAction } from "@core/rule-builder";

import { MappingRuleItemsAdapter } from "../MappingRuleItemsAdapter";
import { SpecialValues } from "../Types";
import { ActionExecutionStatus, type IActionHandler } from "./Types";

class MultiSetElastic {
  static async getExecutableRuleItems({
    rule,
    action,
    entity,
    ctx,
  }: {
    action: IAction;
    ctx: IContext;
    entity: Partial<IExpense>;
    rule: { ID?: string };
  }) {
    let ruleItems = [];
    const { orgID } = ctx.user;
    try {
      // @ts-expect-error TS18048
      const existingRuleItemsOld = await ctx.params.ElasticClient.getRuleItemsByExpense({
        orgID,
        ruleID: rule.ID,
        expense: entity,
        action,
      });
      ruleItems = existingRuleItemsOld.map((ruleItemOld) =>
        MappingRuleItemsAdapter.convertModelToView(ruleItemOld),
      );
    } catch (error) {
      // @ts-expect-error TS2339
      const reason = error?.message ?? error;
      ctx.logger.warn(
        `Could not get items for rule ${rule.ID}. The rule is not applied. Reason: ${reason}`,
      );
    }
    const executableRuleItems = ruleItems.map((ruleItem) => {
      let specificity = "";
      let accuracy = 0;
      action.andSetValuesFrom.forEach((property) => {
        if (
          // @ts-expect-error TS2339
          _.has(ruleItem.conditions, property) ||
          (property === "amount" &&
            ["amount_gt", "amount_lt", "amount_eq"].some((amountProp) =>
              // @ts-expect-error TS2339
              _.has(ruleItem.conditions, amountProp),
            ))
        ) {
          specificity += 1;
          accuracy += 1;
        } else {
          specificity += 0;
        }
      });
      specificity = `${accuracy}${specificity}`;
      return {
        // @ts-expect-error TS2698
        ...ruleItem,
        specificity: _.toNumber(specificity),
      };
    });

    return _.orderBy(executableRuleItems, "specificity", "desc");
  }

  static applyChanges({
    setObject,
    entity,
    changes,
    ctx,
  }: {
    changes: Partial<IAction>;
    ctx: IContext;
    entity: IExpense;
    setObject;
  }) {
    if (_.isEmpty(setObject)) {
      return;
    }
    for (const key in setObject) {
      if (entity.isASplit === false) {
        if (!changes.update) {
          changes.update = {
            userID: ctx.user.ID,
            userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
          };
        }
        _.set(changes.update, key, setObject[key]);
      } else {
        _.set(entity, key, setObject[key]);
      }

      if (changes?.update) {
        ctx.logger.verbose(
          `multiSetElastic action non-splits changes ${JSON.stringify(changes.update)}`,
        );
      }
    }
  }

  static isMatch(condition, expense): boolean {
    const otherConditions = _.pickBy(condition, (val, key) => !_.startsWith(key, "amount"));
    const amountConditions = _.pickBy(condition, (val, key) => _.startsWith(key, "amount"));
    const conditions = _.isEmpty(amountConditions)
      ? { ...otherConditions }
      : {
          ...otherConditions,
          amount: _.toPairs(amountConditions),
        };

    return Object.keys(conditions).every((property) => {
      const expenseValue = _.get(expense, property);

      let conditionPropertyValue = _.get(conditions, property);
      // Convert "null" string from Elasticsearch to actual null value
      if (
        !property.startsWith("customFields.") &&
        property !== "expenseTypeID" &&
        property !== "costCenterID" &&
        (conditionPropertyValue === "null" || conditionPropertyValue === "undefined")
      ) {
        conditionPropertyValue = null;
      }

      if (property === "amount") {
        return MultiSetElastic.isAmountMatch(_.get(conditions, property), expenseValue);
      }
      if (
        conditionPropertyValue === SpecialValues.AnyValue ||
        conditionPropertyValue === "[any value]"
      ) {
        // "Any Value" condition: match any expense value (including null/blank)
        return true;
      }
      if (Array.isArray(conditionPropertyValue)) {
        return conditionPropertyValue.includes(expenseValue);
      }
      if (conditionPropertyValue === null) {
        // "Blank" condition: match null, undefined, or empty string
        return (
          expenseValue === null ||
          expenseValue === undefined ||
          expenseValue === ""
        );
      }

      return expenseValue === conditionPropertyValue;
    });
  }

  static isAmountMatch(amountConditions, expenseValue): boolean {
    return amountConditions.some((value) => {
      switch (value[0]) {
        case "amount_eq":
          return expenseValue === value[1];
        case "amount_gt":
          return expenseValue > value[1];
        case "amount_lt":
          return expenseValue < value[1];
        default:
          return false;
      }
    });
  }

  static getApplicableRuleItems(expense, ruleItems) {
    const applicableRuleItems = [];
    for (const ruleItem of ruleItems) {
      if (
        applicableRuleItems.length &&
        // @ts-expect-error TS2532
        applicableRuleItems.at(-1).specificity !== ruleItem.specificity
      ) {
        return applicableRuleItems;
      }
      if (_.isEmpty(ruleItem.conditions) || MultiSetElastic.isMatch(ruleItem.conditions, expense)) {
        // @ts-expect-error TS2345
        applicableRuleItems.push(ruleItem);
      }
    }
    return applicableRuleItems;
  }

  static async executeRule({
    rule,
    expense,
    changes,
    action,
    ctx,
    basicListItemsMap,
  }: {
    action: IAction;
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
    orgID: string;
    rule: { ID?: string };
    basicListItemsMap?: object | null;
  }): Promise<ActionExecutionStatus> {
    if ((expense.hasSplits && !expense.areSplitsInDraft) || (expense.isASplit && expense.isDraft))
      return ActionExecutionStatus.notActed;

    if (_.isArray(action.andSetValuesFrom) && _.isEmpty(action.andSetValuesFrom)) {
      ctx.logger.verbose(`Mapping rule ${rule.ID} has no conditions.`);
      // the case if mapping rule has no condition properties, set default value
      return MultiSetElastic.applyDefaultValue({
        ctx,
        expense,
        changes,
        action,
      });
    }

    const partOfExpense: Partial<IExpense> = {};
    action.andSetValuesFrom.forEach((property) => {
      let value;
      if (property.startsWith("customFields.") || property === "paymentType") {
        value = _.get(basicListItemsMap, [property, "ID"], null);
      } else if (property === "glCode") {
        value = _.get(basicListItemsMap, ["expenseTypeID", "glCodeID"], null);
      } else {
        value = _.get(expense, property, null);
      }
      _.set(partOfExpense, property, value);
    });

    const ruleItems = await MultiSetElastic.getExecutableRuleItems({
      rule,
      action,
      entity: partOfExpense,
      ctx,
    });
    const applicableRuleItems = MultiSetElastic.getApplicableRuleItems(partOfExpense, ruleItems);

    if (applicableRuleItems.length > 0) {
      if (applicableRuleItems.length > 1) {
        ctx.logger.warn(
          `Were found ${applicableRuleItems.length} applicable rule items with the same specificity by rule ${rule.ID}`,
        );
      }
      MultiSetElastic.applyChanges({
        // @ts-expect-error TS2532
        setObject: applicableRuleItems[0].set,
        entity: expense,
        changes,
        ctx,
      });
      return ActionExecutionStatus.acted;
    }

    if (applicableRuleItems.length === 0) {
      ctx.logger.verbose(`No found applicable rule items by rule ${rule.ID}`);
      return MultiSetElastic.applyDefaultValue({
        ctx,
        expense,
        changes,
        action,
      });
    }
    return ActionExecutionStatus.notActed;
  }

  static applyDefaultValue({
    ctx,
    expense,
    changes,
    action,
  }: {
    action: IAction;
    changes: IBatchEvent;
    ctx: IContext;
    expense: IExpense;
  }) {
    if (action.defaultValue) {
      ctx.logger.verbose(`Try to apply default value ${action.defaultValue}`);
      MultiSetElastic.applyChanges({
        setObject: { [action.setValueToField]: action.defaultValue },
        entity: expense,
        changes,
        ctx,
      });
      return ActionExecutionStatus.acted;
    } else {
      const oldValue = _.get(expense, action.setValueToField);
      if (!_.isNil(oldValue)) {
        MultiSetElastic.applyChanges({
          setObject: { [action.setValueToField]: null },
          entity: expense,
          changes,
          ctx,
        });
      }
      return ActionExecutionStatus.notActed;
    }
  }
}

export const multiSetElastic: IActionHandler = {
  ID: "multiSetElastic",
  text: "multiSetFieldElastic",
  execute: async ({
    orgID,
    entity,
    action,
    changes,
    ctx,
    rule,
    basicListItemsMap,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
    basicListItemsMap?: object | null;
    rule?: { ID?: string };
  }): Promise<ActionExecutionStatus> => {
    return await MultiSetElastic.executeRule({
      orgID,
      rule: rule!,
      expense: entity,
      changes,
      action,
      ctx,
      basicListItemsMap,
    });
  },
  getText: (action) => {
    return `Multi Set, conditional properties ${action.andSetValuesFrom}`;
  },
};
