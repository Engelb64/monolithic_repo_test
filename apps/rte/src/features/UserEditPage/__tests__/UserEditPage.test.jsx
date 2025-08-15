import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import gql from "graphql-tag";
import { createMemoryHistory } from "history";
import { cloneDeep, mergeWith, omit } from "lodash";
import memoize from "memoize-one";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  GET_CARD_IDS,
  GET_CARD_REQUEST_IDS,
} from "../../../components/DeactivationUserModal/queries";
import { userTypeEnum } from "../../../components/DynamicForm/CardField";
import { DEACTIVATE_USER } from "../../../services/graphql/mutations";
import {
  GET_ME,
  GET_USER_EDIT_PAGE_CONTEXT,
  GET_USER_FORM,
  GET_USER_ORGS,
  GET_USER_ROLES_ADDRESS,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { getCardProgram, getPrimaryCard, isCredit } from "../../../utils";
import { GUEST_RESTRICTION } from "../../../utils/constants";
import featureFlags from "../../../utils/featureFlags";
import * as Routes from "../../../utils/routes";
import UserEditPage from "../index";
import { UPDATE_USER } from "../mutations";

const ConditionOperator = {
  LT: "lt",
  LE: "le",
  EQ: "eq",
  GE: "ge",
  GT: "gt",
  NEQ: "neq",
  OF: "of",
  NOF: "nof",
  GTE: "gte",
  LTE: "lte",
  LEN: "length",
  DAF: "daysAfter",
  DIN: "daysWithin",
  EXISTS: "exists",
  NOTEXISTS: "notexists",
  SW: "startsWith",
  RX: "regex",
  INCLUDES: "includes",
  NOTINCLUDES: "notincludes",
};

const authUserMock = {
  roles: [RoleCode.FM],
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    partnerFields: {
      spotnana: {
        ID: "1",
      },
    },
  },
};

const userFormFieldsMock = [
  {
    ID: null,
    property: null,
    valueType: null,
    readOnly: false,
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    uiType: "section",
    name: "Personal",
    fields: [
      {
        ID: null,
        property: "firstName",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "First name",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _values: "[]",
        _defaultValue: null,
        _validationRules: JSON.stringify([
          {
            max: 15,
            message: "First name cannot be longer than 15 characters.",
          },
          {
            required: true,
            validator: "validateUserName",
          },
        ]),
        _decorator: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        readOnly: false,
        property: "lastName",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        uiType: "input-text-field",
        valueType: "string",
        name: "Last name",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _values: "[]",
        _defaultValue: null,
        _options: null,
        _decorator: null,
        _validationRules: JSON.stringify([
          {
            max: 20,
            message: "Last name cannot be longer than 20 characters.",
          },
          {
            required: true,
            validator: "validateUserName",
          },
        ]),
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "emailAddress",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "Email",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            validator: "validateEmailAddressInput",
          },
        ]),
        _decorator: null,
        _values: "[]",
        _defaultValue: null,
        _options: JSON.stringify({
          type: "email",
        }),
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "sendNotification",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-switch",
        valueType: "boolean",
        name: "Send email to this user",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _values: "[]",
        _defaultValue: "false",
        _decorator: null,
        __typename: "DynamicFormField",
      },
    ],
    divider: null,
    action: null,
    properties: null,
    _delimiter: null,
    _tooltip: null,
    _validationRules: null,
    _defaultValue: null,
    _decorator: null,
    _options: null,
    _values: null,
    __typename: "DynamicFormField",
  },
  {
    ID: null,
    readOnly: false,
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    property: null,
    valueType: null,
    uiType: "section",
    name: "Employee",
    fields: [
      {
        ID: null,
        property: "employeeID",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "Employee ID",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _decorator: null,
        _values: "[]",
        _defaultValue: null,
        _options: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "costCenters",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-dropdown-field",
        valueType: "array",
        name: "Cost centers",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            message: "Select at least one cost center for user.",
          },
        ]),
        _values: "[]",
        _decorator: null,
        _defaultValue: null,
        _options: JSON.stringify({
          mode: "multiple",
          selectAllMode: true,
          allowClear: true,
        }),
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "defaultCostCenter",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-dropdown-field",
        valueType: "string",
        name: "Default cost center",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            message: `Default cost center must be one of user's cost centers.`,
          },
        ]),
        _decorator: null,
        _options: null,
        _defaultValue: null,
        _values: "[]",
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "defaultApprover",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-dropdown-field",
        valueType: "string",
        name: "Default approver",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _values: "[]",
        _options: JSON.stringify({
          optionValue: "fullName",
          addUnassigned: true,
        }),
        _defaultValue: "Unassigned",
        _decorator: null,
        _validationRules: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "travelPolicies[0]",
        isVisible: false,
        isRequired: false,
        isEnabled: false,
        readOnly: false,
        fields: null,
        uiType: "input-dropdown-field",
        valueType: "string",
        name: "Travel Policy",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _values: "[]",
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        __typename: "DynamicFormField",
      },
    ],
    divider: null,
    action: null,
    properties: null,
    _delimiter: null,
    _tooltip: null,
    _validationRules: null,
    _defaultValue: null,
    _decorator: null,
    _options: null,
    _values: null,
    __typename: "DynamicFormField",
  },
  {
    ID: null,
    readOnly: false,
    property: null,
    valueType: null,
    name: "Permissions",
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    uiType: "section",
    fields: [
      {
        ID: null,
        name: "Roles",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "permission-field",
        valueType: "array",
        property: "roles",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _values: JSON.stringify([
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
          {
            ID: RoleCode.travelArranger,
            name: "Travel arranger",
            childNode: {
              property: "travelArrangerOf",
              uiType: "input-dropdown-field",
              valueType: "array",
              name: "This user is a travel arranger for the following users",
              isRequired: true,
              isEnabled: true,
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
            },
            options: {
              "data-testid": "isTravelArranger-cb",
            },
          },
          {
            ID: "travelArrangerOfInfo",
            name: "Travel arranger 2",
            childNode: {
              uiType: "section",
              isRequired: true,
              isEnabled: true,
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
                      if: "all",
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
                      if: "all",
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
                      if: "all",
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
                      if: "all",
                    },
                  ],
                },
              ],
            },
            rules: [
              {
                conditions: [
                  {
                    operator: ConditionOperator.INCLUDES,
                    property: "toggles",
                    value: "web.ui.travel.guestTraveler",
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
                if: "all",
              },
            ],
            options: {
              "data-testid": "isTravelArrangerInfo-cb",
            },
          },
          {
            ID: RoleCode.traveler,
            name: "Traveler",
            options: { "data-testid": "isTraveler-cb" },
          },
        ]),
        _defaultValue: JSON.stringify([RoleCode.SP]),
        _options: null,
        _decorator: null,
        __typename: "DynamicFormField",
      },
    ],
    divider: null,
    action: null,
    properties: null,
    _delimiter: null,
    _tooltip: null,
    _validationRules: null,
    _defaultValue: null,
    _decorator: null,
    _options: null,
    _values: null,
    __typename: "DynamicFormField",
  },
  {
    ID: null,
    name: "CenterCard",
    isVisible: true,
    isRequired: true,
    isEnabled: true,
    readOnly: false,
    property: null,
    valueType: null,
    uiType: "section",
    fields: [
      {
        ID: null,
        name: "Monthly limit card",
        fields: null,
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-currency-field",
        valueType: "string",
        property: "cardLimit",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            validator: "validateCardLimitInput",
          },
        ]),
        _defaultValue: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
    ],
    divider: null,
    action: null,
    properties: null,
    _delimiter: null,
    _tooltip: null,
    _validationRules: null,
    _defaultValue: null,
    _decorator: null,
    _options: null,
    _values: null,
    __typename: "DynamicFormField",
  },
  {
    ID: null,
    name: "Address",
    isVisible: true,
    isRequired: true,
    isEnabled: true,
    readOnly: false,
    property: null,
    uiType: "section",
    valueType: null,
    fields: [
      {
        ID: null,
        property: "billing.address",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "Address",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            message: "Enter an address for new user’s CenterCard.",
          },
          {
            max: 30,
            message: "Address cannot be longer than 30 characters",
          },
        ]),
        _values: "[]",
        _options: null,
        _decorator: null,
        _defaultValue: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        name: null,
        property: "billing.address2",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            max: 30,
            message: "Address cannot be longer than 30 characters",
          },
        ]),
        _values: "[]",
        _options: null,
        _defaultValue: null,
        _decorator: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "billing.city",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "City",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
          {
            required: true,
            message: "Enter a city",
          },
        ]),
        _values: "[]",
        _options: null,
        _decorator: null,
        _defaultValue: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "billing.state",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readonly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "State",
        fields: null,
        readOnly: false,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: JSON.stringify([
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
        ]),
        _values: [],
        _options: null,
        _defaultValue: null,
        _decorator: "billingAddressStateStyle",
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "billing.postalCode",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "input-text-field",
        valueType: "string",
        name: "Zip Code",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _defaultValue: null,
        _options: null,
        _values: "[]",
        _validationRules: JSON.stringify([
          {
            required: true,
            message: "Enter a zip code",
          },
        ]),
        _decorator: "billingAddressPostalCodeStyle",
        __typename: "DynamicFormField",
      },
    ],
    divider: null,
    action: null,
    properties: null,
    _delimiter: null,
    _tooltip: null,
    _validationRules: null,
    _defaultValue: null,
    _decorator: null,
    _options: null,
    _values: null,
    __typename: "DynamicFormField",
  },
];

