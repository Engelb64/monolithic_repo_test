import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { cloneDeep, omit } from "lodash";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import GuestTravelerInfoPage from "..";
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
import * as Routes from "../../../utils/routes";

const authUserMock = {
  organization: {
    ID: "123",
    currencyCode: "USD",
    partnerFields: {
      spotnana: { ID: "1" },
    },
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  roles: [RoleCode.travelArranger],
};

const userMock = {
  ID: "5d6857a9f8f41f0e059dd49d",
  fullName: "Carson Robinson",
  firstName: "Carson",
  lastName: "Robinson",
  fraudEnrolled: false,
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "Carson.Robinson@v3test.domain",
  emailStatus: "deliverable",
  employeeID: null,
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
  delegateOf: [],
  travelArrangerOf: [],
  travelArrangerOfInfo: null,
  roles: [RoleCode.guestTraveler, RoleCode.SP],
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
  integrationInfo: {
    spotnana: {
      persona: "GUEST",
      __typename: "SpotnanaPersona",
    },
    __typename: "IntegrationInfo",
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

const userWithCardMock = {
  ID: "5d6857a9f8f41f0e059dd49d",
  fullName: "Carson Robinson",
  firstName: "Carson",
  lastName: "Robinson",
  fraudEnrolled: false,
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  emailAddress: "Carson.Robinson@v3test.domain",
  emailStatus: "deliverable",
  employeeID: null,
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
  delegateOf: [],
  travelArrangerOf: [],
  travelArrangerOfInfo: null,
  roles: [RoleCode.guestTraveler, RoleCode.SP],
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
  integrationInfo: {
    spotnana: {
      persona: "GUEST",
      __typename: "SpotnanaPersona",
    },
    __typename: "IntegrationInfo",
  },
  cardItems: [
    {
      ID: "99e9b44a-87ec-4fdc-8288-1aeb9dff0000",
      displayLabel: "Credit (…1234)",
      limit: 500,
      last4: "1234",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: "XX123|YY2Y2",
      reissued: null,
      firstName: "Carson",
      lastName: "Robinson",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "5d6857a9f8f41f0e059dd49d",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      cardholder: {
        firstName: "Carson",
        lastName: "Robinson",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Credit",
      scheduledEvents: [],
      cardInfo: {
        ID: "99e9b44a-87ec-4fdc-8288-1aeb9dff0000",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        hasReissued: false,
        reissuedReason: null,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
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
      {
        ID: null,
        property: "userType",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-text-field",
        valueType: "string",
        name: "User Type",
        fields: null,
        divider: null,
        action: null,
        properties: null,
        _delimiter: null,
        _tooltip: null,
        _validationRules: null,
        _defaultValue: "Guest Traveler",
        _decorator: null,
        _options: null,
        _values: null,
        __typename: "DynamicFormField",
      },
      {
        ID: null,
        property: "loginRestrictions",
        isVisible: true,
        isRequired: false,
        isEnabled: true,
        readOnly: true,
        uiType: "input-text-field",
        valueType: "string",
        name: "Login Restrictions",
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
    ...omit(user, ["insightsViewerOf", "billingAddress", "integrationInfo", "cardOrdering"]),
    delegateOf:
      (user.delegateOf ?? []).map(({ fullName: name }) => name).join(", ") || "None assigned",
    travelArrangerOf:
      (user.travelArrangerOf ?? []).map(({ fullName: name }) => name).join(", ") || "None assigned",
    costCenters: (user.costCenters ?? []).map(({ name }) => name).join(", "),
    defaultCostCenter: user.defaultCostCenter?.ID ?? null,
    defaultApprover: user.defaultApprover?.name || "No approver selected",
    sendNotification: user.emailStatus !== "undeliverable",
    emailStatus: capitalizeFirst(user.emailStatus),
    formType: "guestDetails",
    insightsViewerOfCostCenters:
      (user.insightsViewerOf?.costCenters ?? []).map(({ name }) => name).join(", ") ||
      "None assigned",
    billing: user.billingAddress,
    spotnanaPersonaType: user.integrationInfo?.spotnana?.persona,
    toggles,
    partnerField: "spotnana",
    office: null,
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
        withCardholderID: false,
        tmc: "spotnana",
        withOffices: true,
        showcarditems: true,
      },
    },
    result: {
      data: {
        user,
        users: null,
        costCenters: cloneDeep(user.costCenters),
        travelPolicies: travelPoliciesMock,
        offices: [],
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
const getUserWithCardMock = (toggles) => getUserMock(userWithCardMock, toggles);

const getUserSuccessMockNoDefaultApprover = (toggles) =>
  getUserMock(
    {
      ...userMock,
      defaultApprover: null,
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

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
    <AuthUserContext.Provider value={authUser}>
      <GuestTravelerInfoPage match={{ params: { id: userMock.ID } }} {...rest} />
      <Notifier />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("GuestTravelerInfoPage component", () => {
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

  it("should display user type", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getUserSuccessMock()} />);
    expect((await findByLabelText(/User Type/i)).innerHTML).toBe("Guest Traveler");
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
    expect(history.replace).toHaveBeenCalledWith(Routes.GUEST_TRAVELERS);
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
      expect(
        getByText(
          "Some cards cannot be closed at this time. Please close them manually before trying again.",
        ),
      ).toBeInTheDocument();
    });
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

  it("should have posibility to create card approval request", async () => {
    const { findByTestId } = render(<TestComponent mocks={getUserSuccessMock()} />);

    const createCardRequestBtn = await findByTestId("issue-card-request-btn");
    expect(createCardRequestBtn).toBeInTheDocument();
  });

  it("should have possibility to issue card if TA has FM role", async () => {
    const { findByTestId } = render(
      <TestComponent
        mocks={getUserSuccessMock()}
        authUser={{
          ...authUserMock,
          roles: [RoleCode.travelArranger, RoleCode.FM],
        }}
      />,
    );

    const issueCardBtn = await findByTestId("issue-card-btn");
    expect(issueCardBtn).toBeInTheDocument();
  });

  it("should see title if user has active card request", async () => {
    const getUserWithActiveCardRequestMock = cloneDeep(getUserSuccessMock());
    getUserWithActiveCardRequestMock[0].result.data.user.cardOrdering = {
      status: "cardApprovalRequested",
      __typename: "CardOrdering",
    };

    const { findByText } = render(<TestComponent mocks={getUserWithActiveCardRequestMock} />);

    const activeCardRequestTitle = await findByText(
      /Request is submitted. Card will be issued to the cardholder once approved./i,
    );
    expect(activeCardRequestTitle).toBeInTheDocument();
  });

  it("should not see CenterCard section if user has no center access", async () => {
    const getUserWithNoCenterAccessMock = cloneDeep(getUserSuccessMock());
    getUserWithNoCenterAccessMock[0].result.data.user.roles = [RoleCode.guestTraveler];

    const { findByText } = render(<TestComponent mocks={getUserWithNoCenterAccessMock} />);

    const activeCardRequestTitle = await findByText(/CenterCard/i);
    expect(activeCardRequestTitle).not.toBeInTheDocument();
  });

  it("should show credit card", async () => {
    const { findByText } = render(<TestComponent mocks={getUserWithCardMock()} />);

    const cardLimiLabel = await findByText("Limit");
    expect(cardLimiLabel).toBeInTheDocument();

    const cardLimitDescription = await findByText("$5");
    expect(cardLimitDescription).toBeInTheDocument();
  });
});
