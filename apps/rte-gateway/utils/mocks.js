import dayjs from "dayjs";
import _ from "lodash";

import { Permissions, RoleCode } from "@core/common";
import { ConditionOperator, Conditions, LogicalOperator } from "@core/rule-builder";

import { cardSection } from "./cardSection";
import {
  cardReissuanceClient,
  cardType,
  entitlements,
  guestTravelerToggle,
  oneTimeCard,
  restrictionType,
  userType,
  virtualMultiCardToggle,
} from "./constants";
import { travelArrangerRoleOption } from "./travelArrangerRoleOption";

const usersOfficeToggle = "web.ui.users.office";
const reimbursementsUserPolicyToggle = "web.ui.reimbursements.userpolicy";
const excludedFieldsForClear = new Set(["defaultApprover", "userType", "restriction"]);

const oldLoginRestriction = {
  noAccess: "Do not grant this user any login access",
  centerAndSpotnana: "Grant login access to Center and Spotnana",
  center: "Grant login access to Center only",
};

const loginRestriction = {
  noAccess: "Does not have login access",
  centerAndSpotnana: "Has access to Center and Spotnana",
  center: "Has access to Center only",
};

const hideWhenEffectiveApproverFeatureFlagEnabledRule = {
  conditions: [
    {
      operator: ConditionOperator.INCLUDES,
      property: "toggles",
      value: "release-effective-approver",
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
};

const approverSection = {
  isVisible: false,
  isRequired: false,
  readOnly: false,
  uiType: "section",
  name: "Approver",
  options: {},
  fields: [
    {
      property: "defaultApprover",
      isVisible: true,
      isRequired: true,
      isEnabled: true,
      readOnly: false,
      uiType: "input-dropdown-field",
      valueType: "string",
      name: "Default approver",
      values: [],
      rules: [],
      options: {
        optionValue: "fullName",
        addUnassigned: true,
        placeholder: "Default approver",
      },
      defaultValue: "Unassigned",
      decorator: "selectField",
    },
    {
      decorator:
        '& ul.section-details::before { font-size: 0.875rem; content:\
 "Use the fields below to customize approval changes. Effective dates in the future will take effect at 12:00 AM CST."; }',
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      name: "Advanced options",
      options: {
        expandable: true,
        icon: "configuration",
      },
      fields: [
        {
          property: "defaultApproverSchedule[0].defaultApprover",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Approver",
          values: [],
          rules: [],
          options: {
            optionValue: "fullName",
            addUnassigned: true,
            placeholder: "Approver",
          },
          decorator: "selectField",
        },
        {
          property: "defaultApproverSchedule[0].effectiveDate",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "date-field",
          valueType: "string",
          name: "Effective date",
          options: {
            startDateOffset: -30,
            endDateOffset: 365,
            placeholder: "Date",
          },
          rules: [],
        },
        {
          property: "defaultApproverSchedule[0].fromEffectiveDate",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-checkbox-field",
          valueType: "boolean",
          name: "Only apply to expenses starting from effective date",
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EXISTS,
                  property: "defaultApproverSchedule[0].effectiveDate",
                },
                {
                  operator: ConditionOperator.EXISTS,
                  property: "defaultApproverSchedule[0].defaultApprover",
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
      ],
      rules: [],
    },
  ],
  rules: [
    {
      conditions: [
        {
          operator: ConditionOperator.INCLUDES,
          property: "toggles",
          value: "release-hr-connect",
        },
        {
          operator: ConditionOperator.INCLUDES,
          property: "toggles",
          value: "release-effective-approver",
        },
      ],
      actions: [
        {
          operator: "set",
          property: "options.unlockable",
          value: true,
        },
        {
          operator: "set",
          property: "options.iconStyle",
          value: "margin: 4rem -18rem -4rem 18rem; position: absolute;",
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
          value: "release-effective-approver",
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
};

// TODO: it's a temporary solution. it will be removed.
const createUserFormMock = () => ({
  fields: [
    {
      ID: "userType-section",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          property: "userType",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "User type",
          values: [
            {
              ID: userType.user,
              name: "Employee",
            },
            {
              ID: userType.guest,
              name: "Guest traveler",
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "creatorRoles",
                  value: RoleCode.travelArranger,
                },
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "creatorRoles",
                  value: RoleCode.TM,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: userType.user,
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
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
                {
                  operator: "set",
                  property: "defaultValue",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          validationRules: [
            {
              required: true,
              message: "Select user type.",
            },
          ],
          defaultValue: userType.user,
          decorator: "selectField",
          options: {
            placeholder: "User type",
          },
        },
        {
          property: "restriction",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Login access",
          values: [
            {
              ID: restrictionType.centerAndSpotnana,
              name: loginRestriction.centerAndSpotnana,
            },
            {
              ID: restrictionType.center,
              name: loginRestriction.center,
            },
            {
              ID: restrictionType.noAccess,
              name: loginRestriction.noAccess,
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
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
              if: LogicalOperator.All,
            },
          ],
          validationRules: [
            {
              required: true,
              message: "Select user restriction.",
            },
          ],
          defaultValue: restrictionType.centerAndSpotnana,
          decorator: "selectField",
          options: {
            placeholder: "Login restriction",
          },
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
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      name: "Personal",
      isVisible: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          property: "firstName",
          isVisible: true,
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
          decorator: "textField",
          options: {
            placeholder: "First name",
          },
        },
        {
          property: "lastName",
          isVisible: true,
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
          decorator: "textField",
          options: { placeholder: "Last name" },
        },
        {
          property: "emailAddress",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Email",
          values: [],
          defaultValue: null,
          validationRules: [
            {
              required: true,
              validator: "validateEmailAddressInput",
            },
          ],
          options: {
            type: "email",
            placeholder: "Email",
          },
          decorator: "textField",
        },
        {
          property: "sendNotification",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          isEnabled: true,
          uiType: "input-switch",
          valueType: "boolean",
          name: "Send emails to this user",
          values: [],
          defaultValue: true,
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "restriction",
                  value: restrictionType.noAccess,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "phone",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          isEnabled: true,
          uiType: "input-phone-field",
          valueType: "string",
          name: "Phone",
          values: [],
          options: {
            mask: "(000) 000-0000",
            placeholder: "(123) 456-7890",
          },
          decorator: "textField",
        },
        {
          property: "billing.address",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Address",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter an address for new user.",
            },
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
          options: {
            placeholder: "Address line 1",
          },
          decorator: "textField",
        },
        {
          property: "billing.address2",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          decorator: "textField",
          valueType: "string",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          validationRules: [
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
          options: {
            placeholder: "Address line 2",
          },
        },
        {
          property: "billing.city",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "City",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a city",
            },
          ],
          decorator: "textField",
          options: {
            placeholder: "City",
          },
        },
        {
          property: "billing.state",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "State",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a state",
            },
            {
              min: 2,
              message: "Must use state abbreviation (2 characters)",
            },
            {
              max: 2,
              message: "Must use state abbreviation (2 characters)",
            },
          ],
          options: {
            placeholder: "State",
          },
          decorator: "billingAddressStateStyle",
        },
        {
          property: "billing.postalCode",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Zip code",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a zip code",
            },
          ],
          options: {
            placeholder: "Zip code",
          },
          decorator: "billingAddressPostalCodeStyle",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      name: "Account",
      fields: [
        {
          property: "employeeID",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Employee ID",
          values: [],
          defaultValue: null,
          rules: [],
          options: {
            placeholder: "Employee ID",
          },
          decorator: "textField",
        },
        {
          property: "costCenters",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost centers",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for user.",
            },
          ],
          options: {
            mode: "multiple",
            selectAllMode: true,
            allowClear: true,
            placeholder: "Cost center",
          },
          decorator: "multiselectField",
        },
        {
          property: "defaultCostCenter",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default cost center",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Default cost center must be one of user's cost centers.",
            },
          ],
          decorator: "selectField",
          options: { placeholder: "Default cost center" },
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default approver",
          values: [],
          rules: [hideWhenEffectiveApproverFeatureFlagEnabledRule],
          options: {
            optionValue: "fullName",
            addUnassigned: true,
            placeholder: "Default approver",
          },
          defaultValue: "Unassigned",
          decorator: "selectField",
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            optionValue: "name",
            addUnassigned: false,
            placeholder: "Office",
          },
          defaultValue: null,
          decorator: "selectField",
        },
        {
          property: "reimbursementPolicy",
          isVisible: true,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Reimbursement policy",
          values: [
            {
              ID: "Direct",
              name: "Direct",
            },
            {
              ID: "Indirect",
              name: "Indirect",
            },
          ],
          defaultValue: "Direct",
          rules: [],
          decorator: "selectField",
          options: { placeholder: "Reimbursement policy" },
        },
        {
          property: "travelPolicies[0]",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Travel policy",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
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
              ],
              if: LogicalOperator.All,
            },
          ],
          decorator: "selectField",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
    approverSection,
    {
      name: "Permissions",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "section",
          fields: [
            {
              isVisible: true,
              isRequired: true,
              isEnabled: true,
              readOnly: false,
              uiType: "permission-field",
              valueType: "array",
              property: "roles",
              values: [
                {
                  ID: RoleCode.FM,
                  name: "Finance manager",
                  options: { "data-testid": "isFM-cb" },
                },
                {
                  ID: RoleCode.TM,
                  name: "Travel manager",
                  options: { "data-testid": "isTM-cb" },
                },
                travelArrangerRoleOption,
                {
                  ID: RoleCode.traveler,
                  name: "Traveler",
                  options: { "data-testid": "isTraveler-cb" },
                },
              ],
              rules: [
                {
                  actions: [
                    {
                      operator: "set",
                      property: "readOnly",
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
                    {
                      operator: "set",
                      property: "defaultValue",
                      value: [RoleCode.SP, RoleCode.guestTraveler],
                    },
                  ],
                  conditions: [
                    {
                      operator: ConditionOperator.EQ,
                      property: "userType",
                      value: userType.guest,
                    },
                  ],
                  if: LogicalOperator.All,
                },
                {
                  actions: [
                    {
                      operator: "set",
                      property: "defaultValue",
                      value: [RoleCode.SP],
                    },
                  ],
                  conditions: [
                    {
                      operator: ConditionOperator.EQ,
                      property: "userType",
                      value: userType.user,
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
              defaultValue: [RoleCode.SP],
              options: {
                shouldResetChildNode: false,
              },
            },
          ],
        },
        {
          name: "Insights",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "section",
          fields: [
            {
              name: "Give user access to insights for specific cost centers",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-dropdown-field",
              valueType: "array",
              property: "insightsViewerOfCostCenters",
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
                      operator: ConditionOperator.INCLUDES,
                      property: "roles",
                      value: RoleCode.FM,
                    },
                  ],
                  if: LogicalOperator.Any,
                },
              ],
              options: {
                allowClear: true,
                mode: "multiple",
                placeholder: "Add cost centers",
              },
              validationRules: [
                {
                  required: true,
                  message: "Select at least one cost center for Insights access.",
                },
              ],
              decorator: "multiselectField",
            },
            {
              name: "Give user access to insights for all cost centers",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-checkbox-field",
              valueType: "boolean",
              property: "insightsForAllCostCenters",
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
                      operator: ConditionOperator.INCLUDES,
                      property: "roles",
                      value: RoleCode.FM,
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
            },
          ],
        },
        {
          name: "Delegate",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          uiType: "section",
          fields: [
            {
              name: "Can delegate expenses for the following users",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-dropdown-field",
              valueType: "array",
              property: "delegateOf",
              rules: [],
              validationRules: [
                {
                  required: true,
                  message: "Select at least one user as a delegate.",
                },
              ],
              options: {
                allowClear: true,
                mode: "multiple",
                optionValue: "fullName",
                placeholder: "Add user",
              },
              decorator: "multiselectField",
            },
          ],
          tooltip: {
            title:
              "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
            option: {
              "data-testid": "delegate-help-message",
              type: "question-circle",
            },
          },
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.NEQ,
              property: "userType",
              value: userType.guest,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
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
      ID: "entitlements-section-group",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "entitlements-section-group",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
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
    cardSection,
    {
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
              values: [cardType.physical, cardType.virtual],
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
          name: "Details",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "section",
          fields: [
            {
              name: "Monthly card limit",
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
              decorator: "cardLimitField",
              options: {
                placeholder: "Add amount",
                suffix: "$",
              },
            },
            {
              property: "cardRequestPurpose",
              isVisible: false,
              isRequired: false,
              readOnly: false,
              isEnabled: true,
              uiType: "input-text-field",
              valueType: "string",
              name: "Purpose",
              values: [],
              defaultValue: null,
              options: {
                placeholder: "Add a note for the request",
              },
              rules: [
                {
                  conditions: [
                    {
                      operator: ConditionOperator.NOTINCLUDES,
                      property: "creatorRoles",
                      value: RoleCode.FM,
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
              name: "Customize the card name",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-checkbox-field",
              valueType: "boolean",
              property: "customizeCardName",
            },
            {
              name: "Naming this card will require you to use the new name instead of the cardholder's name for any purchases or invoices.",
              isVisible: false,
              isRequired: false,
              readOnly: false,
              uiType: "section",
              fields: [
                {
                  property: "customCardName.firstName",
                  isVisible: true,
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
                },
                {
                  property: "customCardName.lastName",
                  isVisible: true,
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
                },
              ],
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
              decorator: "cardNameSection",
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
              operator: ConditionOperator.NOTINCLUDES,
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
    },
    {
      property: "userType",
      isVisible: false,
      isRequired: false,
      isEnabled: true,
      readOnly: false,
      uiType: "input-dropdown-field",
      valueType: "string",
      name: "User Type",
      values: [
        {
          ID: userType.user,
          name: "Employee",
        },
        {
          ID: userType.guest,
          name: "Guest traveler",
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
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "creatorRoles",
              value: RoleCode.travelArranger,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "creatorRoles",
              value: RoleCode.TM,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "defaultValue",
              value: userType.user,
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
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
            {
              operator: "set",
              property: "defaultValue",
              value: userType.guest,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Select user type.",
        },
      ],
      defaultValue: userType.user,
      decorator: "selectField",
      options: {
        placeholder: "User type",
      },
    },
    {
      property: "restriction",
      isVisible: false,
      isRequired: false,
      isEnabled: true,
      readOnly: false,
      uiType: "input-dropdown-field",
      valueType: "string",
      name: "Login Restrictions",
      values: [
        {
          ID: restrictionType.centerAndSpotnana,
          name: oldLoginRestriction.centerAndSpotnana,
        },
        {
          ID: restrictionType.center,
          name: oldLoginRestriction.center,
        },
        {
          ID: restrictionType.noAccess,
          name: oldLoginRestriction.noAccess,
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.guest,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Select user restriction.",
        },
      ],
      defaultValue: restrictionType.centerAndSpotnana,
      decorator: "selectField",
      options: {
        placeholder: "Login restriction",
      },
    },
    {
      property: "firstName",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-text-field",
      valueType: "string",
      name: "First name",
      values: [],
      defaultValue: null,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
      ],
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
      decorator: "textField",
      options: {
        placeholder: "First name",
      },
    },
    {
      property: "lastName",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-text-field",
      valueType: "string",
      name: "Last name",
      values: [],
      defaultValue: null,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
      ],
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
      decorator: "textField",
      options: { placeholder: "Last name" },
    },
    {
      property: "emailAddress",
      isVisible: false,
      isRequired: false,
      isEnabled: true,
      readOnly: false,
      uiType: "input-text-field",
      valueType: "string",
      name: "Email",
      values: [],
      defaultValue: null,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          validator: "validateEmailAddressInput",
        },
      ],
      options: {
        type: "email",
        placeholder: "Email",
      },
      decorator: "textField",
    },
    {
      property: "sendNotification",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-switch",
      valueType: "boolean",
      name: "Send email to this user",
      values: [],
      defaultValue: true,
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
              property: "restriction",
              value: restrictionType.noAccess,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "phone",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      isEnabled: true,
      uiType: "input-phone-field",
      valueType: "string",
      name: "Phone",
      values: [],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
      ],
      options: {
        mask: "(000) 000-0000",
      },
      decorator: "textField",
    },
    {
      name: "Personal",
      isVisible: true,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          property: "firstName",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "First name",
          values: [],
          defaultValue: null,
          rules: [],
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
          options: {
            placeholder: "First name",
          },
        },
        {
          property: "lastName",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Last name",
          values: [],
          defaultValue: null,
          rules: [],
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
          options: {
            placeholder: "Last name",
          },
        },
        {
          property: "emailAddress",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Email",
          values: [],
          defaultValue: null,
          rules: [],
          validationRules: [
            {
              required: true,
              validator: "validateEmailAddressInput",
            },
          ],
          options: {
            type: "email",
            placeholder: "Email",
          },
        },
        {
          property: "phone",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          isEnabled: true,
          uiType: "input-phone-field",
          valueType: "string",
          name: "Phone",
          values: [],
          options: {
            mask: "(000) 000-0000",
            placeholder: "(123) 456-7890",
          },
          decorator: "textField",
        },
        {
          property: "employeeID",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Employee ID",
          values: [],
          defaultValue: null,
          rules: [],
          options: {
            placeholder: "Employee ID",
          },
        },
        {
          property: "costCenters",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost centers",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for user.",
            },
          ],
          options: {
            mode: "multiple",
            selectAllMode: true,
            allowClear: true,
            placeholder: "Cost center",
          },
        },
        {
          property: "defaultCostCenter",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default cost center",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Default cost center must be one of user's cost centers.",
            },
          ],
          options: {
            placeholder: "Default cost center",
          },
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default approver",
          values: [],
          rules: [],
          options: {
            optionValue: "fullName",
            placeholder: "Default approver",
          },
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            optionValue: "name",
            addUnassigned: false,
            placeholder: "Office",
          },
          defaultValue: null,
          decorator: "selectField",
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
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      decorator: "textField",
    },
    {
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      name: "Account",
      fields: [
        {
          property: "costCenters",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost Centers",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for user.",
            },
          ],
          options: {
            mode: "multiple",
            selectAllMode: true,
            allowClear: true,
            placeholder: "Cost Centers",
          },
          decorator: "multiselectField",
        },
        {
          property: "defaultCostCenter",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default Cost Center",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Default cost center must be one of user's cost centers.",
            },
          ],
          decorator: "selectField",
          options: { placeholder: "Default Cost Center" },
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default Approver",
          values: [],
          rules: [],
          options: {
            optionValue: "fullName",
            addUnassigned: true,
          },
          defaultValue: "Unassigned",
          decorator: "selectField",
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            optionValue: "name",
            addUnassigned: false,
            placeholder: "Office",
          },
          defaultValue: null,
          decorator: "selectField",
        },
        {
          property: "travelPolicies[0]",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Travel Policy",
          values: [], // Populated by web's local resolver to improve performance
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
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
              ],
              if: LogicalOperator.All,
            },
          ],
          decorator: "selectField",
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
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      name: "Permissions",
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "permission-field",
          valueType: "array",
          property: "roles",
          values: [
            {
              ID: RoleCode.FM,
              name: "Finance manager",
              options: { "data-testid": "isFM-cb" },
            },
            {
              ID: RoleCode.insightsViewer,
              name: "Access to Insights",
              childNode: {
                name: "Give user access to insights for specific cost centers",
                uiType: "input-dropdown-field",
                valueType: "array",
                property: "insightsViewerOfCostCenters",
                isRequired: true,
                isEnabled: true,
                options: {
                  mode: "multiple",
                  allowClear: true,
                },
                validationRules: [
                  {
                    required: true,
                    message: "Select at least one cost center for Insights access.",
                  },
                ],
              },
              options: { "data-testid": "hasInsightsAccess-cb" },
            },
            {
              ID: RoleCode.expenseDelegate,
              name: "User is a delegate",
              tooltip: {
                title:
                  "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
                option: {
                  "data-testid": "delegate-help-message",
                  type: "question-circle",
                },
              },
              childNode: {
                name: "This user is a delegate for the following users",
                uiType: "input-dropdown-field",
                valueType: "array",
                property: "delegateOf",
                validationRules: [
                  {
                    required: true,
                    message: "Select at least one user as a delegate.",
                  },
                ],
                isRequired: true,
                isEnabled: true,
                options: {
                  allowClear: true,
                  mode: "multiple",
                  optionValue: "fullName",
                },
              },
              options: {
                "data-testid": "isDelegate-cb",
              },
            },
            {
              ID: RoleCode.TM,
              name: "Travel manager",
              options: { "data-testid": "isTM-cb" },
            },
            travelArrangerRoleOption,
            {
              ID: RoleCode.traveler,
              name: "Traveler",
              options: { "data-testid": "isTraveler-cb" },
            },
          ],
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "readOnly",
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
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.guestTraveler, RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.user,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          defaultValue: [RoleCode.SP],
          options: {
            shouldResetChildNode: true,
          },
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "readOnly",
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
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      // Roles for CREATE USER MOCK
      name: "Roles",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "permission-field",
          valueType: "array",
          property: "roles",
          values: [
            {
              ID: RoleCode.FM,
              name: "Finance manager",
              options: { "data-testid": "isFM-cb" },
            },
            {
              ID: RoleCode.TM,
              name: "Travel manager",
              options: { "data-testid": "isTM-cb" },
            },
            travelArrangerRoleOption,
            {
              ID: RoleCode.traveler,
              name: "Traveler",
              options: { "data-testid": "isTraveler-cb" },
            },
          ],
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "readOnly",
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
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP, RoleCode.guestTraveler],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.user,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          defaultValue: [RoleCode.SP],
          options: {
            shouldResetChildNode: false,
          },
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      // decorator: 'textField',
    },
    {
      name: "Insights",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          name: "Give user access to insights for specific cost centers",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          property: "insightsViewerOfCostCenters",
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
                  property: "isRequired",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.FM,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            allowClear: true,
            mode: "multiple",
            placeholder: "Insights",
          },
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for Insights access.",
            },
          ],
          decorator: "multiselectField",
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Delegate",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          name: "Can delegate expenses for the following users",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          property: "delegateOf",
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Select at least one user as a delegate.",
            },
          ],
          options: {
            allowClear: true,
            mode: "multiple",
            optionValue: "fullName",
            placeholder: "Delegate",
          },
          decorator: "multiselectField",
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      tooltip: {
        title:
          "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
        option: {
          "data-testid": "delegate-help-message",
          type: "question-circle",
        },
      },
    },
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      name: "CenterCard",
      fields: [
        {
          property: "issueCard",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "issue-card-field",
          valueType: "object",
          name: "Issue card",
          values: [],
          rules: [
            {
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
              if: LogicalOperator.All,
            },
          ],
          defaultValue: true,
        },
        {
          property: "billing.address",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Address",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter an address for new user’s CenterCard.",
            },
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
        },
        {
          property: "billing.address2",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          values: [],
          rules: [],
          validationRules: [
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
        },
        {
          property: "billing.city",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "City",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a city",
            },
          ],
        },
        {
          property: "billing.state",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "State",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a state",
            },
            {
              min: 2,
              message: "Must use state abbreviation (2 characters)",
            },
            {
              max: 2,
              message: "Must use state abbreviation (2 characters)",
            },
          ],
          decorator: "billingAddressStateStyle",
        },
        {
          property: "billing.postalCode",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Zip Code",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a zip code",
            },
          ],
          decorator: "billingAddressPostalCodeStyle",
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      decorator: "textField",
    },
  ],
});