const authUserMockWithToggles = {
  roles: [RoleCode.FM],
  organization: {
    ID: "123",
    currencyCode: "USD",
    partnerFields: { spotnana: { ID: "1" } },
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
  },
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  toggles: [featureFlags.USER_TRAVEL],
};

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  firstName: "Buckaroo",
  lastName: "Banzai",
  fullName: "Buckaroo Banzai",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "buck.banzai@center.com",
  emailStatus: "deliverable",
  employeeID: "12",
  costCenters: [
    {
      ID: "fe056ad4-fef7-453e-aac3-caf679741174",
      __typename: "CostCenter",
    },
    {
      ID: "fdfa5806-b551-43a1-bcde-2b33a72a9436",
      __typename: "CostCenter",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  roles: [RoleCode.SP, RoleCode.FM],
  travelArrangerOf: null,
  billingAddress: {
    address: "123 E Gray St.",
    address2: "Unit",
    city: "Citiopolis",
    country: "USA",
    postalCode: "12343",
    state: "IL",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardItems: [
    {
      ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
      displayLabel: "Debit (…5544)",
      limit: 5000,
      last4: "5544",
      cadence: null,
      cardReferenceID: null,
      cardholder: {
        firstName: "John",
        lastName: "Doe",
        __typename: "Cardholder",
      },
      cardProgramInstanceID: null,
      reissued: null,
      firstName: "Buckaroo",
      lastName: "Banzi",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Debit",
      cardholderID: "5c4144e1d95b0a76768b8e59",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      scheduledEvents: [],
      cardInfo: {
        ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  insightsViewerOf: null,
  delegateOf: null,
  defaultApprover: null,
  travelPolicies: null,
  phone: "1234567890",
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  loginRestricted: false,
  office: null,
  __typename: "User",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  firstName: "Carmen",
  lastName: "Electra",
  fullName: "Carmen Electra",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "carmen@meh.com",
  emailStatus: "deliverable",
  employeeID: "42",
  costCenters: [
    {
      ID: "fe056ad4-fef7-453e-aac3-caf679741174",
      __typename: "CostCenter",
    },
    {
      ID: "fdfa5806-b551-43a1-bcde-2b33a72a9436",
      __typename: "CostCenter",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  roles: [RoleCode.SP],
  travelArrangerOf: null,
  travelArrangerOfInfo: {
    userType: "allUsers",
    scope: "company",
    costCenters: [],
    users: [],
    __typename: "UserTravelArrangerOfInfo",
  },
  billingAddress: {
    address: "123 E Gray St.",
    address2: "Unit",
    city: "Citiopolis",
    country: "USA",
    postalCode: "12343",
    state: "IL",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardItems: [
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
      displayLabel: "Debit (…7231)",
      limit: 5000,
      last4: "7231",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: null,
      reissued: null,
      firstName: "Carmen",
      lastName: "Electra",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Debit",
      cardholderID: "5bd20e8ebab6306950eadf86",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      scheduledEvents: [],
      cardInfo: {
        ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  insightsViewerOf: null,
  delegateOf: null,
  defaultApprover: {
    ID: "5c4144e1d95b0a76768b8e59",
    name: "Buckaroo Banzai (approver)",
    ruleID: "1",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  travelPolicies: null,
  phone: "1234567890",
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  loginRestricted: false,
  office: null,
  __typename: "User",
};

const austin = {
  ID: "1969",
  firstName: "Austin D.",
  lastName: "Powers",
  fullName: "Austin D. Powers",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "ad.powers@mi6.uk.gov",
  emailStatus: "deliverable",
  roles: [RoleCode.EA, RoleCode.SP],
  cardItems: [],
  defaultCostCenter: null,
  travelArrangerOf: null,
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  travelPolicies: null,
  phone: "1234567890",
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  loginRestricted: false,
  travelArrangerOfInfo: null,
  office: null,
  __typename: "User",
};

const support = {
  ID: "5ce46eed6b24680e065a0be2",
  firstName: "Center",
  lastName: "Support",
  fullName: "Center Support",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "center.support@mcenter.com",
  emailStatus: "deliverable",
  employeeID: null,
  costCenters: null,
  defaultCostCenter: null,
  roles: [RoleCode.FM, RoleCode.SP],
  travelArrangerOf: null,
  billingAddress: null,
  cardItems: [],
  insightsViewerOf: null,
  delegateOf: null,
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "2",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  travelPolicies: null,
  phone: "1234567890",
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  loginRestricted: false,
  office: null,
  __typename: "User",
};

const carson = {
  ID: "5d6857a9f8f41f0e059dd49d",
  firstName: "Carson",
  lastName: "Robinson",
  fullName: "Carson Robinson",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "Carson.Robinson@v3test.domain",
  emailStatus: "deliverable",
  employeeID: null,
  costCenters: [
    {
      ID: "fe056ad4-fef7-453e-aac3-caf679741174",
      __typename: "CostCenter",
    },
    {
      ID: "fdfa5806-b551-43a1-bcde-2b33a72a9436",
      __typename: "CostCenter",
    },
  ],
  defaultCostCenter: {
    ID: "fe056ad4-fef7-453e-aac3-caf679741174",
    name: "Popcorn",
    __typename: "CostCenter",
  },
  roles: [RoleCode.SP],
  travelArrangerOf: null,
  userType: "user",
  billingAddress: {
    address: "123 E Gray St.",
    address2: "Unit",
    city: "Citiopolis",
    country: "USA",
    postalCode: "12343",
    state: "IL",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardItems: [
    {
      ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
      displayLabel: "Debit (…5544)",
      limit: 50000,
      cadence: null,
      cardholder: {
        firstName: "John",
        lastName: "Doe",
        __typename: "Cardholder",
      },
      last4: "5544",
      cardReferenceID: null,
      cardProgramInstanceID: null,
      reissued: null,
      firstName: "Buckaroo",
      lastName: "Banzi",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Debit",
      cardholderID: "5c4144e1d95b0a76768b8e59",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      scheduledEvents: [],
      cardInfo: {
        ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  travelArrangerOfInfo: {
    userType: "allUsers",
    scope: "company",
    costCenters: [
      {
        ID: "fe056ad4-fef7-453e-aac3-caf679741174",
        name: "CostCenterArrangerOfCostCenter 1",
        __typename: "CostCenterArrangerOfCostCenter",
      },
      {
        ID: "fdfa5806-b551-43a1-bcde-2b33a72a9436",
        name: "CostCenterArrangerOfCostCenter 1",
        __typename: "CostCenterArrangerOfCostCenter",
      },
    ],
    users: [
      {
        ID: "5ce46eed6b24680e065a0be2",
        firstName: "Center",
        lastName: "Support",
        __typename: "UserArrangerOfCostCenter",
      },
    ],
    __typename: "UserTravelArrangerOfInfo",
  },
  insightsViewerOf: null,
  delegateOf: null,
  defaultApprover: null,
  defaultApproverSchedule: null,
  travelPolicies: null,
  phone: "1234567890",
  integrationInfo: {
    spotnana: {
      externalID: "5d6857a9f8f41f0e059dd49d",
      persona: "EMPLOYEE",
      __typename: "SpotnanaIntegrationInfo",
    },
    __typename: "IntegrationInfo",
  },
  loginRestricted: false,
  office: null,
  __typename: "User",
};

const costCentersMock = [
  {
    ID: "0361d09b-87eb-42c2-87ca-5bbad74881e3",
    name: "Carets",
    externalID: null,
    parentID: null,
    spenders: [],
    __typename: "CostCenter",
  },
  {
    ID: "0289c6aa-0d66-4bdf-97f7-ed75d81dba1b",
    name: "The Even More Best Child",
    externalID: null,
    parentID: "0361d09b-87eb-42c2-87ca-5bbad74881e3",
    spenders: ["5d6857a9f8f41f0e059dd49d"],
    __typename: "CostCenter",
  },
];

const userItems = [buckaroo, carmen, austin, support, carson];

const travelPoliciesMock = [
  {
    ID: "1",
    name: "Default Policy",
    isDefault: true,
    __typename: "TravelPolicy",
  },
  {
    ID: "2",
    name: "Test Policy 1",
    isDefault: false,
    __typename: "TravelPolicy",
  },
  {
    ID: "3",
    name: "Test Policy 2",
    isDefault: false,
    __typename: "TravelPolicy",
  },
];

const getUserVariables = (user, toggles = undefined, shouldStringify = false) => {
  const selectedCardProgram = getCardProgram(authUserMock?.organization?.cardPrograms);
  const isCreditProgram = isCredit(selectedCardProgram);
  const primaryCard = memoize((userCards) => getPrimaryCard(userCards))(user.cardItems);
  const insightsViewerOf = user.insightsViewerOf?.costCenters ?? user.insightsViewerOfCostCenters;
  const {
    billingAddress,
    costCenters,
    defaultApprover,
    defaultCostCenter,
    delegateOf,
    emailStatus,
    integrationInfo,
    roles,
    travelArrangerOf,
  } = user;

  const userRoles = roles ?? [];
  const initialUserType = userRoles.includes(RoleCode.guestTraveler)
    ? userTypeEnum.guest
    : userTypeEnum.user;

  let restriction =
    initialUserType === userTypeEnum.guest ? GUEST_RESTRICTION.centerAndSpotnana : null;

  if (userRoles.length === 1 && userRoles[0] === RoleCode.guestTraveler)
    restriction = GUEST_RESTRICTION.noAccess;

  if (integrationInfo?.spotnana?.persona === "GUEST") restriction = GUEST_RESTRICTION.center;
  const travelArrangerOfInfo = cloneDeep(user.travelArrangerOfInfo);
  if (travelArrangerOfInfo?.users) {
    travelArrangerOfInfo.users = travelArrangerOfInfo.users.map(({ ID }) => ID);
  }
  if (travelArrangerOfInfo?.costCenters) {
    travelArrangerOfInfo.costCenters = travelArrangerOfInfo.costCenters.map(({ ID }) => ID);
  }

  const preparedUser = {
    ...omit(user, ["insightsViewerOf", "billingAddress", "defaultApproverSchedule"]),
    userType: initialUserType,
    initialUserType,
    restriction,
    delegateOf: delegateOf?.map((delegate) => delegate.ID),
    travelArrangerOf: travelArrangerOf?.map((arr) => arr.ID),
    costCenters: (costCenters || []).map((cc) => cc.ID),
    defaultCostCenter: defaultCostCenter?.ID ?? null,
    defaultApprover: defaultApprover?.ID ?? "Unassigned",
    reimbursementPolicy: null,
    sendNotification: emailStatus !== "undeliverable",
    cardLimit: primaryCard?.limit?.toString() || null,
    primaryCard,
    isCreditProgram,
    formType: "edit",
    travelArrangerOfInfo,
    insightsViewerOfCostCenters:
      insightsViewerOf === null ? null : insightsViewerOf?.map((cc) => cc.ID ?? cc),
    billing: billingAddress,
    toggles,
    office: null,
    partnerField: "spotnana",
    editorRoles: [RoleCode.FM],
  };

  return shouldStringify ? JSON.stringify(preparedUser) : preparedUser;
};

const getUserFormMock = (user, toggles) => ({
  fields: userFormFieldsMock,
  _user: getUserVariables(user, toggles),
  __typename: "UserForm",
});

const getUserSuccessMock = (user, toggles) => [
  {
    request: {
      query: GET_USER_ROLES_ADDRESS,
      variables: {},
    },
    result: {
      data: {
        users: {
          items: [
            {
              ID: austin.ID,
              fullName: austin.fullName,
              emailAddress: austin.emailAddress,
              archived: austin.archived,
              roles: austin.roles,
              __typename: "User",
            },
            {
              ID: buckaroo.ID,
              fullName: buckaroo.fullName,
              emailAddress: buckaroo.emailAddress,
              archived: buckaroo.archived,
              roles: buckaroo.roles,
              __typename: "User",
            },
            {
              ID: carmen.ID,
              fullName: carmen.fullName,
              emailAddress: carmen.emailAddress,
              archived: carmen.archived,
              roles: carmen.roles,
              __typename: "User",
            },
            {
              ID: support.ID,
              fullName: support.fullName,
              emailAddress: support.emailAddress,
              archived: support.archived,
              roles: support.roles,
              __typename: "User",
            },
            {
              ID: carson.ID,
              fullName: carson.fullName,
              emailAddress: carson.emailAddress,
              archived: carson.archived,
              roles: carson.roles,
              __typename: "User",
            },
          ],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "b4",
            pages: 1,
            totalItems: userItems.length,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
  {
    request: {
      query: GET_USER_EDIT_PAGE_CONTEXT,
      variables: {
        userId: user.ID,
        orgID: authUserMock.organization.ID,
        withTravelPolicies: true,
        showcarditems: true,
        tmc: "spotnana",
        withOffices: true,
      },
    },
    result: {
      data: {
        user,
        costCenters: costCentersMock,
        travelPolicies: travelPoliciesMock,
        offices: [{ id: "officeID", name: "officeName", __typename: "TmcReference" }],
      },
    },
  },
  {
    request: {
      query: GET_USER_FORM,
      variables: {
        user: getUserVariables(user, toggles),
      },
    },
    result: {
      data: { userForm: getUserFormMock(user, toggles) },
    },
  },
];

const getSuccessMock = (user, toggles) => getUserSuccessMock(user, toggles);

const updateUserSuccessMock = (user) => [
  {
    request: {
      query: UPDATE_USER,
      variables: {
        id: user.ID,
        input: {
          defaultApprover: {
            ID: austin.ID,
            ruleID: user.defaultApprover.ruleID,
          },
        },
      },
    },
    result: {
      data: {
        ...user,
        defaultApprover: {
          ...user.defaultApprover,
          ID: austin.ID,
          name: austin.fullName,
        },
      },
    },
  },
  {
    request: {
      query: GET_USER_FORM,
      variables: {
        user: getUserVariables({
          ...user,
          defaultApprover: {
            ...user.defaultApprover,
            ID: austin.ID,
            name: austin.fullName,
          },
          office: null,
        }),
      },
    },
    result: {
      data: { userForm: getUserFormMock(user) },
    },
  },
];

const updateUserErrorMock = (user) => [
  {
    request: {
      query: gql`
        mutation updateUser($id: ID!, $input: UpdateUserInput!) {
          updateUser(id: $id, input: $input) {
            ID
            billingAddress {
              ...AddressFragment
              __typename
            }
            costCenters {
              ID
              name
              __typename
            }
            defaultApprover {
              ID
              name
              ruleID
              __typename
            }
            reimbursementPolicy
            defaultCostCenter {
              ID
              name
              __typename
            }
            delegateOf {
              ID
              firstName
              lastName
              __typename
            }
            travelArrangerOf {
              ID
              firstName
              lastName
              __typename
            }
            travelArrangerOfInfo {
              scope
              userType
              costCenters {
                ID
                name
                __typename
              }
              users {
                ID
                firstName
                lastName
                __typename
              }
              __typename
            }
            firstName
            lastName
            fullName
            employeeID
            roles
            flags
            emailStatus
            undeliverableReason
            insightsViewerOf {
              costCenters {
                ID
                name
                __typename
              }
              __typename
            }
            cardItems {
              ...CardFragment
              __typename
            }
            __typename
          }
        }

        fragment CardFragment on Card {
          ID
          displayLabel
          limit
          last4
          cardReferenceID
          cardProgramInstanceID
          reissued {
            reasonCode
            __typename
          }
          firstName
          lastName
          balance
          expirationYYMM
          cardBehavior
          cardFormat
          cardholderID
          isProvisioning
          isPendingClose
          isActive
          isAdminLocked
          cardholder {
            firstName
            lastName
            __typename
          }
          statusCode
          statusLabel
          typeLabel
          scheduledEvents
          cardInfo {
            ...CardInfoFragment
            __typename
          }
          __typename
        }

        fragment CardInfoFragment on CardInfo {
          ID
          activeState
          isLocked
          isClosed
          isRequested
          canUnlock
          __typename
        }

        fragment AddressFragment on Address {
          address
          address2
          city
          country
          postalCode
          state
          isVerified
          isChanged
          timestamp
          __typename
        }
      `,
      variables: {
        id: "5d6857a9f8f41f0e059dd49d",
        input: {
          billingAddress: {
            address: "123 E Gray St.",
            address2: "Unit",
            city: "Citiopolis",
            state: "IL",
            postalCode: "12343",
            country: "USA",
          },
          firstName: "Carson",
          lastName: "Robinson",
          emailAddress: "multientity@domain.domain",
          employeeID: null,
          roles: [RoleCode.SP],
          card: null,
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "fdfa5806-b551-43a1-bcde-2b33a72a9436",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          emailStatus: "deliverable",
          addEmailStatus: false,
          insightsViewerOf: null,
          defaultApprover: {
            ID: null,
            ruleID: null,
          },
          defaultApproverSchedule: null,
          loginRestricted: false,
        },
      },
    },
    result: {
      errors: [
        {
          message: "A user with this email address already exists.",
        },
      ],
    },
  },
  {
    request: {
      query: GET_USER_FORM,
      variables: {
        user: getUserVariables({
          ...user,
          defaultApprover: {
            ...user.defaultApprover,
            ID: austin.ID,
            name: austin.fullName,
          },
          office: null,
        }),
      },
    },
    result: {
      data: { userForm: getUserFormMock(user) },
    },
  },
];

const getDeactivatedUserSuccessMock = (user) => [
  {
    request: {
      query: DEACTIVATE_USER,
      variables: { id: user.ID },
    },
    result: {
      data: {
        deactivateUser: {
          ID: user.ID,
          archived: true,
          __typename: "User",
        },
      },
    },
  },
];

const getCardsMock = (user) => [
  {
    request: {
      query: GET_CARD_IDS,
      variables: { userID: user.ID },
    },
    result: {
      data: {
        cards: {
          items: [],
          __typename: "Cards",
        },
      },
    },
  },
];

const getCardRequestsMock = (user) => [
  {
    request: {
      query: GET_CARD_REQUEST_IDS,
      variables: { userID: user.ID },
    },
    result: {
      data: {
        cardRequestSearch: [],
      },
    },
  },
];

const getMultiEntityUserOrgsSuccessMock = (email) => [
  {
    request: {
      query: GET_USER_ORGS,
      variables: { loginID: email },
    },
    result: {
      data: {
        userOrgs: [
          {
            userID: "Multi Entity Mock User ID",
            orgID: "Multi Entity Mock Org ID",
            orgName: "Multi Entity",
            __typename: "UserOrg",
          },
        ],
      },
    },
  },
];

const queryClient = new QueryClient({});

const TestComponent = ({ mocks, authUser = authUserMock, user = carson, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
    <AuthUserContext.Provider value={authUser}>
      <QueryClientProvider client={queryClient}>
        <UserEditPage match={{ params: { id: user.ID } }} {...rest} />
        <Notifier />
      </QueryClientProvider>
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("UserEditPage component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeQuery({
      query: GET_ME,
      data: {
        me: {
          ...carson,
          billingAddress: {
            ...carson.billingAddress,
            address1: null,
          },
          loginID: null,
          toggles: [],
          flags: [],
          fraudEnrolled: null,
          organization: {
            ...authUserMock.organization,
            name: null,
            timeZone: null,
            createdOn: null,
            partnerFields: null,
            shippingAddress: null,
            __typename: "Organization",
          },
          __typename: "User",
        },
        costCenters: costCentersMock,
        expenseTypes: [],
      },
    });
  });

  it("should display the page without crashing", async () => {
    const { getByText } = render(<TestComponent mocks={getSuccessMock(carson)} />);
    await waitFor(() => {
      expect(getByText("Edit user")).toBeInTheDocument();
    });
  });

  it.skip("should show validation error if email address is already in use", async () => {
    const multiEntityEmail = "multientity@domain.domain";
    const toggles = [featureFlags.MULTI_ENTITY];

    const { findByLabelText, findByText, getByTestId } = render(
      <TestComponent
        authUser={{ ...authUserMock, toggles }}
        mocks={[
          ...getSuccessMock(carson, toggles),
          ...updateUserErrorMock(carson),
          {
            request: {
              query: GET_USER_ORGS,
              variables: { loginID: multiEntityEmail },
            },
            result: {
              data: {
                userOrgs: [],
              },
            },
          },
          ,
        ]}
      />,
    );

    const email = await findByLabelText("Email");
    fireEvent.change(email, { target: { value: multiEntityEmail } });

    fireEvent.click(getByTestId("edit-user-btn"));
    expect(await findByText("A user with this email address already exists.")).toBeInTheDocument();
  });

  it("should show validation error if first and last name exceeds character limits", async () => {
    const { findByLabelText, getByText } = render(<TestComponent mocks={getSuccessMock(carson)} />);

    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");

    fireEvent.change(firstName, {
      target: {
        value: "LongFirstNameExceedsss",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "LongLastNameExceedsss",
      },
    });

    expect(getByText("First name cannot be longer than 15 characters.")).toBeInTheDocument();

    expect(getByText("Last name cannot be longer than 20 characters.")).toBeInTheDocument();
  });

  it("should show validation error for invalid characters in the first and last name fields", async () => {
    const { findByLabelText, queryAllByText } = render(
      <TestComponent mocks={getSuccessMock(carson)} />,
    );

    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");

    fireEvent.change(firstName, {
      target: {
        value: "Æmon",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "Târgàryeñ",
      },
    });

    expect(queryAllByText("Please do not use numbers or special characters.")).toHaveLength(2);
  });

  it("should show validation error if state is not using 2-character abbreviation", async () => {
    const { getByText, findByLabelText } = render(
      <TestComponent
        mocks={getSuccessMock(carson)}
        authUser={{
          ...authUserMock,
          organization: {
            ID: "123",
            cardPrograms: [
              {
                ID: "XX123|YY2Y2",
                name: "Comdata Credit",
                active: true,
                issueCards: true,
                __typename: "CardProgram",
              },
            ],
            partnerFields: {
              spotnana: {
                ID: "1",
              },
            },
            shippingAddress: {
              address1: "855 106th Ave NE",
              city: "BELLEVUE",
              country: "USA",
              postalCode: "98004",
              state: "WA",
            },
          },
        }}
      />,
    );

    const state = await findByLabelText("State");
    expect(state).toBeInTheDocument();

    fireEvent.change(state, {
      target: {
        value: "Washington",
      },
    });

    expect(getByText("Must use state abbreviation (2 characters)")).toBeInTheDocument();
  });

  it("should disable Insights viewer role if FM role is checked", async () => {
    const { findByTestId } = render(
      <TestComponent
        mocks={[
          ...getSuccessMock(carson),
          ...getSuccessMock({
            ...carson,
            roles: [RoleCode.SP, RoleCode.FM],
          }),
        ]}
      />,
    );

    const isFM = await findByTestId("isFM-cb");
    fireEvent.click(isFM);
    const hasInsightsAccess = await findByTestId("hasInsightsAccess-cb");
    expect(hasInsightsAccess).toBeDisabled();
    expect(hasInsightsAccess.value).toBe("");
  });

  it("should make Insights cost centers field required if Insights Viewer role is selected", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...getSuccessMock(carson),
          ...getSuccessMock({
            ...carson,
            roles: [RoleCode.SP, RoleCode.insightsViewer],
            insightsViewerOfCostCenters: null,
          }),
        ]}
      />,
    );

    const hasInsightsAccess = await findByTestId("hasInsightsAccess-cb");
    fireEvent.click(hasInsightsAccess);
    fireEvent.click(await findByTestId("edit-user-btn"));
    expect(
      await findByText("Select at least one cost center for Insights access."),
    ).toBeInTheDocument();
  });

  it("should hide Insights cost centers field if Insights Viewer role is not selected", async () => {
    const { queryByText } = render(<TestComponent mocks={getSuccessMock(carson)} />);
    await waitFor(() => {
      expect(
        queryByText("Select at least one cost center for Insights access."),
      ).not.toBeInTheDocument();
    });
  });

  it("should make delegatees field required if delegate role is selected", async () => {
    const mockedUser = mergeWith(
      getUserVariables(carson),
      {
        roles: [RoleCode.SP, RoleCode.expenseDelegate],
        delegateOf: null,
      },
      (originalValue, newValue) => {
        if (Array.isArray(originalValue) && Array.isArray(newValue)) {
          return newValue;
        }
        return originalValue;
      },
    );

    const userCarsonSuccessMockExpenseDelegate = {
      request: {
        query: GET_USER_FORM,
        variables: {
          user: mockedUser,
        },
      },
      result: {
        data: {
          userForm: getUserFormMock(mockedUser),
        },
      },
    };

    const { findByTestId, findByText } = render(
      <TestComponent mocks={[...getSuccessMock(carson), userCarsonSuccessMockExpenseDelegate]} />,
    );

    const isDelegate = await findByTestId("isDelegate-cb");
    fireEvent.click(isDelegate);
    fireEvent.click(await findByTestId("edit-user-btn"));
    expect(await findByText("Select at least one user as a delegate.")).toBeInTheDocument();
  });

  it("should hide delegatees field if delegate role is not selected", async () => {
    const { queryByText } = render(<TestComponent mocks={getSuccessMock(carson)} />);
    await waitFor(() => {
      expect(queryByText("Select at least one user as a delegate.")).not.toBeInTheDocument();
    });
  });

  it("should display help message for the delegate role", async () => {
    const mockedUser = mergeWith(
      getUserVariables(carson),
      {
        roles: [RoleCode.SP, RoleCode.expenseDelegate],
        delegateOf: null,
      },
      (originalValue, newValue) => {
        if (Array.isArray(originalValue) && Array.isArray(newValue)) {
          return newValue;
        }
        return originalValue;
      },
    );
    const userCarsonSuccessMockExpenseDelegate = {
      request: {
        query: GET_USER_FORM,
        variables: {
          user: mockedUser,
        },
      },
      result: {
        data: { userForm: getUserFormMock(mockedUser) },
      },
    };
    const { findByText, findByTestId } = render(
      <TestComponent mocks={[...getSuccessMock(carson), userCarsonSuccessMockExpenseDelegate]} />,
    );

    const isDelegate = await findByTestId("isDelegate-cb");
    fireEvent.click(isDelegate);
    fireEvent.mouseOver(await findByTestId("delegate-help-message"));
    expect(await findByText(/delegate permissions allow users/i)).toBeInTheDocument();
  });

  it("should display default approver field", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={getSuccessMock({
          ...carson,
          defaultApprover: {
            ID: "5c4144e1d95b0a76768b8e59",
            name: "Buckaroo Banzai (approver)",
            ruleID: "1",
            __typename: "Approver",
          },
        })}
        user={carson}
        authUser={{
          ...authUserMock,
        }}
      />,
    );
    expect(await findByText(/default approver/i)).toBeInTheDocument();
  });

  it("should set default approver field", async () => {
    const user = {
      ...carson,
      defaultApprover: {
        ID: "5c4144e1d95b0a76768b8e59",
        name: "Buckaroo Banzai (approver)",
        ruleID: "1",
        __typename: "Approver",
      },
    };
    const { findByText, findByTitle, findByLabelText } = render(
      <TestComponent
        mocks={[...getSuccessMock(user), ...updateUserSuccessMock(user)]}
        user={user}
        authUser={{
          ...authUserMock,
        }}
      />,
    );

    const input = await findByLabelText("Default approver");
    fireEvent.click(input);
    const option = await findByTitle(austin.fullName);
    fireEvent.click(option);
    const saveBtn = await findByText("Save");
    expect(saveBtn).toBeInTheDocument();
    fireEvent.click(saveBtn);
    await waitFor(() => {
      const hasDefaultApproverValChanged = JSON.stringify(input.innerHTML).includes(
        austin.fullName,
      );
      expect(hasDefaultApproverValChanged).toBe(true);
    });
  });

  it("should not deactivate himself", async () => {
    const { findByTestId } = render(
      <TestComponent
        mocks={getSuccessMock(carson)}
        user={carson}
        authUser={{ ...authUserMock, ID: carson.ID }}
      />,
    );

    const deactivateUserBtn = await findByTestId("deactivate-user-btn");
    expect(deactivateUserBtn).toBeDisabled();
  });

  it("should deactivate user successfully", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByTestId, findByText, queryByText, getByText } = render(
      <TestComponent
        mocks={[
          ...getUserSuccessMock(carson),
          ...getDeactivatedUserSuccessMock(carson),
          ...getCardsMock(carson),
          ...getCardRequestsMock(carson),
        ]}
        authUser={authUserMock}
        user={carson}
        history={history}
      />,
    );

    await wait();

    const modalHeading = `Deactivate ${carson.fullName}?`;
    const modalBody =
      "All cards associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.";

    const openModal = async () => {
      const deactivateUserBtn = await findByTestId(`deactivate-user-btn`);
      fireEvent.click(deactivateUserBtn);

      expect(await findByText(modalHeading)).toBeInTheDocument();
    };

    const checkClosedModal = () => {
      expect(queryByText(modalHeading)).not.toBeInTheDocument();
      expect(queryByText(modalBody)).not.toBeInTheDocument();
    };

    checkClosedModal();
    await openModal();

    // Cancel button
    const cancelButton = await findByText("Cancel");
    fireEvent.click(cancelButton);

    checkClosedModal();
    await openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(getByText("User deactivated")).toBeInTheDocument();
    });

    expect(await findByText(`The user has been deactivated successfully.`)).toBeInTheDocument();

    const route = history.location.pathname.includes("users")
      ? Routes.USERS
      : Routes.GUEST_TRAVELERS;

    expect(history.replace).toHaveBeenCalledWith(route);
  });

  it("should notify the user on user deactivate failure", async () => {
    const deactivateUserFailureMock = {
      request: {
        query: DEACTIVATE_USER,
        variables: { id: carson.ID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText, getByTestId, findByTestId } = render(
      <TestComponent
        mocks={[
          ...getUserSuccessMock(carson),
          deactivateUserFailureMock,
          ...getCardsMock(carson),
          ...getCardRequestsMock(carson),
        ]}
        authUser={authUserMock}
        user={carson}
      />,
    );

    await wait();

    const modalHeading = `Deactivate ${carson.fullName}?`;
    const openModal = async () => {
      const deactivateUserBtn = await findByTestId(`deactivate-user-btn`);
      fireEvent.click(deactivateUserBtn);

      expect(getByText(modalHeading)).toBeInTheDocument();
    };

    await openModal();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(getByText("User could not be deactivated")).toBeInTheDocument();
    });

    expect(
      getByText(
        "Some cards cannot be closed at this time. Please close them manually before trying again.",
      ),
    ).toBeInTheDocument();
  });

  it("travelManager role should be present if toggle is ON", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={getSuccessMock(carson, [featureFlags.USER_TRAVEL])}
      />,
    );

    expect(await findByText("Travel manager")).toBeInTheDocument();
    expect(await findByTestId("isTM-cb")).toBeInTheDocument();
  });

  it("travelManager role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getSuccessMock(carson)} />);
    await wait();
    const tm = queryByTestId("isTM-cb");
    expect(tm).not.toBeInTheDocument();
  });

  it("travel arranger role should be present if toggle is ON", async () => {
    const { findByText } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={getSuccessMock(carson, [featureFlags.USER_TRAVEL])}
      />,
    );

    expect(await findByText("Travel arranger")).toBeInTheDocument();
  });

  it("travel arranger role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getSuccessMock(carson)} />);
    await wait();
    const tm = queryByTestId("isTravelArranger-cb");
    expect(tm).not.toBeInTheDocument();
  });

  it("should make TAs field required if travel arranger role is selected", async () => {
    const mockedUser = mergeWith(
      getUserVariables(carson),
      {
        roles: [RoleCode.SP, RoleCode.travelArranger],
        travelArrangerOf: null,
      },
      (originalValue, newValue) => {
        if (Array.isArray(originalValue) && Array.isArray(newValue)) {
          return newValue;
        }
        return originalValue;
      },
    );
    const userCarsonSuccessMockTravelArranger = {
      request: {
        query: GET_USER_FORM,
        variables: {
          user: {
            ...mockedUser,
            toggles: [featureFlags.USER_TRAVEL],
          },
        },
      },
      result: {
        data: { userForm: getUserFormMock(mockedUser) },
      },
    };
    const { findByTestId, findByText } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={[
          ...getSuccessMock(carson, [featureFlags.USER_TRAVEL]),
          userCarsonSuccessMockTravelArranger,
        ]}
      />,
    );

    const isTravelArranger = await findByTestId("isTravelArranger-cb");
    fireEvent.click(isTravelArranger);
    fireEvent.click(await findByTestId("edit-user-btn"));
    expect(await findByText("Select at least one user as a travel arranger.")).toBeInTheDocument();
  });

  it("should hide TAs field if travel arranger role is not selected", async () => {
    const { queryByText } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={getSuccessMock(carson, [featureFlags.USER_TRAVEL])}
      />,
    );
    await wait();

    expect(queryByText("Select at least one user as a travel arranger.")).not.toBeInTheDocument();
  });

  it("traveler checkbox should not be shown if TRAVELER featureFlag absent", async () => {
    const { queryByTestId } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={getSuccessMock(carson, [featureFlags.USER_TRAVEL])}
      />,
    );
    await wait();
    const travelerCheckbox = queryByTestId("isTraveler-cb");
    expect(travelerCheckbox).not.toBeInTheDocument();
  });

  it("traveler checkbox should be shown if TRAVELER featureFlag exist", async () => {
    const authUserMockWithTripsToggle = {
      ...authUserMockWithToggles,
      toggles: [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
    };
    const { findByTestId } = render(
      <TestComponent
        authUser={authUserMockWithTripsToggle}
        mocks={getSuccessMock(carson, [featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
      />,
    );

    const travelerCheckbox = await findByTestId("isTraveler-cb");
    expect(travelerCheckbox).toBeInTheDocument();
  });

  // TODO: will be fixed in https://centerid.atlassian.net/browse/CV3-21211 !!!

  it("traveler checkbox should be checked if click on Traveler role", async () => {
    const authUserMockWithTripsToggle = {
      ...authUserMockWithToggles,
      toggles: [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
    };
    const { findByTestId } = render(
      <TestComponent
        authUser={authUserMockWithTripsToggle}
        mocks={[
          ...getSuccessMock(carson, [featureFlags.USER_TRAVEL, featureFlags.TRAVELER]),
          ...getSuccessMock(
            {
              ...carson,
              roles: [RoleCode.SP, RoleCode.traveler],
            },
            [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
          ),
        ]}
      />,
    );

    const isTravelerCheckbox = await findByTestId("isTraveler-cb");
    expect(isTravelerCheckbox).not.toBeChecked();
    fireEvent.click(isTravelerCheckbox);

    const isTravelerCheckedCheckbox = await findByTestId("isTraveler-cb");
    expect(isTravelerCheckedCheckbox).toBeChecked();
  });

  it("the travel manager checkbox will be disabled, if the travel arranger checkbox is selected", async () => {
    const mockedUser = mergeWith(
      getUserVariables(carson),
      {
        roles: [RoleCode.SP, RoleCode.travelArranger],
        travelArrangerOf: null,
      },
      (originalValue, newValue) => {
        if (Array.isArray(originalValue) && Array.isArray(newValue)) {
          return newValue;
        }
        return originalValue;
      },
    );
    const userCarsonSuccessMockTravelArranger = {
      request: {
        query: GET_USER_FORM,
        variables: {
          user: {
            ...mockedUser,
            toggles: [featureFlags.USER_TRAVEL],
          },
        },
      },
      result: {
        data: { userForm: getUserFormMock(mockedUser) },
      },
    };
    const { findByTestId } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={[
          ...getSuccessMock(carson, [featureFlags.USER_TRAVEL]),
          userCarsonSuccessMockTravelArranger,
        ]}
      />,
    );

    const isTravelArranger = await findByTestId("isTravelArranger-cb");
    fireEvent.click(isTravelArranger);
    const isTravelManager = await findByTestId("isTM-cb");
    expect(isTravelManager).toBeDisabled();
  });

  it("the travel arranger checkbox will be disabled, if the travel manager checkbox is selected", async () => {
    const mockedUser = mergeWith(
      getUserVariables(carson),
      {
        roles: [RoleCode.SP, RoleCode.TM],
      },
      (originalValue, newValue) => {
        if (Array.isArray(originalValue) && Array.isArray(newValue)) {
          return newValue;
        }
        return originalValue;
      },
    );
    const userCarsonSuccessMockTravelArranger = {
      request: {
        query: GET_USER_FORM,
        variables: {
          user: {
            ...mockedUser,
            toggles: [featureFlags.USER_TRAVEL],
          },
        },
      },
      result: {
        data: { userForm: getUserFormMock(mockedUser) },
      },
    };
    const { findByTestId } = render(
      <TestComponent
        authUser={authUserMockWithToggles}
        mocks={[
          ...getSuccessMock(carson, [featureFlags.USER_TRAVEL]),
          userCarsonSuccessMockTravelArranger,
        ]}
      />,
    );

    const isTravelManager = await findByTestId("isTM-cb");
    fireEvent.click(isTravelManager);
    const isTravelArranger = await findByTestId("isTravelArranger-cb");
    expect(isTravelArranger).toBeDisabled();
  });

  // Multi Entity tests
  it("should render confirmation modal when email already exists in another org", async () => {
    const multiEntityEmail = "multientity@domain.domain";
    const toggles = [featureFlags.MULTI_ENTITY];

    const { findByLabelText, findByText, getByText, getByTestId } = render(
      <TestComponent
        authUser={{ ...authUserMock, toggles }}
        mocks={[
          ...getSuccessMock(carson, toggles),
          ...getMultiEntityUserOrgsSuccessMock(multiEntityEmail),
        ]}
      />,
    );

    const email = await findByLabelText("Email");

    fireEvent.change(email, { target: { value: multiEntityEmail } });

    fireEvent.click(getByTestId("edit-user-btn"));

    const modalTitle = await findByText(
      `Are you sure you want to update this user's email to ${multiEntityEmail}?`,
    );

    const modalText = getByText(
      `This email is already associated with a user in another organization. By updating this user's email they will no longer have access to Center using '${carson.emailAddress}'. The updated email will be used for logging in to all organizations.`,
    );

    expect(modalTitle).toBeInTheDocument();
    expect(modalText).toBeInTheDocument();
  });
});
