import { BaseRuleBuilder } from "../BaseRuleBuilder";

export class FormRuleBuilder extends BaseRuleBuilder<null> {
  constructor() {
    super();
    this._defaultDescription = "If expense does not trigger any other form, then use this form";
  }

  protected getActionText(): string {
    return ", use this form";
  }

  protected actionsToString(): string {
    return this.getActionText();
  }
}
