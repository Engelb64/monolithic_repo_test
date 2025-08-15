import { has, isEmpty, set } from "lodash";

import { ConditionOperator, type IAction, type ICondition } from "@core/rule-builder";

import type { IESRuleListItem } from "./Elastic";
import type { IPolicyRuleRecord, IRuleListItem, IRuleListItemView } from "./rules";

export class MappingRuleItemsAdapter {
  private static basedFields = ["orgID", "ruleID", "hashes", "sortableValue", "validationErrors"];

  static convertModelToView(ruleListItem: IRuleListItem): IRuleListItemView {
    const mappingRuleItem: IRuleListItemView = {
      ID: ruleListItem.ID,
      set: isEmpty(ruleListItem.set) ? {} : this.transformModelValueToView([ruleListItem.set]),
      conditions: isEmpty(ruleListItem.conditions)
        ? {}
        : this.transformModelValueToView(ruleListItem.conditions),
    };
    this.basedFields.forEach((p) => {
      if (has(ruleListItem, p)) set(mappingRuleItem, p, ruleListItem[p]);
    });

    return mappingRuleItem;
  }

  static convertViewToModel(view: IRuleListItemView, rule: IPolicyRuleRecord): IESRuleListItem {
    const { setValueToField, andSetValuesFrom } = this.getActionFromRule(rule);
    const setValue = this.transformViewValueToModel(view.set, [setValueToField], true);
    const mappingRuleItem = {
      ID: view.ID,
      set: setValue.length ? setValue[0] : {},
      conditions: this.transformViewValueToModel(view.conditions, andSetValuesFrom),
    };
    this.basedFields.forEach((p) => {
      if (has(view, p)) set(mappingRuleItem, p, view[p]);
    });
    return mappingRuleItem as IESRuleListItem;
  }

  static transformViewValueToModel(
    object,
    properties: string[],
    isSetValue = false,
  ): ICondition[] | Partial<IAction>[] {
    if (isEmpty(object) || !properties.length) return [];
    const values = [];
    properties.forEach((property) => {
      const value = object[property];
      const transformedValue: ICondition | Partial<IAction> = {
        property,
        value,
      };
      if (!isSetValue) {
        if (property === "amount" && value !== null) {
          const amountConds = Object.keys(object).filter((p) => p.startsWith(`${property}_`));
          if (amountConds.length) {
            amountConds.forEach((amountField) => {
              const [, operator] = amountField.split("_");
              // @ts-expect-error TS2345
              values.push({
                property,
                value: 0,
                operator,
              });
            });
            return;
          }
        } else {
          transformedValue.operator =
            object[property] === null ? ConditionOperator.EQ : ConditionOperator.OF;
        }
      }
      if (has(object, property)) {
        // @ts-expect-error TS2345
        values.push(transformedValue);
      }
    });
    return values;
  }

  static transformModelValueToView(values: ICondition[] | Partial<IAction>[]) {
    const newValue = {};
    values.forEach((v) => {
      const property =
        v.property === "amount" && v.value !== null ? `${v.property}_${v.operator}` : v.property;
      newValue[property] = v.value;
    });
    return newValue;
  }

  static getActionFromRule(rule: IPolicyRuleRecord): IAction {
    // @ts-expect-error TS2322
    return rule.evaluation?.actions?.find((item) => item.andSetValuesFrom);
  }
}