const editUserFormMock = () => ({
  fields: [
    {
      property: "userType",
      isVisible: false,
      isRequired: false,
      isEnabled: true,
      readOnly: false,
      uiType: "input-dropdown-field",
      valueType: "string",
      name: "User Type",
      values: [
        {
          ID: userType.user,
          name: "Employee",
        },
        {
          ID: userType.guest,
          name: "Guest traveler",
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
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.travelArranger,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.TM,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          if: LogicalOperator.Any,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.FM,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "initialUserType",
              value: userType.user,
            },
          ],
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Select user type.",
        },
      ],
      defaultValue: null,
      decorator: "selectField",
      options: {
        placeholder: "User type",
      },
    },
    {
      property: "restriction",
      isVisible: false,
      isRequired: false,
      isEnabled: false,
      readOnly: false,
      uiType: "input-dropdown-field",
      valueType: "string",
      name: "Login Restrictions",
      values: [
        {
          ID: restrictionType.centerAndSpotnana,
          name: oldLoginRestriction.centerAndSpotnana,
        },
        {
          ID: restrictionType.center,
          name: oldLoginRestriction.center,
        },
        {
          ID: restrictionType.noAccess,
          name: oldLoginRestriction.noAccess,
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
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.guest,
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
              property: "isEnabled",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      validationRules: [
        {
          required: true,
          message: "Select user restriction.",
        },
      ],
      defaultValue: null,
      decorator: "selectField",
      options: {
        placeholder: "Login restriction",
      },
    },
    {
      ID: "userType-section",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      fields: [
        {
          property: "userType",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "User type",
          values: [
            {
              ID: userType.user,
              name: "Employee",
            },
            {
              ID: userType.guest,
              name: "Guest traveler",
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "editorRoles",
                  value: RoleCode.travelArranger,
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "editorRoles",
                  value: RoleCode.TM,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              if: LogicalOperator.Any,
            },
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "editorRoles",
                  value: RoleCode.FM,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "initialUserType",
                  value: userType.user,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          validationRules: [
            {
              required: true,
              message: "Select user type.",
            },
          ],
          defaultValue: userType.user,
          decorator: "selectField",
          options: {
            placeholder: "User type",
          },
        },
        {
          property: "restriction",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Login access",
          values: [
            {
              ID: restrictionType.centerAndSpotnana,
              name: loginRestriction.centerAndSpotnana,
            },
            {
              ID: restrictionType.center,
              name: loginRestriction.center,
            },
            {
              ID: restrictionType.noAccess,
              name: loginRestriction.noAccess,
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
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
                  property: "isEnabled",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          validationRules: [
            {
              required: true,
              message: "Select user restriction.",
            },
          ],
          defaultValue: restrictionType.centerAndSpotnana,
          decorator: "selectField",
          options: {
            placeholder: "Login restriction",
          },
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
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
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
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      name: "Personal",
      fields: [
        {
          property: "firstName",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "First name",
          values: [],
          defaultValue: null,
          decorator: "personalInfoTextField",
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
          rules: [],
          options: { placeholder: "First name" },
        },
        {
          property: "lastName",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Last name",
          values: [],
          defaultValue: null,
          rules: [],
          decorator: "personalInfoTextField",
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
          options: { placeholder: "Last name" },
        },
        {
          property: "emailAddress",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-email-field",
          valueType: "string",
          name: "Email",
          values: [],
          defaultValue: null,
          rules: [],
          decorator: "personalInfoTextField",
          validationRules: [
            {
              required: true,
              message: "Enter a valid email address",
            },
            {
              required: true,
              validator: "validateEmailAddressInputOnEdit",
            },
          ],
          options: {
            type: "email",
            placeholder: "Email",
          },
        },
        {
          property: "sendNotification",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-switch",
          valueType: "boolean",
          name: "Emails will be sent to this user.",
          values: [],
          defaultValue: false,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "readOnly",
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
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: "guestTraveler",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "name",
                  value: "Emails will not be sent to this user.",
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "sendNotification",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "restriction",
                  value: restrictionType.noAccess,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "phone",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          isEnabled: true,
          uiType: "input-phone-field",
          valueType: "string",
          name: "Phone",
          values: [],
          rules: [],
          options: {
            mask: "(000) 000-0000",
          },
          decorator: "textField",
        },
        {
          property: "billing.address",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Address",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          decorator: "textField",
          validationRules: [
            {
              required: true,
              message: "Enter an address for new user’s CenterCard.",
            },
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
          options: {
            placeholder: "Address line 1",
          },
        },
        {
          property: "billing.address2",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          decorator: "textField",
          valueType: "string",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          validationRules: [
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
          options: {
            placeholder: "Address line 2",
          },
        },
        {
          property: "billing.city",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "City",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          decorator: "textField",
          validationRules: [
            {
              required: true,
              message: "Enter a city",
            },
          ],
          options: {
            placeholder: "City",
          },
        },
        {
          property: "billing.state",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "State",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          validationRules: [
            {
              required: true,
              message: "Enter a state",
            },
            {
              min: 2,
              message: "Must use state abbreviation (2 characters)",
            },
            {
              max: 2,
              message: "Must use state abbreviation (2 characters)",
            },
          ],
          options: {
            placeholder: "State",
          },
          decorator: "billingAddressStateStyle",
        },
        {
          property: "billing.postalCode",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Zip Code",
          values: [],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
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
          validationRules: [
            {
              required: true,
              message: "Enter a zip code",
            },
          ],
          options: {
            placeholder: "Zip code",
          },
          decorator: "billingAddressPostalCodeStyle",
        },
      ],
    },
    {
      isVisible: true,
      isRequired: false,
      readOnly: false,
      uiType: "section",
      name: "Account",
      rules: [],
      fields: [
        {
          property: "employeeID",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Employee ID",
          decorator: "textField",
          values: [],
          defaultValue: null,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            placeholder: "Employee ID",
          },
        },
        {
          property: "costCenters",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost centers",
          values: [],
          rules: [],
          decorator: "multiselectField",
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for user.",
            },
          ],
          options: {
            allowClear: true,
            mode: "multiple",
            selectAllMode: true,
            placeholder: "Select cost centers",
          },
        },
        {
          property: "defaultCostCenter",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default cost center",
          values: [],
          rules: [],
          decorator: "selectField",
          validationRules: [
            {
              required: true,
              message: "Default cost center must be one of user's cost centers.",
            },
          ],
          options: {
            placeholder: "Select cost centers",
          },
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default approver",
          values: [],
          rules: [hideWhenEffectiveApproverFeatureFlagEnabledRule],
          decorator: "selectField",
          options: {
            optionValue: "fullName",
            addUnassigned: true,
            placeholder: "Select default approver",
          },
          defaultValue: "Unassigned",
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            optionValue: "name",
            addUnassigned: false,
            placeholder: "Office",
          },
          defaultValue: null,
          decorator: "selectField",
        },
        {
          property: "reimbursementPolicy",
          isVisible: false,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Reimbursement Policy",
          values: [
            {
              ID: "Direct",
              name: "Direct",
            },
            {
              ID: "Indirect",
              name: "Indirect",
            },
          ],
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: reimbursementsUserPolicyToggle,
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
          defaultValue: "Indirect",
          decorator: "selectField",
        },
        {
          property: "travelPolicies[0]",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Travel Policy",
          values: [], // Populated by web's local resolver to improve performance
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.guestTraveler,
                },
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
              ],
              if: LogicalOperator.All,
            },
          ],
          decorator: "selectField",
        },
      ],
    },
    approverSection,
    // Roles for EDIT USER MOCK without web.ui.travel.guestTraveler
    {
      name: "Permissions",
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "permission-field",
          valueType: "array",
          property: "roles",
          values: [
            {
              ID: RoleCode.FM,
              name: "Finance manager",
              options: { "data-testid": "isFM-cb" },
            },
            {
              ID: RoleCode.insightsViewer,
              name: "Access to Insights",
              childNode: {
                name: "Give user access to insights for specific cost centers",
                uiType: "input-dropdown-field",
                valueType: "array",
                property: "insightsViewerOfCostCenters",
                isRequired: true,
                isEnabled: true,
                options: {
                  mode: "multiple",
                  allowClear: true,
                },
                validationRules: [
                  {
                    required: true,
                    message: "Select at least one cost center for Insights access.",
                  },
                ],
              },
              options: { "data-testid": "hasInsightsAccess-cb" },
            },
            {
              ID: RoleCode.expenseDelegate,
              name: "User is a delegate",
              tooltip: {
                title:
                  "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
                option: {
                  "data-testid": "delegate-help-message",
                  type: "question-circle",
                },
              },
              childNode: {
                name: "This user is a delegate for the following users",
                uiType: "input-dropdown-field",
                valueType: "array",
                property: "delegateOf",
                validationRules: [
                  {
                    required: true,
                    message: "Select at least one user as a delegate.",
                  },
                ],
                isRequired: true,
                isEnabled: true,
                options: {
                  allowClear: true,
                  mode: "multiple",
                  optionValue: "fullName",
                },
              },
              options: {
                "data-testid": "isDelegate-cb",
              },
            },
            {
              ID: RoleCode.TM,
              name: "Travel manager",
              options: { "data-testid": "isTM-cb" },
            },
            travelArrangerRoleOption,
            {
              ID: RoleCode.traveler,
              name: "Traveler",
              options: { "data-testid": "isTraveler-cb" },
            },
          ],
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "readOnly",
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
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.guestTraveler, RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.user,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          defaultValue: [RoleCode.SP],
          options: {
            shouldResetChildNode: true,
          },
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "readOnly",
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
              property: "userType",
              value: userType.guest,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    // Permission section with web.ui.virtualMultiCard
    {
      name: "Permissions",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "section",
          fields: [
            {
              isVisible: true,
              isRequired: true,
              isEnabled: true,
              readOnly: false,
              uiType: "permission-field",
              valueType: "array",
              property: "roles",
              values: [
                {
                  ID: RoleCode.FM,
                  name: "Finance manager",
                  options: { "data-testid": "isFM-cb" },
                },
                {
                  ID: RoleCode.TM,
                  name: "Travel manager",
                  options: { "data-testid": "isTM-cb" },
                },
                travelArrangerRoleOption,
                {
                  ID: RoleCode.traveler,
                  name: "Traveler",
                  options: { "data-testid": "isTraveler-cb" },
                },
              ],
              rules: [
                {
                  actions: [
                    {
                      operator: "set",
                      property: "readOnly",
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
                    {
                      operator: "set",
                      property: "defaultValue",
                      value: [RoleCode.SP, RoleCode.guestTraveler],
                    },
                  ],
                  conditions: [
                    {
                      operator: ConditionOperator.EQ,
                      property: "userType",
                      value: userType.guest,
                    },
                  ],
                  if: LogicalOperator.All,
                },
                {
                  actions: [
                    {
                      operator: "set",
                      property: "defaultValue",
                      value: [RoleCode.SP],
                    },
                  ],
                  conditions: [
                    {
                      operator: ConditionOperator.EQ,
                      property: "userType",
                      value: userType.user,
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
              defaultValue: [RoleCode.SP],
              options: {
                shouldResetChildNode: false,
              },
            },
          ],
        },
        {
          name: "Insights",
          isVisible: true,
          isRequired: false,
          readOnly: false,
          uiType: "section",
          fields: [
            {
              name: "Give user access to insights for specific cost centers",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-dropdown-field",
              valueType: "array",
              property: "insightsViewerOfCostCenters",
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
                      operator: ConditionOperator.INCLUDES,
                      property: "roles",
                      value: RoleCode.FM,
                    },
                  ],
                  if: LogicalOperator.Any,
                },
              ],
              options: {
                allowClear: true,
                mode: "multiple",
                placeholder: "Add cost centers",
              },
              validationRules: [
                {
                  required: true,
                  message: "Select at least one cost center for Insights access.",
                },
              ],
              decorator: "multiselectField",
            },
            {
              name: "Give user access to insights for all cost centers",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-checkbox-field",
              valueType: "boolean",
              property: "insightsForAllCostCenters",
              options: {
                placeholder: "Select cost centers",
              },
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
                      operator: ConditionOperator.INCLUDES,
                      property: "roles",
                      value: RoleCode.FM,
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
            },
          ],
        },
        {
          name: "Delegate",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          uiType: "section",
          fields: [
            {
              name: "Can delegate expenses for the following users",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: false,
              uiType: "input-dropdown-field",
              valueType: "array",
              property: "delegateOf",
              rules: [],
              validationRules: [
                {
                  required: true,
                  message: "Select at least one user as a delegate.",
                },
              ],
              options: {
                allowClear: true,
                mode: "multiple",
                optionValue: "fullName",
                placeholder: "Add user",
              },
              decorator: "multiselectField",
            },
          ],
          tooltip: {
            title:
              "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
            option: {
              "data-testid": "delegate-help-message",
              type: "question-circle",
            },
          },
        },
      ],
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.NEQ,
              property: "userType",
              value: userType.guest,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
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
    // Roles for EDIT USER MOCK with web.ui.travel.guestTraveler
    {
      name: "Roles",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "permission-field",
          valueType: "array",
          property: "roles",
          values: [
            {
              ID: RoleCode.FM,
              name: "Finance manager",
              options: { "data-testid": "isFM-cb" },
            },
            {
              ID: RoleCode.TM,
              name: "Travel manager",
              options: { "data-testid": "isTM-cb" },
            },
            travelArrangerRoleOption,
            {
              ID: RoleCode.traveler,
              name: "Traveler",
              options: { "data-testid": "isTraveler-cb" },
            },
          ],
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "readOnly",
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
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP, RoleCode.guestTraveler],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: [RoleCode.SP],
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.user,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          defaultValue: [RoleCode.SP],
          options: {
            shouldResetChildNode: false,
          },
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.FM,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      // decorator: 'textField',
    },
    {
      name: "Insights",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          name: "Give user access to insights for specific cost centers",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          property: "insightsViewerOfCostCenters",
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
                  property: "isRequired",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.FM,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
          options: {
            allowClear: true,
            mode: "multiple",
            placeholder: "Insights",
          },
          validationRules: [
            {
              required: true,
              message: "Select at least one cost center for Insights access.",
            },
          ],
          decorator: "multiselectField",
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.FM,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Delegate",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          name: "Can delegate expenses for the following users",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "array",
          property: "delegateOf",
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Select at least one user as a delegate.",
            },
          ],
          options: {
            allowClear: true,
            mode: "multiple",
            optionValue: "fullName",
            placeholder: "Delegate",
          },
          decorator: "multiselectField",
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: guestTravelerToggle,
            },
            {
              operator: ConditionOperator.NOTINCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "editorRoles",
              value: RoleCode.FM,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      tooltip: {
        title:
          "Delegate permissions allow users to submit expenses on behalf of others, e.g., an executive assistant. If someone is a delegate, that person has access to the specified users’ expenses.",
        option: {
          "data-testid": "delegate-help-message",
          type: "question-circle",
        },
      },
    },
    {
      name: "CenterCard",
      isVisible: true,
      isRequired: true,
      readOnly: true,
      uiType: "section",
      fields: [
        {
          name: "Monthly limit card",
          isVisible: true,
          isRequired: true,
          isEnabled: false,
          readOnly: false,
          uiType: "input-currency-field",
          valueType: "string",
          property: "cardLimit",
          decorator: "textField",
          validationRules: null,
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "editorRoles",
                  value: RoleCode.FM,
                },
              ],
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: true,
                },
                {
                  operator: "set",
                  property: "validationRules",
                  value: [
                    {
                      required: true,
                      validator: "validateCardLimitInput",
                    },
                  ],
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "readOnly",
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
              operator: ConditionOperator.NOTEXISTS,
              property: "primaryCard",
              value: true,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
          ],
          if: LogicalOperator.Any,
        },
        {
          actions: [{ operator: "set", property: "isVisible", value: false }],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "restriction",
              value: restrictionType.noAccess,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Address",
      isVisible: true,
      isRequired: true,
      readOnly: true,
      uiType: "section",
      decorator: "textField",
      fields: [
        {
          property: "billing.address",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Address",
          values: [],
          rules: [],
          decorator: "textField",
          validationRules: [
            {
              required: true,
              message: "Enter an address for new user’s CenterCard.",
            },
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
        },
        {
          property: "billing.address2",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          decorator: "textField",
          valueType: "string",
          values: [],
          rules: [],
          validationRules: [
            {
              max: 30,
              message: "Address cannot be longer than 30 characters",
            },
          ],
        },
        {
          property: "billing.city",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "City",
          values: [],
          rules: [],
          decorator: "textField",
          validationRules: [
            {
              required: true,
              message: "Enter a city",
            },
          ],
        },
        {
          property: "billing.state",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "State",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a state",
            },
            {
              min: 2,
              message: "Must use state abbreviation (2 characters)",
            },
            {
              max: 2,
              message: "Must use state abbreviation (2 characters)",
            },
          ],
          decorator: "billingAddressStateStyle",
        },
        {
          property: "billing.postalCode",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: false,
          uiType: "input-text-field",
          valueType: "string",
          name: "Zip Code",
          values: [],
          rules: [],
          validationRules: [
            {
              required: true,
              message: "Enter a zip code",
            },
          ],
          decorator: "billingAddressPostalCodeStyle",
        },
      ],
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "readOnly",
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
              operator: ConditionOperator.NOTEXISTS,
              property: "primaryCard",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isCreditProgram",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "readOnly",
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
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      ID: "entitlements-section-group",
      isVisible: false,
      isRequired: false,
      readOnly: false,
      uiType: "entitlements-section-group",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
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
});

