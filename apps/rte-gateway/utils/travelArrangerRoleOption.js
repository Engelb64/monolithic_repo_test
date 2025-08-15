import { RoleCode } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { guestTravelerToggle } from "./constants";

const travelArrangerOfInfoField = {
  uiType: "section",
  isVisible: false,
  isEnabled: false,
  isRequired: false,
  decorator: "travelArrangerSectionStyle",
  fields: [
    {
      options: {
        addonBefore: "Can book travel for",
      },
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      uiType: "input-dropdown-field",
      valueType: "array",
      property: "travelArrangerOfInfo.userType",
      decorator: "travelArrangerUserType",
      values: [
        {
          ID: "allUsers",
          name: "Both guest travelers and employees",
        },
        {
          ID: "employees",
          name: "Employees",
        },
        {
          ID: "guestTravelers",
          name: "Guest travelers",
        },
        {
          ID: "selectedUsers",
          name: "Selected users",
        },
      ],
      defaultValue: "allUsers",
      validationRules: [
        {
          required: true,
          message: "User Type is required",
        },
      ],
    },
    {
      options: {
        addonBefore: "in",
      },
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      uiType: "input-dropdown-field",
      valueType: "array",
      property: "travelArrangerOfInfo.scope",
      decorator: "travelArrangerScope",
      values: [
        {
          ID: "company",
          name: "The entire company",
        },
        {
          ID: "costCenters",
          name: "The selected cost centers",
        },
      ],
      defaultValue: "company",
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "travelArrangerOfInfo.userType",
              value: "selectedUsers",
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Scope is required",
        },
      ],
    },
    {
      name: "Users",
      isVisible: false,
      isRequired: false,
      isEnabled: false,
      uiType: "input-dropdown-field",
      valueType: "array",
      property: "travelArrangerOfInfo.users",
      decorator: "travelArrangerSecondaryInputStyle",
      options: {
        mode: "multiple",
        allowClear: true,
        optionValue: "fullName",
      },
      rules: [
        {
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
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "travelArrangerOfInfo.userType",
              value: "selectedUsers",
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Users is required",
        },
      ],
    },
    {
      name: "Cost Centers",
      isVisible: false,
      isRequired: false,
      isEnabled: false,
      uiType: "input-dropdown-field",
      valueType: "array",
      property: "travelArrangerOfInfo.costCenters",
      decorator: "travelArrangerSecondaryInputStyle",
      options: {
        mode: "multiple",
        allowClear: true,
        optionValue: "name",
      },
      rules: [
        {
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
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "travelArrangerOfInfo.scope",
              value: "costCenters",
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
            {
              operator: "set",
              property: "isRequired",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "travelArrangerOfInfo.userType",
              value: "selectedUsers",
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Cost Centers is required",
        },
      ],
    },
  ],
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.INCLUDES,
          property: "toggles",
          value: guestTravelerToggle,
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
        {
          operator: "set",
          property: "isEnabled",
          value: true,
        },
      ],
      if: LogicalOperator.All,
    },
  ],
};

const travelArrangerOfField = {
  property: "travelArrangerOf",
  uiType: "input-dropdown-field",
  isVisible: false,
  isEnabled: false,
  isRequired: false,
  valueType: "array",
  name: "This user is a travel arranger for the following users",
  options: {
    mode: "multiple",
    allowClear: true,
    optionValue: "fullName",
  },
  validationRules: [
    {
      required: true,
      message: "Select at least one user as a travel arranger.",
    },
  ],
  decorator: "travelArrangerMultiselectField",
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.NOTINCLUDES,
          property: "toggles",
          value: guestTravelerToggle,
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
        {
          operator: "set",
          property: "isEnabled",
          value: true,
        },
      ],
      if: LogicalOperator.All,
    },
  ],
};

export const travelArrangerRoleOption = {
  ID: RoleCode.travelArranger,
  name: "Travel arranger",
  childNode: {
    uiType: "section",
    isVisible: true,
    isEnabled: true,
    isRequired: true,
    fields: [travelArrangerOfInfoField, travelArrangerOfField],
  },
  options: {
    "data-testid": "isTravelArrangerInfo-cb",
  },
};
