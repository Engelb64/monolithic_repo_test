import { DistanceModeType, SUBMITTED_STATUSES } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";
import { SectionName, type ISectionTemplate } from "../Types";

export const mileageDetailsSection: Partial<ISectionTemplate> = {
  name: SectionName.MILEAGE_DETAILS,
  description: "Section represents fields that are required for OOP mileage expenses",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: false,
  lockedFields: [
    "dateTime",
    "fields.mileage.route",
    "fields.mileage.isRoundTrip",
    "fields.mileage.distance",
    "fields.mileage.distanceUnits",
    "fields.mileage.distanceMode",
    "fields.mileage.reimbursementRate",
  ],
  fields: [
    {
      property: "dateTime",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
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
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      property: "fields.mileage.route",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "fields.mileage.distanceMode",
              operator: ConditionOperator.EQ,
              value: DistanceModeType.Calculated,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
          ],
        },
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
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      property: "fields.mileage.isRoundTrip",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "fields.mileage.distanceMode",
              operator: ConditionOperator.EQ,
              value: DistanceModeType.Calculated,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
        },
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
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      property: "fields.mileage.distance",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "fields.mileage.distanceMode",
              operator: ConditionOperator.NEQ,
              value: DistanceModeType.Calculated,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
          ],
        },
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
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      property: "fields.mileage.distanceUnits",
      isRequired: true,
      isVisible: false,
      isEnabled: false,
    },
    {
      property: "fields.mileage.distanceMode",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "status",
              operator: ConditionOperator.OF,
              value: SUBMITTED_STATUSES,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
        },
        {
          if: LogicalOperator.Any,
          conditions: [
            {
              property: "toggles",
              operator: ConditionOperator.INCLUDES,
              value: "web.ui.mileage.gmaps",
            },
            {
              property: "toggles",
              operator: ConditionOperator.INCLUDES,
              value: "ios.mileage.gmaps",
            },
            {
              property: "toggles",
              operator: ConditionOperator.INCLUDES,
              value: "android.mileage.gmaps",
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
          ],
        },
      ],
    },
    {
      property: "fields.mileage.reimbursementRate",
      isRequired: true,
      isVisible: false,
      isEnabled: false,
    },
  ],
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
