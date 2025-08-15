import { Permissions, RoleCode } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import {
  advancedCardControls,
  cardBehavior,
  cardReissuanceClient,
  cardType,
  oneTimeCard,
  restrictionType,
  scheduledCardClosure,
  scheduledCardLimits,
  scheduledCardLock,
  userType,
  virtualMultiCardToggle,
} from "./constants";
import { includesFlagCondition, notIncludesFlagCondition } from "./helpers";

const customizeCardNameField = {
  name: "Customize the card name",
  isVisible: true,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  fields: [
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      values: [],
      defaultValue: false,
      property: "customizeCardName",
      decorator: "sectionToggle",
    },
    {
      isVisible: false,
      isRequired: false,
      readOnly: false,
      name: "Changing the name will require you to use the new name instead of the cardholder’s name for any purchases or invoices. This cannot be changed later.",
      isEnabled: true,
      uiType: "text-field",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "customizeCardName",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "customCardName.firstName",
      isVisible: false,
      isRequired: true,
      readOnly: false,
      isEnabled: true,
      uiType: "input-text-field",
      valueType: "string",
      name: "First name",
      values: [],
      defaultValue: null,
      validationRules: [
        {
          max: 15,
          message: "First name cannot be longer than 15 characters.",
        },
        {
          required: true,
          validator: "validateUserName",
        },
      ],
      decorator: "customCardNameField",
      options: {
        placeholder: "First name",
      },
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "customizeCardName",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "customCardName.lastName",
      isVisible: false,
      isRequired: true,
      readOnly: false,
      isEnabled: true,
      uiType: "input-text-field",
      valueType: "string",
      name: "Last name",
      values: [],
      defaultValue: null,
      validationRules: [
        {
          max: 20,
          message: "Last name cannot be longer than 20 characters.",
        },
        {
          required: true,
          validator: "validateUserName",
        },
      ],
      decorator: "customCardNameField",
      options: { placeholder: "Last name" },
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "customizeCardName",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
  ],
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.EQ,
          property: "issueCardSectionToggle",
          value: false,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: false,
        },
      ],
      if: LogicalOperator.All,
    },
  ],
  decorator: "borderedSection",
};

const temporaryLimitField = {
  name: "Set a temporary limit",
  isVisible: true,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  fields: [
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      values: [],
      defaultValue: false,
      property: "isTemporaryLimitOpen",
      decorator: "sectionToggle",
    },
    {
      name: "Temporary card limit",
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      readOnly: false,
      uiType: "input-numeric-field",
      valueType: "string",
      property: "temporaryCardLimit",
      validationRules: [
        {
          required: true,
          validator: "validateCardLimitInput",
        },
      ],

      options: {
        placeholder: "Add amount",
        suffix: "$",
      },
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isTemporaryLimitOpen",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      isVisible: true,
      isRequired: true,
      readOnly: false,
      name: "Date range",
      isEnabled: true,
      property: "temporaryCardLimitDateRange",
      uiType: "date-range-field",
      decorator: "w-72",
      options: {
        startDateOffset: 0,
        placeholder: "Add date range",
      },
      validationRules: [
        {
          required: true,
          validator: "validateDateRangeInput",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "frequency",
              value: cardBehavior.standard,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isTemporaryLimitOpen",
              value: false,
            },
          ],
          actions: [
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
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      name: "Effective",
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      readOnly: false,
      uiType: "radio-field",
      valueType: "string",
      property: "temporaryCardLimitDateRangeType",
      defaultValue: "default",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isTemporaryLimitOpen",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "frequency",
              value: cardBehavior.neverReset,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
      values: [
        {
          ID: "default",
          name: "Until the end of the current reset cycle",
        },
        {
          ID: "custom",
          childNode: {
            uiType: "section",
            isVisible: true,
            isRequired: false,
            readOnly: false,
            isEnabled: true,
            fields: [
              {
                isVisible: true,
                isRequired: true,
                readOnly: false,
                name: "",
                isEnabled: true,
                defaultValue: null,
                property: "temporaryCardLimitDateRange",
                uiType: "date-range-field",
                decorator: "w-72",
                options: {
                  startDateOffset: 0,
                  placeholder: "Add date range",
                },
                validationRules: [
                  {
                    required: true,
                    validator: "validateDateRangeInput",
                  },
                ],
                rules: [
                  {
                    conditions: [
                      {
                        operator: ConditionOperator.EQ,
                        property: "temporaryCardLimitDateRangeType",
                        value: "default",
                      },
                    ],
                    actions: [
                      {
                        operator: "set",
                        property: "isEnabled",
                        value: false,
                      },
                      {
                        operator: "set",
                        property: "isRequired",
                        value: false,
                      },
                    ],
                    if: LogicalOperator.All,
                  },
                ],
              },
            ],
          },
        },
      ],
    },
    {
      uiType: "schedule-info-field",
      property: "temporaryCardLimitInfo",
      isVisible: true,
      isRequired: false,
      isEnabled: false,
      readOnly: true,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isTemporaryLimitOpen",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
  ],
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.NOTINCLUDES,
          property: "toggles",
          value: scheduledCardLimits,
        },
        {
          operator: ConditionOperator.EQ,
          property: "cardBehavior",
          value: cardBehavior.singleTransaction,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: false,
        },
      ],
      if: LogicalOperator.Any,
    },
  ],
  decorator: "borderedSection",
};

