import { useMemo } from "react";
import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, wait } from "@testing-library/react";
import gql from "graphql-tag";

import { RoleCode } from "@core/access-checker";

import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userTypeEnum } from "../../../components/DynamicForm/CardField";
import {
  GET_ME,
  GET_USER_FORM,
  GET_USER_ORGS,
  GET_USER_ROLES_ADDRESS,
} from "../../../services/graphql/queries";
import localResolver from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import UserCreatePage, { GET_PAGE_CONTEXT } from "../index";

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

const userMock = {
  ID: "5d6857a9f8f41f0e059dd49d",
  firstName: "Carson",
  lastName: "Robinson",
  fullName: "Carson Robinson",
  reimbursementPolicy: "indirect",
  avatarBackgroundColor: null,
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
  roles: [RoleCode.SP, RoleCode.expenseDelegate],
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
  cardItems: [],
  insightsViewerOf: null,
  delegateOf: null,
  travelArrangerOf: null,
  travelPolicies: null,
  travelArrangerOfInfo: null,
  defaultApprover: null,
  defaultApproverSchedule: null,
  __typename: "User",
};

const authUserMock = {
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

const userFormFieldsMock = [
  {
    ID: null,
    readOnly: false,
    property: null,
    valueType: null,
    isRequired: null,
    name: "Personal",
    isVisible: true,
    isEnabled: true,
    uiType: "section",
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
        isRequired: false,
        isEnabled: true,
        readOnly: false,
        uiType: "input-dropdown-field",
        valueType: "string",
        name: "Default approver",
        fields: null,
        _values: "[]",
        _options: JSON.stringify({
          optionValue: "fullName",
        }),
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _defaultValue: null,
        _decorator: null,
        _validationRules: null,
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
    readOnly: false,
    property: null,
    valueType: null,
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    uiType: "section",
    name: "CenterCard",
    fields: [
      {
        ID: null,
        property: "issueCard",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: false,
        uiType: "issue-card-field",
        valueType: "object",
        name: "Issue card",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _values: "[]",
        _defaultValue: true,
        _options: null,
        _decorator: null,
        __typename: "DynamicFormField",
      },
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

const initialEntityMock = {
  formType: "create",
  billing: {},
  roles: [RoleCode.SP],
  creatorType: RoleCode.FM,
  creatorRoles: [RoleCode.FM],
  creatorPermissions: [],
  userType: userTypeEnum.user,
  partnerField: "spotnana",
  issueCardSectionToggle: true,
  disableCardSection: false,
};

const userFormMock = {
  fields: userFormFieldsMock,
  _user: JSON.stringify({
    ...initialEntityMock,
  }),
  __typename: "UserForm",
};

const getUserSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: {
        orgID: "123",
        withTravelPolicies: true,
        tmc: "spotnana",
        withOffices: true,
      },
    },
    result: {
      data: {
        user: userMock,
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
        user: initialEntityMock,
      },
    },
    result: {
      data: { userForm: userFormMock },
    },
  },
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
              ID: "5222d6857a9f8f41f0e059dd49d",
              fullName: "Carson RobinsonTest",
              archived: false,
              emailAddress: "Carson.Robinson22@v3test.domain",
              roles: [RoleCode.SP],
              __typename: "User",
            },
          ],
          pagination: {
            next: "next",
            offset: "offset",
            pages: 1,
            previousOffset: null,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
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

const userFormMockWithToggles = (toggles = []) => ({
  request: {
    query: GET_USER_FORM,
    variables: {
      user: {
        ...initialEntityMock,
        toggles: [featureFlags.USER_TRAVEL, ...toggles],
      },
    },
  },
  result: {
    data: {
      userForm: {
        ...userFormMock,
        _user: JSON.stringify({
          ...initialEntityMock,
          toggles: [featureFlags.USER_TRAVEL, ...toggles],
        }),
      },
    },
  },
});

const TestComponent = ({ mocks, ...rest }) => {
  const ctxValue = useMemo(
    () => ({
      organization: { ID: "123", partnerFields: { spotnana: { ID: "1" } } },
      roles: [RoleCode.FM],
      permissions: [],
    }),
    [],
  );
  return (
    <MockedProvider mocks={mocks} resolvers={localResolver.resolvers} cache={mockCache}>
      <QueryClientProvider client={new QueryClient()}>
        <AuthUserContext.Provider value={ctxValue}>
          <UserCreatePage {...rest} />
        </AuthUserContext.Provider>
      </QueryClientProvider>
    </MockedProvider>
  );
};

const TestComponentWithToggle = ({ mocks, toggles = [], ...rest }) => {
  const ctxValue = useMemo(
    () => ({
      roles: [RoleCode.FM],
      organization: {
        ID: "123",
        currencyCode: "USD",
        partnerFields: { spotnana: { ID: "1" } },
      },
      toggles: [featureFlags.USER_TRAVEL, ...toggles],
      permissions: [],
    }),
    [toggles],
  );
  return (
    <MockedProvider mocks={mocks} resolvers={localResolver.resolvers} cache={mockCache}>
      <QueryClientProvider client={new QueryClient()}>
        <AuthUserContext.Provider value={ctxValue}>
          <UserCreatePage {...rest} />
        </AuthUserContext.Provider>
      </QueryClientProvider>
    </MockedProvider>
  );
};

describe("UserCreatePage component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeQuery({
      query: GET_ME,
      data: {
        me: {
          ...userMock,
          billingAddress: {
            ...userMock.billingAddress,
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
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={getUserSuccessMock} />);
    expect(await findByText("Create new user")).toBeInTheDocument();
  });

  it.skip("should show validation error if email address is already in use", async () => {
    const multiEntityEmail = "multientity@domain.domain";
    const toggles = [featureFlags.MULTI_ENTITY];

    const { findByLabelText, findByText, getByTestId } = render(
      <TestComponentWithToggle
        mocks={[
          ...getUserSuccessMock,
          userFormMockWithToggles(toggles),
          ...getMultiEntityUserOrgsSuccessMock(multiEntityEmail),
          ...updateUserErrorMock(userMock),
        ]}
        toggles={toggles}
      />,
    );

    const email = await findByLabelText("Email");
    fireEvent.change(email, { target: { value: multiEntityEmail } });

    fireEvent.click(getByTestId("create-new-user-btn"));
    expect(await findByText("A user with this email address already exists.")).toBeInTheDocument();
  });

  it("should show validation error if first and last name exceeds character limits", async () => {
    const { getByText, findByLabelText } = render(<TestComponent mocks={getUserSuccessMock} />);

    await wait();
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
      <TestComponent mocks={getUserSuccessMock} />,
    );

    await wait();
    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");

    fireEvent.change(firstName, {
      target: {
        value: "Jack &",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "Jill the 2nd",
      },
    });

    expect(queryAllByText("Please do not use numbers or special characters.")).toHaveLength(2);
  });

  it("should show validation error if state is not using 2-character abbreviation", async () => {
    const { getByText, findByLabelText } = render(<TestComponent mocks={getUserSuccessMock} />);

    await wait();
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
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.FM],
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.FM],
                insightsViewerOf: {},
              }),
              __typename: "UserForm",
            },
          },
        },
      },
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              insightsViewerOfCostCenters: null,
              roles: [RoleCode.SP, RoleCode.FM],
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                insightsViewerOfCostCenters: null,
                roles: [RoleCode.SP, RoleCode.FM],
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];

    const { findByTestId } = render(
      <TestComponent mocks={[...getUserSuccessMock, ...entityWithRolesMocks]} />,
    );
    await wait();

    const isFM = await findByTestId("isFM-cb");
    fireEvent.click(isFM);
    const hasInsightsAccess = await findByTestId("hasInsightsAccess-cb");
    expect(hasInsightsAccess).toBeDisabled();
    expect(hasInsightsAccess.value).toBe("");
  });

  it("should make Insights cost centers field required if Insights Viewer role is selected", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.insightsViewer],
              insightsViewerOfCostCenters: null,
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.insightsViewer],
                insightsViewerOfCostCenters: null,
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];

    const { findByTestId, findByText, findByLabelText } = render(
      <TestComponent mocks={[...getUserSuccessMock, ...entityWithRolesMocks]} />,
    );

    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");
    const email = await findByLabelText("Email");

    fireEvent.change(firstName, {
      target: {
        value: "Valid",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "Name",
      },
    });
    fireEvent.change(email, {
      target: {
        value: "email@domain.domain",
      },
    });

    const hasInsightsAccess = await findByTestId("hasInsightsAccess-cb");
    fireEvent.click(hasInsightsAccess);
    fireEvent.click(await findByTestId("create-new-user-btn"));
    expect(
      await findByText("Select at least one cost center for Insights access."),
    ).toBeInTheDocument();
  });

  it("should hide Insights cost centers field if Insights Viewer role is not selected", async () => {
    const { queryByText } = render(<TestComponent mocks={getUserSuccessMock} />);
    await wait();

    expect(
      queryByText("Select at least one cost center for Insights access."),
    ).not.toBeInTheDocument();
  });

  it("should make delegatees field required if delegate role is selected", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.expenseDelegate],
              delegateOf: null,
              insightsViewerOfCostCenters: undefined,
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.expenseDelegate],
                delegateOf: null,
                insightsViewerOfCostCenters: undefined,
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];
    const { findByTestId, getByText, findByLabelText } = render(
      <TestComponent mocks={[...getUserSuccessMock, ...entityWithRolesMocks]} />,
    );
    await wait();
    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");
    const email = await findByLabelText("Email");

    fireEvent.change(firstName, {
      target: {
        value: "Valid",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "Name",
      },
    });
    fireEvent.change(email, {
      target: {
        value: "email@domain.domain",
      },
    });
    const isDelegate = await findByTestId("isDelegate-cb");
    fireEvent.click(isDelegate);

    const saveButton = await findByTestId("create-new-user-btn");
    fireEvent.click(saveButton);

    expect(getByText("Select at least one user as a delegate.")).toBeInTheDocument();
  });

  it("should hide delegatees field if delegate role is not selected", async () => {
    const { queryByText } = render(<TestComponent mocks={getUserSuccessMock} />);
    await wait();

    expect(queryByText("Select at least one user as a delegate.")).not.toBeInTheDocument();
  });

  it("should display help message for the delegate role", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.expenseDelegate],
              delegateOf: null,
              insightsViewerOfCostCenters: undefined,
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.expenseDelegate],
                delegateOf: null,
                insightsViewerOfCostCenters: undefined,
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];
    const { findByText, findByTestId } = render(
      <TestComponent mocks={[...getUserSuccessMock, ...entityWithRolesMocks]} />,
    );
    await wait();
    const isDelegate = await findByTestId("isDelegate-cb");
    fireEvent.click(isDelegate);
    fireEvent.mouseOver(await findByTestId("delegate-help-message"));
    expect(await findByText(/delegate permissions allow users/i)).toBeInTheDocument();
  });

  it("travelManager role should be present if toggle is ON", async () => {
    const { findByText } = render(
      <TestComponentWithToggle mocks={[...getUserSuccessMock, userFormMockWithToggles()]} />,
    );

    expect(await findByText("Travel manager")).toBeInTheDocument();
  });

  it("travelManager role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getUserSuccessMock} />);
    await wait();
    const tm = queryByTestId("isTM-cb");
    expect(tm).not.toBeInTheDocument();
  });

  it("travel arranger role should be present if toggle is ON", async () => {
    const { findByText } = render(
      <TestComponentWithToggle mocks={[...getUserSuccessMock, userFormMockWithToggles()]} />,
    );

    expect(await findByText("Travel arranger")).toBeInTheDocument();
  });

  it("travel arranger role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getUserSuccessMock} />);
    await wait();
    const tm = queryByTestId("isTravelArranger-cb");
    expect(tm).not.toBeInTheDocument();
  });

  it("should make TAs field required if travel arranger role is selected", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.travelArranger],
              toggles: [featureFlags.USER_TRAVEL],
              travelArrangerOf: null,
              insightsViewerOfCostCenters: undefined,
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.travelArranger],
                toggles: [featureFlags.USER_TRAVEL],
                travelArrangerOf: null,
                insightsViewerOfCostCenters: undefined,
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];
    const { getByTestId, getByText, findByLabelText } = render(
      <TestComponentWithToggle
        mocks={[...getUserSuccessMock, ...entityWithRolesMocks, userFormMockWithToggles()]}
      />,
    );

    const firstName = await findByLabelText("First name");
    const lastName = await findByLabelText("Last name");
    const email = await findByLabelText("Email");

    fireEvent.change(firstName, {
      target: {
        value: "Valid",
      },
    });

    fireEvent.change(lastName, {
      target: {
        value: "Name",
      },
    });
    fireEvent.change(email, {
      target: {
        value: "email@domain.domain",
      },
    });
    const isTravelArranger = getByTestId("isTravelArranger-cb");
    fireEvent.click(isTravelArranger);

    const saveButton = getByTestId("create-new-user-btn");
    fireEvent.click(saveButton);

    expect(getByText("Select at least one user as a travel arranger.")).toBeInTheDocument();
  });

  it("should hide TAs field if travel arranger role is not selected", async () => {
    const { queryByText } = render(<TestComponentWithToggle mocks={getUserSuccessMock} />);
    await wait();

    expect(queryByText("Select at least one user as a travel arranger.")).not.toBeInTheDocument();
  });

  it("traveler checkbox should not be shown if TRAVELER featureFlag absent", async () => {
    const { queryByText } = render(<TestComponentWithToggle mocks={getUserSuccessMock} />);
    await wait();
    expect(queryByText("Traveler")).not.toBeInTheDocument();
  });

  it("traveler checkbox should be shown if TRAVELER featureFlag exist", async () => {
    const { findByText } = render(
      <TestComponentWithToggle
        mocks={[...getUserSuccessMock, userFormMockWithToggles([featureFlags.TRAVELER])]}
        toggles={[featureFlags.TRAVELER]}
      />,
    );

    expect(await findByText("Traveler")).toBeInTheDocument();
  });

  it("traveler checkbox should be checked if click on Traveler role", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: {
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.traveler],
              toggles: [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
            },
          },
        },
        result: {
          data: {
            userForm: {
              fields: userFormFieldsMock,
              _user: JSON.stringify({
                ...initialEntityMock,
                roles: [RoleCode.SP, RoleCode.traveler],
                toggles: [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
              }),
              __typename: "UserForm",
            },
          },
        },
      },
    ];
    const { findByTestId, getByTestId } = render(
      <TestComponentWithToggle
        mocks={[
          ...getUserSuccessMock,
          ...entityWithRolesMocks,
          userFormMockWithToggles([featureFlags.TRAVELER]),
        ]}
        toggles={[featureFlags.TRAVELER]}
      />,
    );

    const isTravelerCheckbox = await findByTestId("isTraveler-cb");
    expect(isTravelerCheckbox).not.toBeChecked();
    fireEvent.click(isTravelerCheckbox);

    const isTravelerCheckedCheckbox = getByTestId("isTraveler-cb");
    expect(isTravelerCheckedCheckbox).toBeChecked();
  });

  it("default approver field should be present", async () => {
    const entityWithRolesMocks = [
      {
        request: {
          query: GET_USER_FORM,
          variables: {
            user: JSON.stringify({
              ...initialEntityMock,
              roles: [RoleCode.SP, RoleCode.expenseDelegate],
            }),
          },
        },
        result: {
          data: {
            userForm: {
              _fields: JSON.stringify(userFormFieldsMock),
              __typename: "UserForm",
            },
          },
        },
      },
    ];
    const { findByText } = render(
      <TestComponent mocks={[...getUserSuccessMock, ...entityWithRolesMocks]} />,
    );
    await wait();
    expect(await findByText("Default approver")).toBeInTheDocument();
  });
});
