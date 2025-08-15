import { MockedProvider } from "@apollo/react-testing";
import { FronteggStoreProvider } from "@frontegg/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { cloneDeep, omit } from "lodash";
import { Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import UserInfoPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  GET_CARD_IDS,
  GET_CARD_REQUEST_IDS,
} from "../../../components/DeactivationUserModal/queries";
import { DEACTIVATE_USER } from "../../../services/graphql/mutations";
import {
  GET_ME,
  GET_USER_FORM,
  GET_USER_FULLNAMES,
  GET_USER_INFO,
  REACTIVATE_USER,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import * as Routes from "../../../utils/routes";

const authUserMock = {
  roles: [RoleCode.FM],
  organization: {
    ID: "123",
    currencyCode: "USD",
    partnerFields: {
      spotnana: { ID: "1" },
    },
  },
};

const authUserMockWithToggles = {
  organization: {
    ID: "123",
    currencyCode: "USD",
    partnerFields: { spotnana: { ID: "1" } },
  },
  toggles: [featureFlags.USER_TRAVEL, featureFlags.TRAVELER],
};

const userMock = {
  ID: "5d6857a9f8f41f0e059dd49d",
  fullName: "Carson Robinson",
  firstName: "Carson",
  lastName: "Robinson",
  fraudEnrolled: null,
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  emailAddress: "Carson.Robinson@v3test.domain",
  emailStatus: "deliverable",
  employeeID: null,
  archived: false,
  costCenters: [
    {
      ID: "fe056ad4-fef7-453e-aac3-caf679741174",
      name: "Engineering",
      __typename: "CostCenter",
    },
    {
      ID: "fdfa5806-b551-43a1-bcde-2b33a72a9436",
      name: "Sales",
      __typename: "CostCenter",
    },
  ],
  defaultApprover: {
    ID: "808-da-kine",
    name: "Israel Kamakawiwoʻole",
    ruleID: "da-rule",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  defaultCostCenter: {
    ID: "fe056ad4-fef7-453e-aac3-caf679741174",
    __typename: "CostCenter",
  },
  delegateOf: [
    {
      __typename: "Delegate",
      avatarURI: "https://i.pravatar.cc/64",
      firstName: "Edward",
      lastName: "Nolan",
      ID: "5d686264c4afd60e0b38fe7a",
    },
    {
      __typename: "Delegate",
      avatarURI: "https://i.pravatar.cc/64",
      firstName: "William",
      lastName: "Poole",
      ID: "5d6862f1671ea40d6e8e9304",
    },
    {
      __typename: "Delegate",
      avatarURI: "https://i.pravatar.cc/64",
      firstName: "Jake",
      lastName: "Spalding",
      ID: "5de976e98d13620e8623884c",
    },
  ],
  travelArrangerOf: [
    {
      __typename: "Delegate",
      avatarURI: "https://i.pravatar.cc/64",
      firstName: "Edward",
      lastName: "Nolan",
      ID: "5d686264c4afd60e0b38fe7a",
    },
    {
      __typename: "Delegate",
      avatarURI: "https://i.pravatar.cc/64",
      firstName: "Jake",
      lastName: "Spalding",
      ID: "5de976e98d13620e8623884c",
    },
  ],
  travelArrangerOfInfo: null,
  integrationInfo: {
    spotnana: {
      persona: "GUEST",
      __typename: "SpotnanaPersona",
    },
    __typename: "IntegrationInfo",
  },
  roles: [RoleCode.SP, RoleCode.expenseDelegate, RoleCode.travelArranger],
  phone: null,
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
  cardOrdering: null,
  insightsViewerOf: null,
  undeliverableReason: null,
  travelPolicies: null,
  loginRestricted: false,
  office: null,
  __typename: "User",
};

const userFormFieldsMock = [
  {
    ID: null,
    property: null,
    valueType: null,
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    readOnly: true,
    uiType: "section",
    name: "Personal",
    divider: "userInfoPageDivider",
    action: null,
    fields: [
      {
        ID: null,
        property: "fullName",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-text-field",
        valueType: "string",
        name: "Name",
        fields: null,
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
        property: "emailAddress",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-email-field",
        valueType: "string",
        name: "Email",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,

        fields: null,
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "emailStatus",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-switch",
        valueType: "string",
        name: "Email status",
        _defaultValue: "false",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,

        fields: null,
        _validationRules: null,
        _decorator: null,
        _options: null,
        _values: "[]",
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "phone",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-numerical-field",
        valueType: "string",
        name: "Mobile phone",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,

        fields: null,
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        properties: [
          "billingAddress.address",
          "billingAddress.address2",
          "billingAddress.city",
          "billingAddress.state",
          "billingAddress.postalCode",
        ],
        property: null,
        _delimiter: JSON.stringify([", ", "\n", ", ", " "]),
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: true,
        uiType: "concatenate-field",
        valueType: "string",
        name: "Address",
        divider: null,
        action: null,
        _tooltip: null,

        fields: null,
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
    ],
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
    property: null,
    valueType: null,
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    readOnly: true,
    uiType: "section",
    name: "Employee",
    divider: "userInfoPageDivider",
    fields: [
      {
        ID: null,
        property: "employeeID",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-text-field",
        valueType: "string",
        name: "Employee ID",
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _defaultValue: null,
        fields: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "costCenters",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-dropdown-field",
        valueType: "array",
        name: "Cost centers",
        divider: null,
        fields: null,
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
        property: "defaultApprover",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-dropdown-field",
        valueType: "string",
        name: "Default approver",
        divider: null,
        action: null,
        properties: null,
        fields: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
    ],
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
    property: null,
    valueType: null,
    name: "Permissions",
    isVisible: true,
    isRequired: false,
    isEnabled: true,
    readOnly: true,
    uiType: "section",
    fields: [
      {
        ID: null,
        name: "Roles",
        isVisible: true,
        isRequired: true,
        isEnabled: true,
        readOnly: true,
        uiType: "permission-field",
        valueType: "array",
        property: "roles",
        _values: JSON.stringify([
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
          },
          {
            ID: RoleCode.travelArranger,
            name: "Travel arranger for these users",
            childNode: {
              property: "travelArrangerOf",
            },
          },
          {
            ID: RoleCode.traveler,
            name: "Traveler",
          },
        ]),
        divider: null,
        action: null,
        properties: null,
        fields: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _defaultValue: null,
        _decorator: null,
        _options: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "sendWelcomeEmail",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: false,
        uiType: "button-field",
        valueType: "string",
        name: "Send welcome email",
        action: "handleSendWelcomeEmail",
        divider: null,
        properties: null,
        fields: null,
        _delimiter: null,
        _tooltip: null,
        _options: JSON.stringify({
          icon: "mail",
          size: "large",
        }),
        _validationRules: null,
        _defaultValue: null,
        _decorator: "sendWelcomeEmailStyle",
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

const getUserVariables = (mockUser, toggles = undefined, shouldStringify = false) => {
  const user = cloneDeep(mockUser);
  const capitalizeFirst = (s) => s[0].toUpperCase() + s.slice(1);

  // @client
  const delegateOf = user.delegateOf ?? [];
  if (delegateOf.length) {
    user.delegateOf = delegateOf.map((d) => ({
      ...d,
      fullName: `${d.firstName} ${d.lastName}`,
    }));
  }

  // @client
  const travelArrangerOf = user.travelArrangerOf ?? [];
  if (travelArrangerOf.length) {
    user.travelArrangerOf = travelArrangerOf.map((t) => ({
      ...t,
      fullName: `${t.firstName} ${t.lastName}`,
    }));
  }

  // add '(default)' to default CC
  const defaultCostCenterID = user.defaultCostCenter?.ID ?? null;
  const userCC = user.costCenters ?? [];
  if (userCC.length) {
    user.costCenters = userCC.map((cc) => ({
      ...cc,
      name: `${cc.name}${cc.ID === defaultCostCenterID ? " (default)" : ""}`,
    }));
  }

  const preparedUser = {
    ...omit(
      user,
      "insightsViewerOf",
      "billingAddress",
      "integrationInfo",
      "cardOrdering",
      "defaultApproverSchedule",
    ),
    delegateOf: (user.delegateOf ?? [])?.map(({ fullName: name }) => name)?.join(", "),
    travelArrangerOf: (user.travelArrangerOf ?? [])?.map(({ fullName: name }) => name)?.join(", "),
    costCenters: (user.costCenters ?? [])?.map(({ name }) => name)?.join(", "),
    defaultCostCenter: user.defaultCostCenter?.ID ?? null,
    defaultApprover: user.defaultApprover?.name || "No approver selected",
    reimbursementPolicy: null,
    sendNotification: user.emailStatus !== "undeliverable",
    emailStatus: capitalizeFirst(user.emailStatus),
    formType: "details",
    spotnanaPersonaType: user.integrationInfo?.spotnana?.persona,
    insightsViewerOfCostCenters: (user.insightsViewerOf?.costCenters ?? [])
      .map(({ name }) => name)
      .join(", "),
    billing: user.billingAddress,
    toggles,
    office: null,
    partnerField: "spotnana",
    userType: "user",
  };

  return shouldStringify ? JSON.stringify(preparedUser) : preparedUser;
};

const getUserFormMock = (user, toggles) => ({
  fields: userFormFieldsMock,
  _user: getUserVariables(user, toggles, true),
  __typename: "UserForm",
});

const getUserMock = (user, toggles) => [
  {
    request: {
      query: GET_USER_INFO,
      variables: {
        id: user.ID,
        orgID: authUserMock.organization.ID,
        withTravelPolicies: true,
        showcarditems: true,
        withCardholderID: false,
        tmc: "spotnana",
        withOffices: true,
      },
    },
    result: {
      data: {
        user,
        users: null,
        costCenters: cloneDeep(user.costCenters),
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

const getUserSuccessMock = (toggles) => getUserMock(userMock, toggles);

const getUserSuccessMockNoDefaultApprover = (toggles) =>
  getUserMock(
    {
      ...userMock,
      defaultApprover: null,
    },
    toggles,
  );

const getUserSuccessMockTM = (toggles) =>
  getUserMock(
    {
      ...userMock,
      roles: [RoleCode.SP, RoleCode.TM],
    },
    toggles,
  );

const getUserSuccessMockFM = (toggles) =>
  getUserMock(
    {
      ...userMock,
      roles: [RoleCode.SP, RoleCode.FM],
    },
    toggles,
  );

const getUserSuccessMockTraveler = (toggles) =>
  getUserMock(
    {
      ...userMock,
      roles: [RoleCode.SP, RoleCode.traveler],
    },
    toggles,
  );

const getUserSuccessMockInsightsViewer = (toggles) =>
  getUserMock(
    {
      ...userMock,
      roles: [RoleCode.insightsViewer],
      insightsViewerOf: {
        costCenters: [
          { ID: "1", name: "Marketing", __typename: "CostCenter" },
          { ID: "2", name: "Admin", __typename: "CostCenter" },
        ],
        __typename: "InsightsPermission",
      },
    },
    toggles,
  );

const getDeactivatedUserSuccessMock = (toggles) =>
  getUserMock(
    {
      ...userMock,
      archived: true,
    },
    toggles,
  );

const deactivatedUserSuccessMock = [
  {
    request: {
      query: DEACTIVATE_USER,
      variables: { id: userMock.ID },
    },
    result: {
      data: {
        deactivateUser: {
          ID: userMock.ID,
          archived: true,
          __typename: "User",
        },
      },
    },
  },
];

const getCardsMock = [
  {
    request: {
      query: GET_CARD_IDS,
      variables: { userID: userMock.ID },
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

const getCardRequestsMock = [
  {
    request: {
      query: GET_CARD_REQUEST_IDS,
      variables: { userID: userMock.ID },
    },
    result: {
      data: {
        cardRequestSearch: [],
      },
    },
  },
];

const gqlReactivatedSuccessMock = [
  ...getDeactivatedUserSuccessMock(),
  {
    request: {
      query: REACTIVATE_USER,
      variables: {
        id: userMock.ID,
      },
    },
    result: {
      data: {
        reactivateUser: {
          ID: userMock.ID,
          archived: false,
          __typename: "User",
        },
      },
    },
  },
  {
    request: {
      query: GET_USER_FULLNAMES,
      variables: { limit: -1, archived: false },
    },
    result: {
      data: {
        users: {
          items: [],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "b4",
            pages: 1,
            totalItems: 0,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

const TestComponent = ({ mocks, authUser = authUserMock, history, ...rest }) => {
  const historyProp = history ?? createMemoryHistory();

  return (
    <Router {...{ history: historyProp }}>
      <FronteggStoreProvider
        contextOptions={{
          baseUrl: "mock-base-url",
        }}
      >
        <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
          <AuthUserContext.Provider value={authUser}>
            <QueryClientProvider client={new QueryClient()}>
              <UserInfoPage match={{ params: { id: userMock.ID } }} {...rest} />
            </QueryClientProvider>
          </AuthUserContext.Provider>
        </MockedProvider>
        <Notifier />
      </FronteggStoreProvider>
    </Router>
  );
};

describe("UserInfoPage component", () => {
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
          travelArrangerOfInfo: null,
          integrationInfo: {
            spotnana: {
              persona: "GUEST",
              __typename: "SpotnanaPersona",
            },
            __typename: "IntegrationInfo",
          },
          organization: {
            ...authUserMock.organization,
            name: null,
            timeZone: null,
            createdOn: null,
            partnerFields: null,
            shippingAddress: null,
            cardPrograms: null,
            __typename: "Organization",
          },
          __typename: "User",
        },
        costCenters: [],
        expenseTypes: [],
      },
    });
  });
  it("should display the page without crashing", async () => {
    const { findAllByText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findAllByText("Carson Robinson"))[0]).toBeInTheDocument();
  });

  it("should display cost centers", async () => {
    userMock.roles = [RoleCode.SP];
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/^cost centers$/i)).innerHTML).toBe(
      "Engineering (default), Sales",
    );
  });

  it("should display default approver name", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/default approver/i)).innerHTML).toBe("Israel Kamakawiwoʻole");
  });

  it("should display default approver as not selected", async () => {
    const { findByLabelText } = render(
      <TestComponent mocks={getUserSuccessMockNoDefaultApprover()} />,
    );
    expect((await findByLabelText(/default approver/i)).innerHTML).toBe("No approver selected");
  });

  it("should display YES label on FM permissions", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMockFM()} />);
    expect((await findByLabelText(/finance manager/i)).innerHTML).toBe("Yes");
  });

  it("should display NO label on FM permissions", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/finance manager/i)).innerHTML).toBe("No");
  });

  it("should display delegate names under permissions", async () => {
    userMock.roles = [RoleCode.expenseDelegate];
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/delegate for these users/i)).innerHTML).toBe(
      "Edward Nolan, William Poole, Jake Spalding",
    );
  });

  it("should display not assigned Insights Viewer cost centers", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/cost centers viewable on insights/i)).innerHTML).toBe(
      "None assigned",
    );
  });

  it("should display Insights Viewer cost centers", async () => {
    const { findByLabelText } = render(
      <TestComponent mocks={getUserSuccessMockInsightsViewer()} />,
    );
    expect((await findByLabelText(/cost centers viewable on insights/i)).innerHTML).toBe(
      "Marketing, Admin",
    );
  });

  it("should not deactivate himself", async () => {
    const { findByTestId } = render(
      <TestComponent
        mocks={getUserSuccessMock()}
        authUser={{ ...authUserMock, ID: userMock.ID }}
      />,
    );

    const deactivateUserBtn = await findByTestId("deactivate-user-btn");
    expect(deactivateUserBtn).toBeDisabled();
  });

  it("should not edit and deactivate user who has already been deactivated", async () => {
    const { container } = render(<TestComponent mocks={getDeactivatedUserSuccessMock()} />);

    await wait();

    expect(container.querySelector("#deactivate-user-btn")).toBeNull();
    expect(container.querySelector("#edit-user-btn")).toBeNull();
  });

  it("should deactivate user successfully", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByTestId, getByText, queryByText } = render(
      <TestComponent
        mocks={[
          ...getUserSuccessMock(),
          ...deactivatedUserSuccessMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
        history={history}
      />,
    );

    await wait();

    const modalHeading = `Deactivate ${userMock.fullName}?`;
    const modalBody =
      "All cards associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.";

    const openModal = () => {
      const deactivateUserBtn = getByTestId(`deactivate-user-btn`);
      fireEvent.click(deactivateUserBtn);

      expect(getByText(modalHeading)).toBeInTheDocument();
    };

    const checkClosedModal = () => {
      expect(queryByText(modalHeading)).not.toBeInTheDocument();
      expect(queryByText(modalBody)).not.toBeInTheDocument();
    };

    checkClosedModal();
    openModal();

    // Cancel button
    const cancelButton = getByText("Cancel");
    fireEvent.click(cancelButton);

    checkClosedModal();
    openModal();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(getByText("User deactivated")).toBeInTheDocument();
    });

    expect(getByText(`The user has been deactivated successfully.`)).toBeInTheDocument();
    expect(history.replace).toHaveBeenCalledWith(Routes.USERS);
  });

  it("should notify the user on user deactivate failure", async () => {
    const deactivateUserFailureMock = {
      request: {
        query: DEACTIVATE_USER,
        variables: { id: userMock.ID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText, findByTestId } = render(
      <TestComponent
        mocks={[
          ...getUserSuccessMock(),
          deactivateUserFailureMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
      />,
    );

    const modalHeading = `Deactivate ${userMock.fullName}?`;
    const openModal = async () => {
      const deactivateUserBtn = await findByTestId(`deactivate-user-btn`);
      fireEvent.click(deactivateUserBtn);

      expect(getByText(modalHeading)).toBeInTheDocument();
    };

    await openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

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

  it("should reactivate user successfully", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={gqlReactivatedSuccessMock} />);

    const reactivateBtn = await findByTestId("reactivate-btn");

    expect(reactivateBtn).toBeInTheDocument();
    expect(getByText("This user is currently deactivated.")).toBeInTheDocument();

    fireEvent.click(reactivateBtn);
    expect(reactivateBtn).toHaveClass("ant-btn-loading");

    await wait();
    expect(getByText("User reactivated")).toBeInTheDocument();
    expect(getByText(`The user ${userMock.fullName} was reactivated.`)).toBeInTheDocument();
  });

  it("should notify the user on user reactivate failure", async () => {
    const reactivateUserFailureMock = {
      request: {
        query: REACTIVATE_USER,
        variables: {
          id: userMock.ID,
          input: {
            archived: true,
          },
        },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { findByText, findByTestId } = render(
      <TestComponent mocks={[...getDeactivatedUserSuccessMock(), reactivateUserFailureMock]} />,
    );
    const reactivateBtn = await findByTestId("reactivate-btn");

    fireEvent.click(reactivateBtn);

    expect(
      await findByText(
        "We have encountered an issue reactivating this user, please contact Center Support at support@getcenter.com.",
      ),
    ).toBeInTheDocument();
  });

  it("travelManager role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getUserSuccessMock()} />);
    await wait();
    const tm = queryByTestId("isTM-cb");
    expect(tm).not.toBeInTheDocument();
  });

  it("should display YES label on travelManager permissions", async () => {
    const { findByLabelText } = render(
      <TestComponent
        mocks={getUserSuccessMockTM([featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
        authUser={authUserMockWithToggles}
      />,
    );
    expect((await findByLabelText(/travel manager/i)).innerHTML).toBe("Yes");
  });

  it("should display NO label on travelManager permissions", async () => {
    userMock.roles = [RoleCode.SP];
    const { findByLabelText } = render(
      <TestComponent
        mocks={getUserSuccessMock([featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
        authUser={authUserMockWithToggles}
      />,
    );
    expect((await findByLabelText(/travel manager/i)).innerHTML).toBe("No");
  });

  it("travel arranger role should not be present if toggle is OFF", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getUserSuccessMock()} />);
    await wait();
    const ta = queryByTestId("isTravelArranger-cb");
    expect(ta).not.toBeInTheDocument();
  });

  it("should display TAs names under permissions", async () => {
    userMock.roles = [RoleCode.travelArranger];
    const { findByLabelText } = render(
      <TestComponent
        mocks={getUserSuccessMock([featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
        authUser={authUserMockWithToggles}
      />,
    );
    expect((await findByLabelText(/travel arranger for these users/i)).innerHTML).toBe(
      "Edward Nolan, Jake Spalding",
    );
  });

  it("should display YES label on Traveler permissions", async () => {
    const { findByLabelText } = render(
      <TestComponent
        mocks={getUserSuccessMockTraveler([featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
        authUser={authUserMockWithToggles}
      />,
    );
    expect((await findByLabelText(/Traveler/i)).innerHTML).toBe("Yes");
  });

  it("should display NO label on Traveler permissions", async () => {
    userMock.roles = [RoleCode.SP];
    const { findByLabelText } = render(
      <TestComponent
        mocks={getUserSuccessMock([featureFlags.USER_TRAVEL, featureFlags.TRAVELER])}
        authUser={authUserMockWithToggles}
      />,
    );
    expect((await findByLabelText(/Traveler/i)).innerHTML).toBe("No");
  });

  it("traveler permissions should not be shown if TRAVELER featureFlag absent", async () => {
    const authUserMockWithToggles = {
      organization: {
        ID: "123",
        currencyCode: "USD",
        partnerFields: { spotnana: { ID: "1" } },
      },
      toggles: [featureFlags.USER_TRAVEL],
    };
    const { queryByText } = render(
      <TestComponent
        mocks={getUserSuccessMock([featureFlags.USER_TRAVEL])}
        authUser={authUserMockWithToggles}
      />,
    );

    expect(queryByText("Traveler")).not.toBeInTheDocument();
  });
});
