import { ConditionOperator, LogicalOperator, PaymentType } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";

export const mileageExpenseForm = {
  lockedFields: [
    "Mileage Details",
    "merchant.name",
    "isPersonal",
    "expenseTypeID",
    "costCenterID",
    "amount",
    "paymentType",
    "fields.mileage.route",
    "fields.mileage.isRoundTrip",
    "fields.mileage.distance",
    "fields.mileage.distanceUnits",
    "fields.mileage.distanceMode",
    "fields.mileage.reimbursementRate",
    "receipt",
  ],
  isDeleted: false,
  name: "Mileage Expense Form",
  description: "When user selects Mileage Expense, use this form",
  isUserDefined: false,
  formSelectionConditions: [
    {
      if: LogicalOperator.All,
      conditions: [
        {
          property: "paymentType",
          operator: "eq",
          value: PaymentType.Mileage,
        },
      ],
    },
  ],
  fields: [
    {
      name: "Mileage Details",
      property: "fields.mileage",
      isInline: false,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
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
      property: "purpose",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "amount",
      isRequired: true,
      isVisible: false,
      isEnabled: false,
    },
    {
      property: "receipt",
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: true,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "fields.mileage.distanceMode",
              value: "Calculate by route",
            },
          ],
          if: LogicalOperator.All,
          isCenterManaged: true,
        },
      ],
    },
  ],
  type: FormFieldItemType.FORM,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
