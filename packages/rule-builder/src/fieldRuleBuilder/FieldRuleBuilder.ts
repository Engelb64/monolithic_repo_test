import { BaseRuleBuilder } from "../BaseRuleBuilder";
import { PaymentType } from "../types";
import type { IFieldRuleInputAction } from "./types";

export class FieldRuleBuilder extends BaseRuleBuilder<null> {
  private _fieldName: string;

  private _actionValueLabels: string[];

  constructor() {
    super();
    this._fieldName = "";
    this._actionValueLabels = [];
    this._conditionDescriptionContext = {
      paymentTypes: [PaymentType.Card, PaymentType.Reimbursable],
    };
  }

  setFieldName(fieldName: string): void {
    this._fieldName = fieldName;
  }

  getActionText(): string {
    let result = " make";
    if (this._fieldName) {
      result += ` ${this._fieldName}`;
    }
    if (this._actions.length === 0) {
      return `${result} ...`;
    }
    const actionLabels = this._actionValueLabels.join(" and ");

    return `${result} ${actionLabels}`;
  }

  addFieldRuleActions(actions: IFieldRuleInputAction[]): void {
    const operator = "set";
    this._actionValueLabels = actions.map(({ valueLabel }) => valueLabel || "").filter(Boolean);
    this._actions = actions.map(({ value, field }) => ({
      operator,
      value,
      property: field,
    }));
    this._evaluation.actions = [...this._actions];
  }
}