const scheduledCardLockField = {
  name: "Set a schedule to lock card",
  isVisible: true,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  fields: [
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      values: [],
      defaultValue: false,
      property: "isCardLockOpen",
      decorator: "sectionToggle",
    },
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      isEnabled: true,
      decorator: "inlineBorderedSection",
      fields: [
        {
          property: "scheduledLockStartDate",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "date-picker-field",
          valueType: "string",
          name: "Start date",
          options: {
            startDateOffset: 0,
            placeholder: "Add date",
          },
          validationRules: [
            {
              required: true,
              message: "Please select a date",
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "isCardLockOpen",
                  value: false,
                },
              ],
              actions: [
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
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "scheduledLockEndDate",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "date-picker-field",
          valueType: "string",
          name: "End date (optional)",
          options: {
            startDateOffset: 0,
            placeholder: "Add date",
          },
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "isCardLockOpen",
                  value: false,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          validationRules: [
            {
              required: false,
              validator: "validateScheduleEndDateInput",
              startDatePropName: "scheduledLockStartDate",
            },
          ],
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isCardLockOpen",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      uiType: "schedule-info-field",
      property: "scheduledLockCardInfo",
      isVisible: true,
      isRequired: false,
      isEnabled: false,
      readOnly: true,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isCardLockOpen",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
  ],
  rules: [
    {
      conditions: [
        notIncludesFlagCondition(scheduledCardLock),
        {
          operator: ConditionOperator.EQ,
          property: "cardBehavior",
          value: cardBehavior.singleTransaction,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: false,
        },
      ],
      if: LogicalOperator.Any,
    },
  ],
  decorator: "borderedSection",
};

const autoCloseField = {
  name: "Auto-close",
  isVisible: true,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  tooltip: {
    title:
      "Set a date for which the card will automatically close. You will be sent a reminder prior to this date.",
    option: {
      "data-testid": "auto-close-help-message",
      type: "question-circle",
      theme: "filled",
    },
  },
  fields: [
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      values: [],
      defaultValue: false,
      property: "isAutoCloseOpen",
      decorator: "sectionToggle",
    },
    {
      property: "autoCloseDate",
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      readOnly: false,
      uiType: "date-picker-field",
      valueType: "string",
      name: "Effective date",
      decorator: "w-72",
      options: {
        startDateOffset: 0,
        placeholder: "Add date",
      },
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isAutoCloseOpen",
              value: false,
            },
          ],
          actions: [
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
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Please select a date",
        },
      ],
    },
    {
      uiType: "schedule-info-field",
      property: "autoCloseCardInfo",
      isVisible: true,
      isRequired: false,
      isEnabled: false,
      readOnly: true,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isAutoCloseOpen",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
  ],
  rules: [
    {
      conditions: [
        notIncludesFlagCondition(scheduledCardClosure),
        {
          operator: ConditionOperator.EQ,
          property: "cardBehavior",
          value: cardBehavior.singleTransaction,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: false,
        },
      ],
      if: LogicalOperator.Any,
    },
  ],
  decorator: "borderedSection",
};