const detailsUseFormMock = () => ({
  fields: [
    {
      isVisible: false,
      isRequired: false,
      readOnly: true,
      property: "userTypeSection",
      uiType: "section",
      name: "",
      divider: "userInfoPageDivider",
      decorator: "userTypeSection",
      fields: [
        {
          property: "userType",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "User Type",
          values: [
            {
              ID: userType.user,
              name: "Employee",
            },
            {
              ID: userType.guest,
              name: "Guest Traveler",
            },
          ],
          rules: [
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
                  value: guestTravelerToggle,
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
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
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
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      name: "Personal",
      divider: "userInfoPageDivider",
      fields: [
        {
          property: "fullName",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Name",
          values: [],
          defaultValue: null,
          rules: [],
        },
        {
          property: "emailAddress",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          isEnabled: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Email",
          values: [],
          defaultValue: null,
        },
        {
          property: "emailStatus",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-switch",
          valueType: "string",
          name: "Email status",
          values: [],
          defaultValue: false,
          tooltip: null,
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
                  property: "isRequired",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: "guestTraveler",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip.title",
                  value:
                    "This user’s email address is invalid and undeliverable. Please verify that this user’s email address is correct.",
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "undeliverableReason",
                  value: "bounce",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip",
                  value: {
                    title:
                      'This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user".',
                    option: {
                      style: {
                        color: "#AF2712",
                        marginLeft: "0.4rem",
                      },
                      role: "alert",
                      type: "exclamation-circle",
                      theme: "filled",
                    },
                  },
                },
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "emailStatus",
                  value: "Undeliverable",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "archived",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "phone",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          isEnabled: true,
          uiType: "input-phone-field",
          valueType: "string",
          name: "Mobile phone",
          values: [],
          options: {
            mask: "(000) 000-0000",
          },
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "name",
                  value: "Phone",
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          properties: [
            "billing.address",
            "billing.address2",
            "billing.city",
            "billing.state",
            "billing.postalCode",
          ],
          delimiter: [", ", "\n", ", ", " "],
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: true,
          uiType: "concatenate-field",
          valueType: "string",
          name: "Address",
          values: [],
          tooltip: null,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip",
                  value: {
                    title: "Address has been updated and verified by the user.",
                    option: {
                      type: "EditIcon",
                    },
                  },
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: cardReissuanceClient,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isVerified",
                  value: true,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isChanged",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip",
                  value: {
                    title: "This address has not been verified by the user.",
                    option: {
                      type: "AlertIcon",
                    },
                  },
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: cardReissuanceClient,
                },
                {
                  operator: ConditionOperator.NEQ,
                  property: "billing.isVerified",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip",
                  value: {
                    title: "Verified by user",
                    option: {
                      type: "CheckIcon",
                    },
                  },
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: cardReissuanceClient,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isVerified",
                  value: true,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isChanged",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "setValue",
                  property: "tooltip.title",
                  value: {
                    name: "Verified by user as of {{data}}",
                    option: {
                      property: "billing.timestamp",
                      type: "Date",
                      format: "MMMM D, YYYY",
                    },
                  },
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: cardReissuanceClient,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isVerified",
                  value: true,
                },
                {
                  operator: ConditionOperator.EQ,
                  property: "billing.isChanged",
                  value: false,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "userType",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "User Type",
          values: [
            {
              ID: userType.user,
              name: "Employee",
            },
            {
              ID: userType.guest,
              name: "Guest Traveler",
            },
          ],
          defaultValue: "Guest Traveler",
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "userType",
                  value: userType.guest,
                },
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "loginRestrictions",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Login Restrictions",
          values: [],
          defaultValue: oldLoginRestriction.center,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.guestTraveler,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: oldLoginRestriction.centerAndSpotnana,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "spotnanaPersonaType",
                  value: "EMPLOYEE",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: oldLoginRestriction.noAccess,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "loginRestricted",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
      ],
    },
    {
      isVisible: true,
      isRequired: false,
      isEnabled: true,
      readOnly: true,
      uiType: "section",
      name: "Account",
      divider: "userInfoPageDivider",
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "divider",
              value: null,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.guest,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
      fields: [
        {
          property: "employeeID",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Employee ID",
          values: [],
          defaultValue: null,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: virtualMultiCardToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "costCenters",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost centers",
          values: [],
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default approver",
          values: [],
          rules: [hideWhenEffectiveApproverFeatureFlagEnabledRule],
          defaultValue: "Unassigned",
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "reimbursementPolicy",
          isVisible: false,
          isRequired: false,
          readOnly: true,
          isEnabled: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Reimbursement Policy",
          values: [
            {
              ID: "Direct",
              name: "Direct",
            },
            {
              ID: "Indirect",
              name: "Indirect",
            },
          ],
          defaultValue: "Indirect",
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: reimbursementsUserPolicyToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "travelPolicies[0]",
          isVisible: false,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Travel Policy",
          values: [], // Populated by web's local resolver to improve performance
          rules: [
            {
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.guestTraveler,
                },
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
              ],
              if: LogicalOperator.All,
            },
          ],
        },
      ],
    },
    {
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      name: "Approvers",
      divider: "userInfoPageDivider",
      fields: [
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          uiType: "section",
          name: "Default Approver",
          decorator:
            "& > .section-header > h4 { font-size: 1rem; font-weight: 600; line-height: 1.25rem; margin-bottom: 0.75rem; }\
& > .section-details > li > div > div { margin-bottom: 0.75rem; }",
          fields: [
            {
              property: "defaultApprover",
              isVisible: true,
              isRequired: false,
              isEnabled: true,
              readOnly: true,
              uiType: "avatar-field",
              valueType: "string",
              name: "",
              values: [],
              defaultValue: "Unassigned",
              decorator:
                '& > div > div > div[class*="OverlineLabel__Text"] { color: var(--cen-colors-text-500) !important; font-weight: 600 !important; }\
& > div > div > div[class*="OverlineLabel__Text"]::after {  font-weight: normal !important; font-size: 0.875rem !important; color: #6C7580 !important; content: " \u2022 CURRENT" }',
              rules: [
                {
                  conditions: [
                    {
                      operator: ConditionOperator.EQ,
                      property: "defaultApprover",
                      value: "No approver selected",
                    },
                  ],
                  actions: [
                    {
                      operator: "set",
                      property: "decorator",
                      value:
                        '& > div > div > div[class*="OverlineLabel__Text"] { color: var(--cen-colors-text-500) !important; }',
                    },
                    {
                      operator: "set",
                      property: "uiType",
                      value: "input-dropdown-field",
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
            },
            {
              property: "defaultApproverSchedule[0].defaultApprover",
              isVisible: false,
              isRequired: false,
              isEnabled: true,
              readOnly: true,
              uiType: "avatar-field",
              valueType: "string",
              name: "",
              values: [],
              rules: [
                {
                  conditions: [
                    {
                      operator: ConditionOperator.EXISTS,
                      property: "defaultApproverSchedule[0]",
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
                      property: "defaultApproverSchedule[0].defaultApprover",
                      value: "No approver selected",
                    },
                  ],
                  actions: [
                    {
                      operator: "set",
                      property: "decorator",
                      value:
                        'float: left; & > div > div > div[class*="OverlineLabel__Text"] { color: var(--cen-colors-text-500) !important; }\
& > div > div > div[class*="OverlineLabel__Text"]::after {  font-weight: normal !important; font-size: 0.875rem !important; padding-right: 0.25rem; color: #6C7580 !important; content: " \u2022 EFFECTIVE" }',
                    },
                    {
                      operator: "set",
                      property: "uiType",
                      value: "input-dropdown-field",
                    },
                  ],
                  if: LogicalOperator.All,
                },
              ],
              defaultValue: "Unassigned",
              decorator:
                'float: left; & > div > div > div[class*="OverlineLabel__Text"] { color: #6C7580 !important; font-weight: 600 !important; }\
& > div > div > div[class*="OverlineLabel__Text"]::after {  font-weight: normal !important; font-size: 0.875rem !important; padding-right: 0.25rem; color: #6C7580 !important; content: " \u2022 EFFECTIVE" }',
            },
            {
              property: "defaultApproverSchedule[0].effectiveDate",
              isVisible: false,
              isRequired: false,
              isEnabled: true,
              readOnly: true,
              uiType: "date-field",
              valueType: "string",
              name: "",
              defaultValue: "",
              decorator:
                '& > div > div > div[class*="OverlineLabel__Text"] { font-size: 0.875rem !important; color: #6C7580 !important; margin-top: 0.0625rem; }',
              rules: [
                {
                  conditions: [
                    {
                      operator: ConditionOperator.EXISTS,
                      property: "defaultApproverSchedule[0]",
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
        },
      ],
      rules: [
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
              value: "release-effective-approver",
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
      name: "Permissions",
      isVisible: true,
      isRequired: false,
      isEnabled: true,
      readOnly: true,
      uiType: "section",
      decorator: "rolesSectionStyle",
      fields: [
        {
          name: "Roles",
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: true,
          uiType: "permission-field",
          valueType: "array",
          property: "roles",
          values: [
            {
              ID: RoleCode.FM,
              name: "Finance manager",
            },
            {
              ID: RoleCode.insightsViewer,
              name: "Cost centers viewable on Insights",
              childNode: {
                property: "insightsViewerOfCostCenters",
              },
              textForDisabledRole: "None assigned",
            },
            {
              ID: RoleCode.expenseDelegate,
              name: "Delegate for these users",
              childNode: {
                property: "delegateOf",
              },
              textForDisabledRole: "None assigned",
            },
            {
              ID: RoleCode.TM,
              name: "Travel manager",
              options: { "data-testid": "isTM-cb" },
            },
            {
              ID: RoleCode.travelArranger,
              name: "Travel arranger for these users",
              childNode: {
                property: "travelArrangerOf",
              },
              textForDisabledRole: "None assigned",
            },
            {
              ID: RoleCode.traveler,
              name: "Traveler",
            },
          ],
          rules: [],
          defaultValue: [],
        },
      ],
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
              property: "userType",
              value: userType.guest,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
    {
      ID: "entitlements-section-group",
      isVisible: false,
      isRequired: false,
      readOnly: true,
      uiType: "entitlements-section-group",
      rules: [
        {
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: entitlements,
            },
            {
              operator: ConditionOperator.EQ,
              property: "userType",
              value: userType.user,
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
      property: "sendWelcomeEmail",
      isVisible: true,
      isRequired: false,
      isEnabled: true,
      readOnly: false,
      uiType: "button-field",
      valueType: "string",
      name: "Send welcome email",
      action: "handleSendWelcomeEmail",
      decorator: "sendWelcomeEmailStyle",
      options: {
        icon: "mail",
        size: "large",
      },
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
              property: "readOnly",
              value: true,
            },
            {
              operator: "set",
              property: "decorator",
              value: "sendWelcomeEmailStyle",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "archived",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
            {
              operator: "set",
              property: "readOnly",
              value: false,
            },
            {
              operator: "set",
              property: "decorator",
              value: null,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "archived",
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
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "loginRestricted",
              value: true,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: virtualMultiCardToggle,
            },
          ],
          if: LogicalOperator.Any,
        },
      ],
    },
  ],
});

const guestTravelerViewFormMock = () => ({
  fields: [
    {
      isVisible: true,
      isRequired: false,
      readOnly: true,
      uiType: "section",
      name: "Personal",
      divider: "userInfoPageDivider",
      fields: [
        {
          property: "fullName",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Name",
          values: [],
          defaultValue: null,
          rules: [],
        },
        {
          property: "emailAddress",
          isVisible: true,
          isRequired: false,
          readOnly: true,
          isEnabled: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Email",
          values: [],
          defaultValue: null,
        },
        {
          property: "emailStatus",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-switch",
          valueType: "string",
          name: "Email status",
          values: [],
          defaultValue: false,
          tooltip: null,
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
                  property: "isRequired",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: "guestTraveler",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip.title",
                  value:
                    "This user’s email address is invalid and undeliverable. Please verify that this user’s email address is correct.",
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "undeliverableReason",
                  value: "bounce",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "tooltip",
                  value: {
                    title:
                      'This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user".',
                    option: {
                      style: {
                        color: "#AF2712",
                        marginLeft: "0.4rem",
                      },
                      role: "alert",
                      type: "exclamation-circle",
                      theme: "filled",
                    },
                  },
                },
                {
                  operator: "set",
                  property: "isEnabled",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "emailStatus",
                  value: "Undeliverable",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "isEnabled",
                  value: true,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "archived",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "phone",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-phone-field",
          valueType: "string",
          name: "Mobile phone",
          values: [],
          options: {
            mask: "(000) 000-0000",
          },
        },
        {
          properties: [
            "billing.address",
            "billing.address2",
            "billing.city",
            "billing.state",
            "billing.postalCode",
          ],
          delimiter: [", ", "\n", ", ", " "],
          isVisible: true,
          isRequired: true,
          isEnabled: true,
          readOnly: true,
          uiType: "concatenate-field",
          valueType: "string",
          name: "Address",
          values: [],
        },
        {
          property: "userType",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "User Type",
          values: [],
          defaultValue: "Employee",
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: "Guest Traveler",
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "roles",
                  value: RoleCode.guestTraveler,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "loginRestrictions",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-text-field",
          valueType: "string",
          name: "Login Restrictions",
          values: [],
          defaultValue: oldLoginRestriction.center,
          rules: [
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: oldLoginRestriction.centerAndSpotnana,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "spotnanaPersonaType",
                  value: "EMPLOYEE",
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "defaultValue",
                  value: oldLoginRestriction.noAccess,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "loginRestricted",
                  value: true,
                },
              ],
              if: LogicalOperator.All,
            },
            {
              actions: [
                {
                  operator: "set",
                  property: "isVisible",
                  value: false,
                },
              ],
              conditions: [
                {
                  operator: ConditionOperator.NOTINCLUDES,
                  property: "roles",
                  value: RoleCode.guestTraveler,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
      ],
    },
    {
      isVisible: true,
      isRequired: false,
      isEnabled: true,
      readOnly: true,
      uiType: "section",
      name: "Account",
      divider: null,
      fields: [
        {
          property: "costCenters",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "array",
          name: "Cost centers",
          values: [],
        },
        {
          property: "defaultApprover",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Default approver",
          values: [],
        },
        {
          property: "office",
          isVisible: false,
          isRequired: false,
          isEnabled: false,
          readOnly: false,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Office",
          values: [],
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
              ],
              conditions: [
                {
                  operator: ConditionOperator.EQ,
                  property: "partnerField",
                  value: "spotnana",
                },
                {
                  operator: ConditionOperator.INCLUDES,
                  property: "toggles",
                  value: usersOfficeToggle,
                },
              ],
              if: LogicalOperator.All,
            },
          ],
        },
        {
          property: "travelPolicies[0]",
          isVisible: true,
          isRequired: false,
          isEnabled: true,
          readOnly: true,
          uiType: "input-dropdown-field",
          valueType: "string",
          name: "Travel Policy",
          values: [], // Populated by web's local resolver to improve performance
        },
      ],
    },
  ],
});

const executeField = (entity, field) => {
  const filteredRules = _.get(field, "rules", []).filter((rules) =>
    Conditions.match(entity, rules),
  );
  if (field.property === "defaultCostCenter") {
    field.values = entity.costCenters || [];
  }
  if (field.property === "travelArrangerOfInfo.costCenters") {
    const costCenters = _.union(entity.costCenters, entity.travelArrangerOfInfo?.costCenters || []);
    field.values = costCenters;
  }

  if (field.property === "travelArrangerOfInfo.users") {
    field.values = entity.travelArrangerOfInfo ? entity.travelArrangerOfInfo.users : [];
  }

  if (field.property === "delegateOf") {
    field.values = entity.delegateOf || [];
  }

  for (const rule of filteredRules) {
    for (const action of rule.actions) {
      switch (action.operator) {
        case "set": {
          const currentValue = _.get(field, action.property);

          if (!_.isEqual(currentValue, action.value)) {
            _.set(field, action.property, action.value);
          }
          break;
        }
        case "setValue": {
          const {
            name,
            option: { format, type, property },
          } = action.value;
          let initialValue = _.get(entity, property);
          if (type === "Date" && format) {
            initialValue = dayjs(new Date(initialValue)).format(format);
          }
          const updatedValue = name.replace("{{data}}", initialValue);
          _.set(field, action.property, updatedValue);
          break;
        }
        default: {
          console.log("Unknown operator action");
          throw new Error("Unknown operator action");
        }
      }
    }
  }

  // if (field.values) {
  //   for (const value of field.values) {
  //     if (value.childNode) {
  //       executeField(entity, value.childNode);
  //     }
  //   }
  // }

  if (field.childNode?.fields) {
    executeForm(entity, field.childNode);
  }
  if (field.values) {
    for (const value of field.values) {
      if (value.fields || value.childNode?.fields) {
        const item = value.childNode?.fields ? value.childNode : value;
        executeForm(entity, item, true);
      }
    }
  }
};

const executeForm = (entity, form, isNested) => {
  for (const field of form.fields) {
    if (Array.isArray(field.fields)) {
      executeField(entity, field);
      executeForm(entity, field, isNested);
    } else {
      executeField(entity, field);
    }
  }
};

// setting nested default value
const setDefaultValues = (entity, form, isEntityUpdated) => {
  let isUpdated = isEntityUpdated;

  for (const field of form.fields) {
    if (Array.isArray(field.fields) && field.isVisible) {
      isUpdated = setDefaultValues(entity, field, isUpdated);
    } else {
      const isDefaultValueDefined = !_.isNil(field.defaultValue);
      if (
        isDefaultValueDefined &&
        _.get(entity, String(field.property)) === undefined &&
        field.isVisible
      ) {
        _.set(entity, String(field.property), field.defaultValue);
        isUpdated = true;
      }
    }

    if (field.childNode?.fields) {
      setDefaultValues(entity, field.childNode, isUpdated);
    }
    if (field.values) {
      for (const value of field.values) {
        if (value.fields || value.childNode?.fields) {
          const item = value.childNode?.fields ? value.childNode : value;
          setDefaultValues(entity, item, isEntityUpdated);
        }
      }
    }
  }
  return isUpdated;
};

const clearHiddenField = (entity, field) => {
  if (field.property === "roles") {
    for (const option of field.values) {
      if (option.childNode) {
        // entity = _.omit(entity, option.childNode.property);
        _.set(entity, [option.childNode.property], undefined);
      }
    }
  } else if (!excludedFieldsForClear.has(field.property)) {
    _.set(entity, [field.property], undefined);
  }
};

// clearing nested hidden field
const clearHiddenFields = (entity, form) => {
  for (const field of form.fields) {
    if (Array.isArray(field.fields)) {
      clearHiddenFields(entity, field);
    } else {
      if (
        !field.isVisible ||
        (field.property === "insightsViewerOfCostCenters" && !field.isEnabled)
      ) {
        clearHiddenField(entity, field);
      }
    }
  }
};

export {
  createUserFormMock,
  editUserFormMock,
  detailsUseFormMock,
  guestTravelerViewFormMock,
  executeForm,
  setDefaultValues,
  clearHiddenFields,
};
