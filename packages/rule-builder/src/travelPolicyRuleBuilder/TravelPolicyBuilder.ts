import { BaseRuleBuilder } from "../BaseRuleBuilder";
import { LogicalOperator, type NullableValue } from "../types";
import type { TravelPolicyType } from "./types";

export class TravelPolicyBuilder extends BaseRuleBuilder<TravelPolicyType> {
  constructor(type: TravelPolicyType) {
    super(type);
    this._defaultDescription = "This policy applies to all users in the company.";
    this.setLogicalOperator(LogicalOperator.All);
  }

  protected getDescription(): NullableValue<string> {
    if (!this._conditions.length) {
      return this._defaultDescription;
    }
    const representation = "This policy is applied if the ";
    const conditionPart = representation + this.conditionsToString(this._conditions);
    return `${conditionPart}${this._conditions.length ? "." : ""}`;
  }

  protected getActionText(): string {
    return "";
  }
}
