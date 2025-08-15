import { SUBMITTED_STATUSES } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator, PaymentType } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";

export const personalExpenseForm = {
  lockedFields: [
    "dateTime",
    "merchant.name",
    "isPersonal",
    "expenseTypeID",
    "costCenterID",
    "amount",
    "paymentType",
    "fields.forex.originatingCurrency.name",
    "fields.forex.originatingCurrency.amountRaw",
    "fields.mileage.route",
    "fields.mileage.isRoundTrip",
    "fields.mileage.distance",
    "fields.mileage.distanceUnits",
    "fields.mileage.distanceMode",
    "fields.mileage.reimbursementRate",
    "receipt",
  ],
  isDeleted: false,
  name: "Personal Expense Form",
  description: "When user marks expense as Personal, use this form",
  isUserDefined: false,
  formSelectionConditions: [
    {
      if: LogicalOperator.All,
      conditions: [
        {
          property: "paymentType",
          operator: "eq",
          value: PaymentType.Personal,
        },
      ],
    },
  ],
  fields: [
    {
      name: "Transaction Details",
      property: "fields.forex",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "isPersonal",
      decorations: {
        name: "Mark as personal",
      },
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "name",
              value: "Mark as non-reimbursable",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "expenseTypeID",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "costCenterID",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "amount",
      isRequired: true,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.OF,
              property: "status",
              value: SUBMITTED_STATUSES,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.NOTEXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "name",
              value: "Split amount",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "fields.forex.originatingCurrency.amountRaw",
      decorations: {
        name: "Amount",
      },
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.OF,
              property: "status",
              value: SUBMITTED_STATUSES,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.splits.forex",
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "name",
              value: "Split amount",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "fields.forex.originatingCurrency.name",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.OF,
              property: "status",
              value: SUBMITTED_STATUSES,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.name",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "receipt",
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: true,
    },
  ],
  type: FormFieldItemType.FORM,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
