import { beforeEach, describe, expect, it } from "vitest";

import type { IFieldRuleInputAction } from "../fieldRuleBuilder";
import { FieldRuleBuilder } from "../fieldRuleBuilder/FieldRuleBuilder";
import {
  ConditionOperator,
  DescriptionFormat,
  LogicalOperator,
  type IDescribedValue,
} from "../types";

let ruleBuilder: FieldRuleBuilder;

describe("Field Rule Builder", () => {
  beforeEach(() => {
    ruleBuilder = new FieldRuleBuilder();
  });
  it("it should create a new rule builder object", () => {
    const ruleBuilderTwo = new FieldRuleBuilder();

    expect(ruleBuilder).to.exist;
    expect(ruleBuilderTwo).to.exist;
    expect(ruleBuilder !== ruleBuilderTwo).to.be.true;
  });

  it("should add conditions", () => {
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

    expect(rule.description).to.equal("When expense type is equal to Training...");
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
      "When expense type is equal to Training and Cost Center is not equal to Engineering...",
    );
    expect(rule.evaluation.actions?.length).to.equal(0);
    expect(rule.evaluation.conditions.length).to.equal(2);
  });

  it("should add action", () => {
    ruleBuilder.setFieldName("notes");
    const arr: IFieldRuleInputAction[] = [
      {
        field: "state",
        value: "visibleAndRequired",
        valueLabel: "visible and required",
      },
    ];
    ruleBuilder.addFieldRuleActions(arr);

    const rule = ruleBuilder.getRule();

    expect(rule.description).to.equal("When ... make notes visible and required.");
  });

  it("should add action and condition", () => {
    let property: IDescribedValue = {
      value: "expenseType",
      description: "expense type",
    };

    let value: IDescribedValue = {
      value: "expense-type-id",
      description: "Training",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });
    ruleBuilder.setFieldName("notes");
    const actions: IFieldRuleInputAction[] = [
      {
        field: "isVisible",
        value: true,
        valueLabel: "visible",
      },
      {
        field: "isRequired",
        value: false,
        valueLabel: "optional",
      },
    ];
    ruleBuilder.addFieldRuleActions(actions);

    property = {
      value: "costCenter",
      description: "Cost Center",
    };

    value = {
      value: "cost-center-id",
      description: "Engineering",
    };

    const expectedOutput = {
      description:
        "When expense type is equal to Training or Cost Center is equal to Engineering make notes visible and optional.",
      evaluation: {
        conditions: [
          {
            property: "expenseType",
            value: "expense-type-id",
            operator: "eq",
            isExclusion: false,
          },
          {
            property: "costCenter",
            value: "cost-center-id",
            operator: "eq",
            isExclusion: false,
          },
        ],
        if: "any",
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isRequired",
            value: false,
          },
        ],
      },
      type: null,
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });
    ruleBuilder.setLogicalOperator(LogicalOperator.Any);

    const rule = ruleBuilder.getRule();
    expect(rule).to.deep.equal(expectedOutput);
    expect(rule.description).to.equal(
      "When expense type is equal to Training or Cost Center is equal to Engineering make notes visible and optional.",
    );
  });

  it("should generate description where action before condition", () => {
    ruleBuilder.setFieldName("notes");
    const arr: IFieldRuleInputAction[] = [
      {
        field: "visible",
        valueLabel: "visible",
      },
    ];
    ruleBuilder.addFieldRuleActions(arr);

    let rule = ruleBuilder.getRule(DescriptionFormat.ActionBeforeCondition);

    expect(rule.description).to.equal("Make notes visible when ...");

    const property: IDescribedValue = {
      value: "expenseType",
      description: "expense type",
    };

    const value: IDescribedValue = {
      value: "expense-type-id",
      description: "Training",
    };

    ruleBuilder.addCondition({ property, operator: ConditionOperator.EQ, value });
    rule = ruleBuilder.getRule(DescriptionFormat.ActionBeforeCondition);
    expect(rule.description).to.equal("Make notes visible when expense type is equal to Training.");

    ruleBuilder.setFieldName("");
    rule = ruleBuilder.getRule(DescriptionFormat.ActionBeforeCondition);
    expect(rule.description).to.equal("Make visible when expense type is equal to Training.");
  });
});