export const cardSection = {
  name: "Issue user a card",
  isVisible: false,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  fields: [
    {
      property: "issueCardSectionToggle",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      values: [],
      defaultValue: true,
      decorator: "sectionToggle",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "disableCardSection",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
            {
              operator: "set",
              property: "tooltip",
              value: {
                title:
                  "You do not have the required level of access. Please request a higher level of permission from your admin.",
              },
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "virtualCardBanner",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      name: cardType.virtual,
      isEnabled: false,
      uiType: "banner-field",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "cardFormat",
              value: cardType.virtual,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: cardReissuanceClient,
            },
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "physicalCardBanner",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      name: cardType.physical,
      isEnabled: false,
      uiType: "banner-field",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "cardFormat",
              value: cardType.physical,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: cardReissuanceClient,
            },
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: true,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Select card type",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          property: "cardFormat",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          isEnabled: true,
          valueType: "string",
          uiType: "card-type-field",
          values: [cardType.physical, cardType.virtual, cardBehavior.singleTransaction],
          defaultValue: cardType.physical,
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      ID: "template-section",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          name: "Template input",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "template-dropdown-field",
          valueType: "object",
          property: "templateID",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: advancedCardControls,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      ID: "cadence-section",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          name: "Cadence input",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "cadence-field",
          valueType: "string",
          property: "cadence",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
            notIncludesFlagCondition(advancedCardControls),
            {
              operator: ConditionOperator.EQ,
              property: "cardBehavior",
              value: cardBehavior.singleTransaction,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      ID: "card-limit-section-v2",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          name: "Card limit input v2",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "limit-v2-field",
          valueType: "number",
          property: "cardLimit",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: advancedCardControls,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      ...customizeCardNameField,
      rules: [
        ...customizeCardNameField.rules,
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: advancedCardControls,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      decorator: "borderedSection",
      fields: [
        {
          name: "Card limit",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-numeric-field",
          valueType: "string",
          property: "cardLimit",
          validationRules: [
            {
              required: true,
              validator: "validateCardLimitInput",
            },
          ],
          options: {
            placeholder: "Add amount",
            suffix: "$",
          },
        },
        {
          isVisible: true,
          isRequired: false,
          readOnly: false,
          name: "Remember to factor in tax, incidentals and emergency funds.",
          isEnabled: true,
          uiType: "text-field",
        },
        {
          name: "Frequency",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          defaultValue: "One-Time",
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "cardBehavior",
                  value: cardBehavior.singleTransaction,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          name: "Frequency",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          defaultValue: "Monthly",
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.NEQ,
                  property: "cardBehavior",
                  value: cardBehavior.singleTransaction,
                },
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "toggles",
                  value: scheduledCardLimits,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "frequency",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Frequency",
          values: [
            {
              ID: cardBehavior.standard,
              name: "Monthly",
            },
            {
              ID: cardBehavior.neverReset,
              name: "Never resets",
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "toggles",
                  value: scheduledCardLimits,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "cardBehavior",
                  value: cardBehavior.singleTransaction,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: false,
                },
              ],
              if: LogicalOperator.Any,
            },
          ],
          defaultValue: cardBehavior.standard,
          decorator: "selectField",
        },
        temporaryLimitField,
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: advancedCardControls,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Template controls",
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      options: {
        expandable: true,
      },
      decorator: "margin-top: 1rem",
      fields: [
        {
          name: "Template controls element",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          uiType: "template-controls-component",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: advancedCardControls,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "templateID",
              value: null,
            },
            {
              operator: ConditionOperator.EQ,
              property: "templateID",
              value: undefined,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      name: "Advanced options",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      options: {
        expandable: true,
      },
      decorator: "margin-top: 1rem",
      fields: [autoCloseField, scheduledCardLockField, temporaryLimitField, customizeCardNameField],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
            notIncludesFlagCondition(advancedCardControls),
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      name: "Advanced controls",
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [autoCloseField, scheduledCardLockField],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "cardBehavior",
              value: cardBehavior.singleTransaction,
            },
            includesFlagCondition(advancedCardControls),
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
        {
          conditions: [
            notIncludesFlagCondition(scheduledCardClosure),
            notIncludesFlagCondition(scheduledCardLock),
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },

    {
      property: "issueCardLaterMessage",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      isEnabled: false,
      uiType: "input-text-field",
      valueType: "string",
      defaultValue: "User will not receive a card upon creation.",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "issueCardSectionToggle",
              value: false,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      decorator: "issueCardLaterMessage",
    },
  ],
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.EQ,
          property: "disableCardSection",
          value: true,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "decorator",
          value: "disabledColor",
        },
      ],
      if: LogicalOperator.All,
    },
    {
      conditions: [
        {
          operator: ConditionOperator.INCLUDES,
          property: "toggles",
          value: virtualMultiCardToggle,
        },
        {
          operator: ConditionOperator.INCLUDES,
          property: "toggles",
          value: oneTimeCard,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: true,
        },
      ],
      if: LogicalOperator.All,
    },
    {
      conditions: [
        {
          operator: ConditionOperator.EQ,
          property: "userType",
          value: userType.guest,
        },
        {
          operator: ConditionOperator.EQ,
          property: "restriction",
          value: restrictionType.noAccess,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "isVisible",
          value: false,
        },
      ],
      if: LogicalOperator.All,
    },
    {
      conditions: [
        {
          operator: ConditionOperator.NOTINCLUDES,
          property: "creatorRoles",
          value: RoleCode.FM,
        },
        {
          operator: ConditionOperator.NOTINCLUDES,
          property: "creatorPermissions",
          value: Permissions.cards.action.issue,
        },
        {
          operator: ConditionOperator.EQ,
          property: "disableCardSection",
          value: false,
        },
      ],
      actions: [
        {
          operator: "set",
          property: "name",
          value: "Request a card for user",
        },
      ],
      if: LogicalOperator.All,
    },
  ],
  decorator: "toggleableSection",
};
