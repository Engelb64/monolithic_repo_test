import { describe, expect, it } from "vitest";

import { FormRuleBuilder } from "../formRuleBuilder";
import { ConditionOperator, LogicalOperator, PaymentType, type IDescribedValue } from "../types";

describe("Form Rule Builder", () => {
  it("it should create a new rule builder object", () => {
    const ruleBuilder = new FormRuleBuilder();
    const ruleBuilderTwo = new FormRuleBuilder();

    expect(ruleBuilder).to.exist;
    expect(ruleBuilderTwo).to.exist;
    expect(ruleBuilder !== ruleBuilderTwo).to.be.true;
  });

  it("should generate default description for General Form", () => {
    const ruleBuilder = new FormRuleBuilder();
    const rule = ruleBuilder.getRule();

    expect(rule).to.exist;

    const {
      description,
      evaluation: { actions, conditions, if: logicalOperator },
      type,
    } = rule;

    expect(description).to.equal("If expense does not trigger any other form, then use this form");
    expect(actions?.length).to.equal(0);
    expect(conditions.length).to.equal(0);
    expect(logicalOperator).to.be.null;
    expect(type).to.be.null;
  });

  it("should generate descriptions for Mileage form", () => {
    const ruleBuilder = new FormRuleBuilder();

    const property: IDescribedValue = {
      value: "paymentType",
      description: "Payment Type",
    };

    const value: IDescribedValue = {
      value: PaymentType.Mileage,
      description: "Mileage",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });

    const rule = ruleBuilder.getRule();

    expect(rule.description).to.equal("When user selects Mileage Expense, use this form");
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(1);
  });

  it("should generate descriptions for Personal form", () => {
    const ruleBuilder = new FormRuleBuilder();

    const property: IDescribedValue = {
      value: "paymentType",
      description: "Payment Type",
    };

    const value: IDescribedValue = {
      value: PaymentType.Personal,
      description: "Personal",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });

    const rule = ruleBuilder.getRule();

    expect(rule.description).to.equal("When user marks expense as Personal, use this form");
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(1);
  });

  it("should generate descriptions for Card expense form", () => {
    const ruleBuilder = new FormRuleBuilder();

    const property: IDescribedValue = {
      value: "paymentType",
      description: "Payment Type",
    };

    const value: IDescribedValue = {
      value: PaymentType.Card,
      description: "Card",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });

    const rule = ruleBuilder.getRule();

    expect(rule.description).to.equal("When user incurs a Centercard Expense, use this form");
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(1);
  });

  it("should generate description for custom forms", () => {
    const ruleBuilder = new FormRuleBuilder();

    let property: IDescribedValue = {
      value: "expenseType",
      description: "expense type",
    };

    let value: IDescribedValue = {
      value: "expense-type-id",
      description: "Training",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });

    let rule = ruleBuilder.getRule();

    expect(rule.description).to.equal("When expense type is equal to Training, use this form");
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(1);

    property = {
      value: "costCenter",
      description: "Cost Center",
    };

    value = {
      value: "cost-center-id",
      description: "Engineering",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.NEQ, value });
    ruleBuilder.setLogicalOperator(LogicalOperator.All);
    rule = ruleBuilder.getRule();

    expect(rule.description).to.equal(
      "When expense type is equal to Training and Cost Center is not equal to Engineering, use this form",
    );
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(2);

    property = {
      value: "userID",
      description: "User",
    };

    value = {
      value: "user-id",
      description: "John Prine",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });
    ruleBuilder.setLogicalOperator(LogicalOperator.Any);
    rule = ruleBuilder.getRule();

    expect(rule.description).to.equal(
      "When expense type is equal to Training or Cost Center is not equal to Engineering or User is equal to John Prine, use this form",
    );
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(3);
  });
});
