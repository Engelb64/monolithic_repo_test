import { CanBeUsedOnType, FieldUIType, Status } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

export const mockOrgFieldMock = {
  isDeleted: false,
  ID: "123",
  createdDateTime: "122",
  creatorID: "testid",
  description: "test field",
  property: "fields.travel.travelerID",
  isCenterManaged: true,
  name: "Traveler",
  uiType: FieldUIType.list,
  isUserDefined: false,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  defaultValue: null,
  checkParent: true,
  status: Status.Active,
  rules: [
    {
      ID: "8c78e398-961e-49d5-9424-1389b9078ae2",
      conditions: [
        {
          property: "fields.travel.booking.type",
          operator: ConditionOperator.EQ,
          value: "hotel",
        },
      ],
      if: LogicalOperator.All,
      actions: [
        {
          operator: "set",
          property: "isEnabled",
          value: true,
        },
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
};

export const mockStandardField = {
  property: "fields.travel.travelerID",
  isCenterManaged: true,
  name: "Traveler",
  uiType: FieldUIType.list,
  isUserDefined: false,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  checkParent: true,
  status: Status.Active,
  rules: [
    {
      ID: "",
      conditions: [
        {
          property: "fields.travel.booking.type",
          operator: ConditionOperator.EQ,
          value: "hotel",
        },
      ],
      if: LogicalOperator.All,
      actions: [
        {
          operator: "set",
          property: "isEnabled",
          value: true,
        },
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
};

export const updatedRules = [
  {
    ID: "",
    conditions: [
      {
        property: "fields.travel.booking.type",
        operator: ConditionOperator.EQ,
        value: "airfare",
      },
    ],
    if: LogicalOperator.All,
    actions: [
      {
        operator: "set",
        property: "isEnabled",
        value: true,
      },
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
    ID: "",
    conditions: [
      {
        property: "fields.travel.booking.type",
        operator: ConditionOperator.EQ,
        value: "vehicleRental",
      },
    ],
    if: LogicalOperator.All,
    actions: [
      {
        operator: "set",
        property: "isEnabled",
        value: true,
      },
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
    ID: "",
    conditions: [
      {
        property: "fields.travel.booking.type",
        operator: ConditionOperator.EQ,
        value: "hotel",
      },
    ],
    if: LogicalOperator.All,
    actions: [
      {
        operator: "set",
        property: "isEnabled",
        value: true,
      },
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
];
