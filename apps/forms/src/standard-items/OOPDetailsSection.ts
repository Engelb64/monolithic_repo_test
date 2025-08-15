import { SUBMITTED_STATUSES } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator, PaymentType } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";
import { SectionName, type ISectionTemplate } from "../Types";

export const OOPDetailsSection: Partial<ISectionTemplate> = {
  name: SectionName.OOP_TRANSACTION_DETAILS,
  description: "OOP Details Section",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  lockedFields: [
    "merchant.name",
    "dateTime",
    "fields.forex.originatingCurrency.name",
    "fields.forex.originatingCurrency.amountRaw",
  ],
  fields: [
    {
      property: "merchant.name",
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
      property: "dateTime",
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
              operator: ConditionOperator.NEQ,
              property: "paymentType",
              value: PaymentType.Card,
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
              operator: ConditionOperator.NEQ,
              property: "paymentType",
              value: PaymentType.Card,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
  ],
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
