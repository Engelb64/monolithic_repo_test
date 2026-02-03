import moment from "moment";
import { describe, expect, it } from "vitest";

import {
  ApprovalRuleType,
  type IApprovalRuleInputParameters,
  type IGeneratorInput,
} from "../approvalRuleBuilder/types";
import { ActionValueType, ApprovalRuleBuilder, generateApprovalRule, PaymentType } from "../index";
import { ConditionOperator, LogicalOperator, RuleStatus, type IDescribedValue } from "../types";

describe("Rule Builder", () => {
  describe("Approval Rule Builder", () => {
    it("it should create a new approval rule builder object", () => {
      const ruleBuilder = new ApprovalRuleBuilder();
      const ruleBuilderTwo = new ApprovalRuleBuilder();

      expect(ruleBuilder).to.exist;
      expect(ruleBuilderTwo).to.exist;
      expect(ruleBuilder !== ruleBuilderTwo).to.be.true;
    });

    it("it create get a default approval rule", () => {
      const ruleBuilder = new ApprovalRuleBuilder();
      const rule = ruleBuilder.getRule();
      const today = moment.utc().toISOString().slice(0, 10);

      expect(rule).to.exist;

      const {
        description,
        effectiveDateTime,
        endDateTime,
        evaluation: {
          actions,
          conditions,
          if: logicalOperator, // "if" is a tricky variable name...
        },
        isDeleted,
        status,
        type,
      } = rule;

      expect(description).to.be.null;
      expect(effectiveDateTime.slice(0, 10)).to.equal(today);
      expect(endDateTime).to.be.null;
      expect(actions?.length).to.equal(0);
      expect(conditions.length).to.equal(0);
      expect(logicalOperator).to.equal(LogicalOperator.All);
      expect(isDeleted).to.be.false;
      expect(status).to.equal(RuleStatus.Active);
      expect(type).to.be.null;
    });

    it("constructor should accept parameters", () => {
      const tomorrow = moment().add(1, "day").utc().toISOString();
      const tenDays = moment().add(10, "day").utc().toISOString();
      const ruleParameters: IApprovalRuleInputParameters = {
        effectiveDateTime: tomorrow,
        endDateTime: tenDays,
        isDeleted: true,
        status: RuleStatus.Active,
      };
      const ruleBuilder = new ApprovalRuleBuilder(ApprovalRuleType.Custom, ruleParameters);
      const rule = ruleBuilder.getRule();

      expect(rule.description).to.be.null;
      expect(rule.effectiveDateTime).to.equal(tomorrow);
      expect(rule.endDateTime).to.equal(tenDays);
      expect(rule.evaluation.actions?.length).to.equal(0);
      expect(rule.evaluation.conditions.length).to.equal(0);
      expect(rule.evaluation.if).to.equal(LogicalOperator.All);
      expect(rule.isDeleted).to.be.true;
      expect(rule.status).to.equal(RuleStatus.Active);
      expect(rule.type).to.equal("expenses.approval.setApprover.custom");
    });

    it("should add conditions", () => {
      const ruleBuilder = new ApprovalRuleBuilder();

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
        "When expense type is equal to Training or Cost Center is not equal to Engineering or User is equal to John Prine...",
      );
      expect(rule.evaluation.actions?.length).to.equal(0);
      expect(rule.evaluation.conditions.length).to.equal(3);
    });

    it("should add custom approver action", () => {
      const ruleBuilder = new ApprovalRuleBuilder();

      ruleBuilder.addCustomApproverAction([
        {
          value: "user-id",
          valueLabel: "Bill Withers",
          valueType: ActionValueType.Approver,
        },
      ]);
      const rule = ruleBuilder.getRule();

      expect(rule.description).to.equal("When ... set Bill Withers to be an approver.");
    });
  });

  describe("generateRule", () => {
    it("should create a new rule from a form input", () => {
      const formData: IGeneratorInput = {
        startDateTime: "2020-01-01T00:00:00.000Z",
        conditions: [
          {
            field: "costCenter",
            fieldLabel: "Cost Center",
            operator: ConditionOperator.EQ,
            value: "cc-ID",
            valueLabel: "Sales & Marketing",
          },
          {
            field: "amount",
            fieldLabel: "Amount",
            operator: ConditionOperator.GT,
            value: 1000000,
            valueLabel: "$10,000",
          },
          {
            field: "currentApprover.user.ID",
            fieldLabel: "current approver",
            operator: ConditionOperator.NEQ,
            value: "sector-seven-g",
            valueLabel: "Homer Simpson",
            isExclusion: true,
          },
        ],
        actions: [
          {
            field: "approvers",
            fieldLabel: "Approvers",
            values: [
              {
                value: "sector-seven-g",
                valueLabel: "Homer Simpson",
                valueType: ActionValueType.Approver,
              },
              {
                value: "123",
                valueLabel: "Stan Smith",
                valueType: ActionValueType.Approver,
              },
            ],
          },
        ],
        status: RuleStatus.Active,
        type: ApprovalRuleType.Custom,
      };

      const expectedOutput = {
        status: RuleStatus.Active,
        effectiveDateTime: "2020-01-01T00:00:00.000Z",
        isDeleted: false,
        description:
          "When Cost Center is equal to Sales & Marketing and Amount is greater than $10,000 and current approver is not equal to Homer Simpson set Homer Simpson then Stan Smith to be an approver.",
        evaluation: {
          conditions: [
            {
              property: "costCenter",
              value: "cc-ID",
              operator: "eq",
              isExclusion: false,
            },
            {
              property: "amount",
              value: 1000000,
              operator: "gt",
              isExclusion: false,
            },
            {
              property: "currentApprover.user.ID",
              value: "sector-seven-g",
              operator: "neq",
              isExclusion: true,
            },
          ],
          if: "all",
          actions: [
            {
              approvers: [
                {
                  fullName: "Homer Simpson",
                  ID: "sector-seven-g",
                },
                {
                  fullName: "Stan Smith",
                  ID: "123",
                },
              ],
              operator: "setApprover",
            },
          ],
        },
        endDateTime: null,
        type: "expenses.approval.setApprover.custom",
      };

      const actualOutput = generateApprovalRule(formData);

      expect(actualOutput).to.deep.equal(expectedOutput);
    });

    it("should create a new auto approve rule from a form input", () => {
      const formData: IGeneratorInput = {
        startDateTime: "2020-01-01T00:00:00.000Z",
        conditions: [
          {
            field: "costCenter",
            fieldLabel: "Cost Center",
            operator: ConditionOperator.EQ,
            value: "cc-ID",
            valueLabel: "Sales & Marketing",
          },
          {
            field: "amount",
            fieldLabel: "Amount",
            operator: ConditionOperator.GT,
            value: 1000000,
            valueLabel: "$10,000",
          },
          {
            field: "currentApprover.user.ID",
            fieldLabel: "current approver",
            operator: ConditionOperator.NEQ,
            value: "sector-seven-g",
            valueLabel: "Homer Simpson",
            isExclusion: true,
          },
        ],
        actions: [],
        status: RuleStatus.Active,
        type: ApprovalRuleType.AutoApprove,
      };

      const expectedOutput = {
        status: "active",
        effectiveDateTime: "2020-01-01T00:00:00.000Z",
        isDeleted: false,
        description:
          "When Cost Center is equal to Sales & Marketing and Amount is greater than $10,000 and current approver is not equal to Homer Simpson will be automatically approved.",
        evaluation: {
          conditions: [
            {
              property: "costCenter",
              value: "cc-ID",
              operator: "eq",
              isExclusion: false,
            },
            {
              property: "amount",
              value: 1000000,
              operator: "gt",
              isExclusion: false,
            },
            {
              property: "currentApprover.user.ID",
              value: "sector-seven-g",
              operator: "neq",
              isExclusion: true,
            },
          ],
          if: "all",
          actions: [
            {
              operator: "autoApprove",
              parameters: undefined,
            },
          ],
        },
        endDateTime: null,
        type: "expenses.approval.autoApprove",
      };

      const actualOutput = generateApprovalRule(formData);

      expect(actualOutput).to.deep.equal(expectedOutput);
    });

    it("should create a new rule from a form input with any as a logical operator", () => {
      const formData: IGeneratorInput = {
        startDateTime: "2020-01-01T00:00:00.000Z",
        conditions: [
          {
            field: "costCenter",
            fieldLabel: "Cost Center",
            operator: ConditionOperator.EQ,
            value: "cc-ID",
            valueLabel: "Sales & Marketing",
          },
          {
            field: "amount",
            fieldLabel: "Amount",
            operator: ConditionOperator.GT,
            value: 1000000,
            valueLabel: "$10,000",
          },
          {
            field: "currentApprover.user.ID",
            fieldLabel: "current approver",
            operator: ConditionOperator.NEQ,
            value: "sector-seven-g",
            valueLabel: "Homer Simpson",
            isExclusion: true,
          },
        ],
        actions: [
          {
            field: "approvers",
            fieldLabel: "Approvers",
            values: [
              {
                value: "sector-seven-g",
                valueLabel: "Homer Simpson",
                valueType: ActionValueType.Approver,
              },
              {
                value: "123",
                valueLabel: "Stan Smith",
                valueType: ActionValueType.Approver,
              },
            ],
          },
        ],
        status: RuleStatus.Active,
        type: ApprovalRuleType.Custom,
        logicalOperator: LogicalOperator.Any,
      };

      const expectedOutput = {
        status: RuleStatus.Active,
        effectiveDateTime: "2020-01-01T00:00:00.000Z",
        isDeleted: false,
        description:
          "When Cost Center is equal to Sales & Marketing or Amount is greater than $10,000 or current approver is not equal to Homer Simpson set Homer Simpson then Stan Smith to be an approver.",
        evaluation: {
          conditions: [
            {
              property: "costCenter",
              value: "cc-ID",
              operator: "eq",
              isExclusion: false,
            },
            {
              property: "amount",
              value: 1000000,
              operator: "gt",
              isExclusion: false,
            },
            {
              property: "currentApprover.user.ID",
              value: "sector-seven-g",
              operator: "neq",
              isExclusion: true,
            },
          ],
          if: "any",
          actions: [
            {
              approvers: [
                {
                  fullName: "Homer Simpson",
                  ID: "sector-seven-g",
                },
                {
                  fullName: "Stan Smith",
                  ID: "123",
                },
              ],
              operator: "setApprover",
            },
          ],
        },
        endDateTime: null,
        type: "expenses.approval.setApprover.custom",
      };

      const actualOutput = generateApprovalRule(formData);

      expect(actualOutput).to.deep.equal(expectedOutput);
    });

    it("should create a new rule from using paymentType field in condition", () => {
      const formData: IGeneratorInput = {
        startDateTime: "2020-01-01T00:00:00.000Z",
        conditions: [
          {
            field: "costCenter",
            fieldLabel: "Cost Center",
            operator: ConditionOperator.EQ,
            value: "cc-ID",
            valueLabel: "Sales & Marketing",
          },
          {
            field: "paymentType",
            fieldLabel: "Payment Type",
            operator: ConditionOperator.EQ,
            value: PaymentType.Mileage,
            valueLabel: "Mileage",
          },
          {
            field: "currentApprover.user.ID",
            fieldLabel: "current approver",
            operator: ConditionOperator.NEQ,
            value: "sector-seven-g",
            valueLabel: "Homer Simpson",
            isExclusion: true,
          },
        ],
        actions: [
          {
            field: "approvers",
            fieldLabel: "Approvers",
            values: [
              {
                value: "sector-seven-g",
                valueLabel: "Homer Simpson",
                valueType: ActionValueType.Approver,
              },
              {
                value: "123",
                valueLabel: "Stan Smith",
                valueType: ActionValueType.Approver,
              },
            ],
          },
        ],
        status: RuleStatus.Active,
        type: ApprovalRuleType.Custom,
        logicalOperator: LogicalOperator.Any,
      };

      const expectedOutput = {
        status: RuleStatus.Active,
        effectiveDateTime: "2020-01-01T00:00:00.000Z",
        isDeleted: false,
        description:
          "When Cost Center is equal to Sales & Marketing or user selects Mileage Expense or current approver is not equal to Homer Simpson set Homer Simpson then Stan Smith to be an approver.",
        evaluation: {
          conditions: [
            {
              property: "costCenter",
              value: "cc-ID",
              operator: "eq",
              isExclusion: false,
            },
            {
              property: "paymentType",
              value: PaymentType.Mileage,
              operator: "eq",
              isExclusion: false,
            },
            {
              property: "currentApprover.user.ID",
              value: "sector-seven-g",
              operator: "neq",
              isExclusion: true,
            },
          ],
          if: "any",
          actions: [
            {
              approvers: [
                {
                  fullName: "Homer Simpson",
                  ID: "sector-seven-g",
                },
                {
                  fullName: "Stan Smith",
                  ID: "123",
                },
              ],
              operator: "setApprover",
            },
          ],
        },
        endDateTime: null,
        type: "expenses.approval.setApprover.custom",
      };

      const actualOutput = generateApprovalRule(formData);

      expect(actualOutput).to.deep.equal(expectedOutput);
    });
  });
});
