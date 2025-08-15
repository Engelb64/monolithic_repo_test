import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { RuleType, type IPolicyRuleRecord } from "../rules/Types";

export const defaultOrgRules: IPolicyRuleRecord[] = [
  {
    type: RuleType.directReimbursable,
    description: "Simple Reimbursement Rule",
    evaluation: {
      if: LogicalOperator.All,
      conditions: [
        {
          operator: ConditionOperator.EQ,
          property: "isOOP",
          value: true,
        },
        {
          operator: ConditionOperator.NEQ,
          property: "isPersonal",
          value: true,
        },
        {
          operator: ConditionOperator.EXISTS,
          property: "approvedDateTime",
          value: "unused",
        },
        {
          operator: ConditionOperator.EQ,
          property: "fields.reimbursement.isReimbursable",
          value: true,
        },
        {
          operator: ConditionOperator.EQ,
          property: "fields.reimbursement.isOrgDirectPolicy",
          value: true,
        },
        {
          operator: ConditionOperator.NOTEXISTS,
          property: "fields.reimbursement.scheduledPaymentDateTime",
          value: "unused",
        },
        {
          operator: ConditionOperator.EQ,
          property: "fields.reimbursement.status",
          value: "Unpaid",
        },
      ],
      actions: [
        {
          operator: "reimburseExpense",
          value: "bimonthly",
        },
      ],
    },
  } as IPolicyRuleRecord, // @FIXME Either fix this or fix the class to make properties optional
];
