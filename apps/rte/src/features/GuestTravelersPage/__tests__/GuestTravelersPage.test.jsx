import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { cloneDeep, orderBy } from "lodash";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import GuestTravelersPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_DEFAULT_CARD_LIMIT } from "../../../components/CardModals/CardModal";
import {
  GET_CARD_IDS,
  GET_CARD_REQUEST_IDS,
} from "../../../components/DeactivationUserModal/queries";
import { DEACTIVATE_USER } from "../../../services/graphql/mutations";
import { GET_USERS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import { sleep } from "../../../utils";
import { constructRoute, GUEST_TRAVELERS, USER_EDIT } from "../../../utils/routes";

// This is TA only by default
const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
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
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  roles: [RoleCode.travelArranger],
  toggles: [],
};

const authUserFMMock = {
  ...authUserMock,
  roles: [RoleCode.travelArranger, RoleCode.FM],
};

jest.mock("../../../services/rest/api");

API.uploadUsersFile = async () => {
  await sleep(1000);
  return {
    fileID: "mocked-file-id",
    filename: "mocked-file-name",
  };
};

let searchPrefix;

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  firstName: "Buckaroo",
  lastName: "Banzai",
  fullName: "Buckaroo Banzai",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP, RoleCode.guestTraveler],
  emailAddress: "buckbanz@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "buckbanz@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [
    {
      ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: null,
      displayLabel: "Credit (…5544)",
      limit: 500,
      last4: "5544",
      reissued: null,
      firstName: "Buckaroo",
      lastName: "Banzai",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "5c4144e1d95b0a76768b8e59",
      isProvisioning: false,
      isActive: true,
      isAdminLocked: false,
      isPendingClose: false,
      scheduledEvents: [],
      cardholder: {
        firstName: "Buckaroo",
        lastName: "Banzai",
        __typename: "Cardholder",
      },
      statusCode: "Open",
      statusLabel: "Active",
      typeLabel: "Credit",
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
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0a",
    name: "A test",
    __typename: "CostCenter",
  },
  defaultApprover: null, // No approver rule set
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  firstName: "Carmen",
  lastName: "Electra",
  fullName: "Carmen Electra",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP, RoleCode.guestTraveler],
  emailAddress: "carmencita@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "carmencita@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: null,
  cardItems: [
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: null,
      displayLabel: "Credit (…7231)",
      limit: 600,
      last4: "7231",
      reissued: null,
      firstName: "Carmen",
      lastName: "Electra",
      balance: 0,
      expirationYYMM: "1221",
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "5bd20e8ebab6306950eadf86",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      scheduledEvents: [],
      cardholder: {
        firstName: "Carmen",
        lastName: "Electra",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Credit",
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
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0b",
    name: "B test",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "5c4144e1d95b0a76768b8e59",
    name: "Buckaroo Banzai (approver)",
    ruleID: "1",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const austin = {
  ID: "1969",
  firstName: "Austin D.",
  lastName: "Powers",
  fullName: "Austin D. Powers",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.guestTraveler, RoleCode.SP],
  emailAddress: "austin@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "austin@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0c",
    name: "C test",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: true,
  __typename: "User",
};

const boris = {
  ID: "1989",
  firstName: "Boris",
  lastName: "Smith",
  fullName: "Boris Smith",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  roles: [RoleCode.SP, RoleCode.guestTraveler],
  emailAddress: "boris@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "boris@mockorg.domain",
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0r",
    name: "D test",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const support = {
  ID: authUserMock.ID,
  firstName: "Center",
  lastName: "Support",
  fullName: "Center Support",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP, RoleCode.guestTraveler],
  emailAddress: "support@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "support@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0e",
    name: "E test",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "2",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const deactivatedUser = {
  ID: "123321",
  firstName: "Deactivated",
  lastName: "User",
  fullName: "Deactivated User",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP],
  emailAddress: "duser@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "duser@mockorg.domain",
  archived: true,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "2",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const defaultUndeliverableUser = {
  ...boris,
  ID: "198987321",
  firstName: "Bounce",
  lastName: "Undeliverable",
  fullName: "Bounce Undeliverable",
  emailStatus: "undeliverable",
};

const manualUndeliverableUser = {
  ...boris,
  ID: "198987123",
  firstName: "Manual",
  lastName: "Undeliverable",
  fullName: "Manual Undeliverable",
  emailStatus: "undeliverable",
  undeliverableReason: "manual",
};

const bounceUndeliverableUser = {
  ...boris,
  ID: "198987321",
  firstName: "Bounce",
  lastName: "Undeliverable",
  fullName: "Bounce Undeliverable",
  emailStatus: "undeliverable",
  undeliverableReason: "bounce",
};

const victoriaPOBox = {
  ID: "197722",
  firstName: "Victoria",
  lastName: "Pobox",
  fullName: "Victoria Pobox",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP, RoleCode.guestTraveler],
  emailAddress: "vpobox@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "vpobox@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "PO box #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const badNameUser = {
  ID: "198987",
  firstName: "Ïnvälid",
  lastName: "User 2",
  fullName: "Ïnvälid User 2",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  roles: [RoleCode.SP],
  emailAddress: "invaliduser@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "invaliduser@mockorg.domain",
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: null,
  loginRestricted: false,
  __typename: "User",
};

const userItems = [austin, boris, buckaroo, carmen, support];

// const userItems = [buckaroo, carmen, austin, support, boris];
const guestTravelerMock = {
  items: userItems,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: "5bac1b42582c163ac48570b3",
    pages: 1,
    totalItems: userItems.length,
    __typename: "Pagination",
  },
  __typename: "Users",
};

const getSearchUsersSuccessMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        prefix: searchPrefix,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        prioritizeRole: RoleCode.travelArranger,
      },
    },
    result: {
      data: {
        users: {
          items: [buckaroo],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

const getUsersSuccessMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        prioritizeRole: RoleCode.travelArranger,
      },
    },
    result: {
      data: {
        users: guestTravelerMock,
      },
    },
  },
  {
    request: {
      query: GET_DEFAULT_CARD_LIMIT,
      variables: {
        id: "XX123|YY2Y2",
      },
    },
    result: {
      data: {
        defaultCardLimit: {
          ID: "XX123|YY2Y2",
          limit: 1000,
          __typename: "CardLimit",
        },
      },
    },
  },
];

const getUsersEmptySuccessMock = [
  {
    request: {
      query: GET_USERS,
    },
    result: {
      data: {
        users: [],
      },
    },
  },
];

const getUsersErrorMock = [
  {
    request: {
      query: GET_USERS,
    },
    error: new Error("aw shucks"),
  },
];

const targetUserForDeactivate = boris;

const usersMock = {
  items: userItems,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: "5bac1b42582c163ac48570b3",
    pages: 1,
    totalItems: userItems.length,
    __typename: "Pagination",
  },
  __typename: "Users",
};

const getUserDeactivatedSuccessMock = [
  {
    request: {
      query: DEACTIVATE_USER,
      variables: { id: targetUserForDeactivate.ID },
    },
    result: {
      data: {
        deactivateUser: {
          ID: targetUserForDeactivate.ID,
          archived: true,
          __typename: "User",
        },
      },
    },
  },
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        prioritizeRole: RoleCode.travelArranger,
      },
    },
    result: {
      data: {
        users: {
          ...usersMock,
          items: [buckaroo, carmen, support],
        },
      },
    },
  },
];

const getCardsMock = [
  {
    request: {
      query: GET_CARD_IDS,
      variables: { userID: targetUserForDeactivate.ID },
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
      variables: { userID: targetUserForDeactivate.ID },
    },
    result: {
      data: {
        cardRequestSearch: [],
      },
    },
  },
];

const getUndeliverableUser = (user) => [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        prioritizeRole: RoleCode.travelArranger,
      },
    },
    result: {
      data: {
        users: {
          items: [user],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: userItems.length,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter initialEntries={[GUEST_TRAVELERS]}>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <GuestTravelersPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

describe("GuestTravelersPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    expect(getByText("Guest Travelers")).toBeInTheDocument(); //
  });

  it("should render list of users", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const links = await findAllByTestId("guest-travelers-link");
    expect(links.length).toBe(guestTravelerMock.items.length);
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const { findByAltText } = render(<TestComponent mocks={getUsersErrorMock} />);
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", () => {
    const { getByText } = render(<TestComponent mocks={getUsersEmptySuccessMock} />);
    expect(getByText("No guest travelers yet")).toBeInTheDocument();
  });

  it("should render default approver for users", async () => {
    const { findByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    expect(await findByText(carmen.defaultApprover.name)).toBeInTheDocument();
  });

  it("should search and return user(s) based on string value match", async () => {
    searchPrefix = "buck";
    const { findAllByTestId, findByPlaceholderText } = render(
      <TestComponent mocks={[...getSearchUsersSuccessMock]} />,
    );
    const search = await findByPlaceholderText("Search users");
    expect(search).toBeInTheDocument();

    fireEvent.change(search, { target: { value: searchPrefix } });
    const userLink = await findAllByTestId("guest-travelers-link");
    expect(userLink.length).toBe(1);
  });

  it("should be filtered by employee fullName", async () => {
    const sortedMock = cloneDeep(getUsersSuccessMock);
    sortedMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.fullName],
      ["desc"],
    );
    sortedMock[0].request.variables.order = "descend";
    const { findAllByTestId, findByText, getAllByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...sortedMock]} />,
    );
    await wait();
    let allEmployee = await findAllByTestId("guest-travelers-link");
    expect(allEmployee[0]).toHaveTextContent("ADP");
    expect(allEmployee.at(-1)).toHaveTextContent("CS");
    const header = await findByText("Users");
    expect(header).toBeInTheDocument();
    fireEvent.click(header);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
    await wait();
    allEmployee = await findAllByTestId("guest-travelers-link");
    expect(allEmployee[0]).toHaveTextContent("CS");
    expect(allEmployee.at(-1)).toHaveTextContent("ADP");
    // clean up filters and sorting
    const clearButton = await findByText("Clear all filters & sorting");
    fireEvent.click(clearButton);
  });

  it("should be filtered by Default cost center", async () => {
    const sortedAscMock = cloneDeep(getUsersSuccessMock);
    const sortedDescMock = cloneDeep(getUsersSuccessMock);
    sortedAscMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.defaultCostCenter.name],
      ["asc"],
    );
    sortedDescMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.defaultCostCenter.name],
      ["desc"],
    );
    sortedAscMock[0].request.variables.sortby = "defaultCostCenter";
    sortedDescMock[0].request.variables.sortby = "defaultCostCenter";
    sortedDescMock[0].request.variables.order = "descend";
    const { findAllByTestId, findByText, getAllByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...sortedAscMock, ...sortedDescMock]} />,
    );
    await wait();
    let allCC = await findAllByTestId("default-cost-center");
    // unsorted order
    expect(allCC[0]).toHaveTextContent("C test");
    const header = await findByText("Default cost center");
    expect(header).toBeInTheDocument();
    fireEvent.click(header);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
    await wait();
    allCC = await findAllByTestId("default-cost-center");
    // sorted asc
    expect(allCC[0]).toHaveTextContent("A test");
    expect(allCC.at(-1)).toHaveTextContent("E test");
    fireEvent.click(header);
    await wait();
    allCC = await findAllByTestId("default-cost-center");
    // sorted desc
    expect(allCC[0]).toHaveTextContent("E test");
    expect(allCC.at(-1)).toHaveTextContent("A test");
    // clean up filters and sorting
    const clearButton = await findByText("Clear all filters & sorting");
    fireEvent.click(clearButton);
  });

  it("should be filtered by Default approver", async () => {
    const sortedAscMock = cloneDeep(getUsersSuccessMock);
    const sortedDescMock = cloneDeep(getUsersSuccessMock);
    sortedAscMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.defaultApprover?.name],
      ["asc"],
    );
    sortedDescMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.defaultApprover?.name],
      ["desc"],
    );
    sortedAscMock[0].request.variables.sortby = "defaultApprover";
    sortedDescMock[0].request.variables.sortby = "defaultApprover";
    sortedDescMock[0].request.variables.order = "descend";
    const { findAllByTestId, findByText, getAllByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...sortedAscMock, ...sortedDescMock]} />,
    );
    await wait();
    let allDA = await findAllByTestId("default-approver");
    // unsorted order
    expect(allDA[0]).toHaveTextContent("Ms. Thirty Four");
    const header = await findByText("Default approver");
    expect(header).toBeInTheDocument();
    fireEvent.click(header);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
    await wait();
    allDA = await findAllByTestId("default-approver");
    // sorted asc (first render guest-traveler)
    expect(allDA[0]).toHaveTextContent("Buckaroo Banzai (approver)");
    expect(allDA.at(-1)).toHaveTextContent("No approver selected");
    fireEvent.click(header);
    await wait();
    allDA = await findAllByTestId("default-approver");
    // sorted desc
    expect(allDA[0]).toHaveTextContent("No approver selected");
    expect(allDA.at(-1)).toHaveTextContent("Buckaroo Banzai (approver)");
    // clean up filters and sorting
    const clearButton = await findByText("Clear all filters & sorting");
    fireEvent.click(clearButton);
  });

  it("should be filtered by Card Info", async () => {
    const sortedLimitAscMock = cloneDeep(getUsersSuccessMock);
    const sortedLimitDescMock = cloneDeep(getUsersSuccessMock);
    sortedLimitAscMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.cardItems[0]?.limit || 0],
      ["asc"],
    );
    sortedLimitDescMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.cardItems[0]?.limit || 0],
      ["desc"],
    );
    const sortedStatusDescMock = cloneDeep(sortedLimitDescMock);
    sortedStatusDescMock[0].result.data.users.items.splice(
      0,
      2,
      ...[
        sortedStatusDescMock[0].result.data.users.items[1],
        sortedStatusDescMock[0].result.data.users.items[0],
      ],
    );
    const sortedStatusAscMock = cloneDeep(sortedStatusDescMock);
    sortedStatusAscMock[0].result.data.users.items.reverse();

    sortedLimitAscMock[0].request.variables.sortby = "cardLimit";
    sortedLimitDescMock[0].request.variables.sortby = "cardLimit";
    sortedStatusAscMock[0].request.variables.sortby = "cardStatus";
    sortedStatusDescMock[0].request.variables.sortby = "cardStatus";
    sortedLimitDescMock[0].request.variables.order = "descend";
    sortedStatusDescMock[0].request.variables.order = "descend";
    const { findAllByTestId, findByText } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...sortedLimitDescMock,
          ...sortedLimitAscMock,
          ...sortedStatusDescMock,
          ...sortedStatusAscMock,
        ]}
      />,
    );
    await wait();
    const cardLimitHighLow = await findByText("Card limit high to low");
    fireEvent.click(cardLimitHighLow);
    await wait();
    let allCardInfo = await findAllByTestId("card-info");
    expect(allCardInfo[0]).toHaveTextContent("$6 card limitAwaiting activation");
    expect(allCardInfo[1]).toHaveTextContent("$5 card limitActive");

    const cardLimitLowHigh = await findByText("Card limit low to high");
    fireEvent.click(cardLimitLowHigh);
    await wait();
    allCardInfo = await findAllByTestId("card-info");
    expect(allCardInfo.at(-2)).toHaveTextContent("$5 card limitActive");
    expect(allCardInfo.at(-1)).toHaveTextContent("$6 card limitAwaiting activation");

    const cardStatusHighLow = await findByText("Card status relevance high to low");
    fireEvent.click(cardStatusHighLow);
    await wait();
    allCardInfo = await findAllByTestId("card-info");
    expect(allCardInfo[0]).toHaveTextContent("$5 card limitActive");
    expect(allCardInfo[1]).toHaveTextContent("$6 card limitAwaiting activation");

    const cardStatusLowHigh = await findByText("Card status relevance low to high");
    fireEvent.click(cardStatusLowHigh);
    await wait();
    allCardInfo = await findAllByTestId("card-info");
    expect(allCardInfo.at(-2)).toHaveTextContent("$6 card limitAwaiting activation");
    expect(allCardInfo.at(-1)).toHaveTextContent("$5 card limitActive");
    // clean up filters and sorting
    const clearButton = await findByText("Clear all filters & sorting");
    fireEvent.click(clearButton);
  });

  it("should render Deactivate user option in user action menu", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={[...getUsersSuccessMock]} />);
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    expect(actionBtn).toBeInTheDocument();
    fireEvent.click(actionBtn);
    expect(await findByText(/Deactivate user/i)).toBeInTheDocument();
  });

  it("should not deactivate himself", async () => {
    const { container, findByTestId } = render(<TestComponent mocks={[...getUsersSuccessMock]} />);
    const actionBtn = await findByTestId(`invoke-actions-btn-${authUserMock.ID}`);
    fireEvent.click(actionBtn);

    await wait();
    const deactivateUserBtn = container.querySelector(`#deactivate-user-${authUserMock.ID}`);
    expect(deactivateUserBtn).toHaveAttribute("aria-disabled");
  });

  it("should deactivate user successfully", async () => {
    const { container, findByTestId, findByText, queryByText } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getUserDeactivatedSuccessMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
      />,
    );

    const modalHeading = `Deactivate ${targetUserForDeactivate.fullName}?`;
    const modalBody =
      "All cards associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.";

    const openModal = async () => {
      const actionBtn = await findByTestId(`invoke-actions-btn-${targetUserForDeactivate.ID}`);
      fireEvent.click(actionBtn);

      const deactivateMenuItem = await findByText(/Deactivate user/i);

      expect(deactivateMenuItem).toBeInTheDocument();

      fireEvent.click(deactivateMenuItem);

      expect(await findByText(modalHeading)).toBeInTheDocument();
    };

    const checkClosedModal = async () => {
      await waitFor(() => {
        expect(queryByText(modalHeading)).not.toBeInTheDocument();
        expect(queryByText(modalBody)).not.toBeInTheDocument();
      });
    };

    await checkClosedModal();
    await openModal();

    // Cancel button
    const cancelButton = await findByText("Cancel");
    fireEvent.click(cancelButton);
    expect(await findByText(targetUserForDeactivate.fullName)).toBeInTheDocument();

    await checkClosedModal();
    await openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await checkClosedModal();
    expect(await findByText("User deactivated")).toBeInTheDocument();
    expect(await findByText(`The user has been deactivated successfully.`)).toBeInTheDocument();
    expect(container.querySelector(`[data-row-key="${targetUserForDeactivate.ID}"]`)).toBeNull();
  });

  it("should notify the user on user deactivate failure", async () => {
    const deactivateUserFailureMock = [
      {
        request: {
          query: DEACTIVATE_USER,
          variables: { id: targetUserForDeactivate.ID },
        },
        error: {
          message: "GraphQL Error.",
        },
      },
    ];

    const { getByText, getByTestId } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...deactivateUserFailureMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
      />,
    );

    await wait();

    const modalHeading = `Deactivate ${targetUserForDeactivate.fullName}?`;
    const openModal = () => {
      const actionBtn = getByTestId(`invoke-actions-btn-${targetUserForDeactivate.ID}`);
      fireEvent.click(actionBtn);

      const deactivateMenuItem = getByText(/Deactivate user/i);

      expect(deactivateMenuItem).toBeInTheDocument();

      fireEvent.click(deactivateMenuItem);

      expect(getByText(modalHeading)).toBeInTheDocument();
    };

    expect(getByText(targetUserForDeactivate.fullName)).toBeInTheDocument();

    openModal();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(getByText("User could not be deactivated")).toBeInTheDocument();
    });

    expect(getByText(targetUserForDeactivate.fullName)).toBeInTheDocument();
    expect(
      getByText(
        "Some cards cannot be closed at this time. Please close them manually before trying again.",
      ),
    ).toBeInTheDocument();
  });

  it("should show deactivated users", async () => {
    const getAllUsersSuccessMock = cloneDeep(getUsersSuccessMock);
    getAllUsersSuccessMock[0].request.variables.archived = true;
    getAllUsersSuccessMock[0].result.data.users.items = [...userItems, deactivatedUser];
    const { getAllByTestId, getByTestId, findAllByTestId, container } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...getAllUsersSuccessMock]} />,
    );

    let allEmployee = await findAllByTestId("guest-travelers-link");
    expect(allEmployee.length).toBe(userItems.length);
    let deactivatedUserRow = await container.querySelector(
      `[data-row-key="${deactivatedUser.ID}"]`,
    );
    expect(deactivatedUserRow).not.toBeInTheDocument();
    const toggle = getByTestId("toggle-showing-users");
    const spin = getAllByTestId("loading-spin");
    expect(toggle).not.toBeChecked();

    // Show deactivated users
    fireEvent.click(toggle);
    expect(spin[0]).toHaveClass("ant-spin-nested-loading");
    await wait();

    deactivatedUserRow = await container.querySelector(`[data-row-key="${deactivatedUser.ID}"]`);

    allEmployee = await findAllByTestId("guest-travelers-link");
    expect(allEmployee.length).toBe(userItems.length + 1);
    expect(deactivatedUserRow).toBeInTheDocument();
  });

  it('user with email status "undeliverable" should have exclamation-circle icon', async () => {
    const getUsersMockWithUndeliverableUser = cloneDeep(getUsersSuccessMock);
    getUsersMockWithUndeliverableUser[0].result.data.users.items = [
      ...userItems,
      defaultUndeliverableUser,
    ];
    const { findByText, findByRole } = render(
      <TestComponent mocks={getUsersMockWithUndeliverableUser} />,
    );

    const user = await findByText(defaultUndeliverableUser.fullName);
    const exclamationIcon = await findByRole("alert");

    expect(user).toBeInTheDocument();
    expect(exclamationIcon).toBeInTheDocument();
  });

  it('tooltip should display correct text for "manual" undeliverableReason', async () => {
    const { findByText, findByRole } = render(
      <TestComponent mocks={getUndeliverableUser(manualUndeliverableUser)} />,
    );

    const exclamationIcon = await findByRole("alert");
    fireEvent.mouseEnter(exclamationIcon);

    expect(
      await findByText(
        /This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user"./i,
      ),
    ).toBeInTheDocument();
  });

  it('tooltip should display correct text for "bounce" undeliverableReason', async () => {
    const { findByText, findByRole } = render(
      <TestComponent mocks={getUndeliverableUser(bounceUndeliverableUser)} />,
    );

    const exclamationIcon = await findByRole("alert");
    fireEvent.mouseEnter(exclamationIcon);

    expect(
      await findByText(
        /This user’s email address is invalid and undeliverable. Please verify that this user’s email address is correct./i,
      ),
    ).toBeInTheDocument();
  });

  it("user with out center access should not have Send welcome email button", async () => {
    const getUsersMockWithNoCenterAccess = cloneDeep(getUsersSuccessMock);
    getUsersMockWithNoCenterAccess[0].result.data.users.items[0].roles = [RoleCode.guestTraveler];
    const { container } = render(<TestComponent mocks={getUsersMockWithNoCenterAccess} />);

    const userWithNoCenterAccess = await container.querySelector(
      `[id="send-welcome-email-${userItems[0].ID}"]`,
    );

    expect(userWithNoCenterAccess).not.toBeInTheDocument();

    const userWithCenterAccess = await container.querySelector(
      `[id="send-welcome-email-${userItems[1].ID}"]`,
    );
    expect(userWithCenterAccess).not.toBeInTheDocument();
  });

  it("should open IssueCardModal with usual address", async () => {
    const { findByTestId, findByText, getByTestId } = render(
      <TestComponent mocks={getUsersSuccessMock} authUser={authUserFMMock} />,
    );
    const invokeModalBtn = await findByTestId(`issue-card-${boris.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Issue card to ${boris.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByText("Priority Shipping (1-2 business days)");
    expect(priorityShipping).toBeEnabled();

    const priorityShippingCheckbox = getByTestId("priority-shipping");
    fireEvent.click(priorityShippingCheckbox);

    const feeInfoText = await findByText(
      "Priority shipping fees are based on the number of packages shipped + tax.",
    );
    expect(feeInfoText).toBeEnabled();
    const feeInfoOptOne = await findByText("Domestic package (up to 20 cards per package)");
    expect(feeInfoOptOne).toBeEnabled();
    const feeInfoOptTwo = await findByText("International package (up to 100 cards per package)");
    expect(feeInfoOptTwo).toBeEnabled();

    const feeInfoTaxOne = await findByText("$30.00 + tax");
    expect(feeInfoTaxOne).toBeEnabled();
    const feeInfoTaxTwo = await findByText("$80.00 + tax");
    expect(feeInfoTaxTwo).toBeEnabled();
  });

  it("should open IssueCardModal with blocked priority shipment", async () => {
    const getUsersWithLockedShipmentMock = cloneDeep(getUsersSuccessMock);
    getUsersWithLockedShipmentMock[0].result.data.users.items = [...userItems, victoriaPOBox];
    getUsersWithLockedShipmentMock[0].result.data.users.pagination.totalItems =
      userItems.length + 1;
    const { findByTestId, findByText } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} authUser={authUserFMMock} />,
    );
    const invokeModalBtn = await findByTestId(`issue-card-${victoriaPOBox.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Issue card to ${victoriaPOBox.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByTestId("priority-shipping");
    expect(priorityShipping).toBeDisabled();
    const warning = await findByText("Priority shipping is not available for PO Boxes");
    expect(warning).toBeInTheDocument();
  });

  it("should open RequestCardModal with usual address", async () => {
    const { findByTestId, findByText, getByTestId } = render(
      <TestComponent mocks={getUsersSuccessMock} />,
    );
    const invokeModalBtn = await findByTestId(`card-approval-request-${boris.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Request card for ${boris.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByText("Priority Shipping (1-2 business days)");
    expect(priorityShipping).toBeEnabled();

    const priorityShippingCheckbox = getByTestId("priority-shipping");
    fireEvent.click(priorityShippingCheckbox);

    const feeInfoText = await findByText(
      "Priority shipping fees are based on the number of packages shipped + tax.",
    );
    expect(feeInfoText).toBeEnabled();
    const feeInfoOptOne = await findByText("Domestic package (up to 20 cards per package)");
    expect(feeInfoOptOne).toBeEnabled();
    const feeInfoOptTwo = await findByText("International package (up to 100 cards per package)");
    expect(feeInfoOptTwo).toBeEnabled();

    const feeInfoTaxOne = await findByText("$30.00 + tax");
    expect(feeInfoTaxOne).toBeEnabled();
    const feeInfoTaxTwo = await findByText("$80.00 + tax");
    expect(feeInfoTaxTwo).toBeEnabled();
  });

  it("should open RequestCardModal with blocked priority shipment", async () => {
    const getUsersWithLockedShipmentMock = cloneDeep(getUsersSuccessMock);
    getUsersWithLockedShipmentMock[0].result.data.users.items = [...userItems, victoriaPOBox];
    getUsersWithLockedShipmentMock[0].result.data.users.pagination.totalItems =
      userItems.length + 1;
    const { findByTestId, findByText } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} />,
    );
    const invokeModalBtn = await findByTestId(`card-approval-request-${victoriaPOBox.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Request card for ${victoriaPOBox.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByTestId("priority-shipping");
    expect(priorityShipping).toBeDisabled();
    const warning = await findByText("Priority shipping is not available for PO Boxes");
    expect(warning).toBeInTheDocument();
  });

  it("should redirect to view page when clicking on user name and allow to edit user", async () => {
    const getUsersWithInvalidNameMock = cloneDeep(getUsersSuccessMock);
    getUsersWithInvalidNameMock[0].result.data.users.items = [badNameUser];
    getUsersWithInvalidNameMock[0].result.data.users.pagination.totalItems = 1;
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(
      <TestComponent
        mocks={getUsersWithInvalidNameMock}
        history={history}
        authUser={authUserFMMock}
      />,
    );
    const button = await findByText("Issue card");
    fireEvent.click(button);
    const warningText = await findByText(/Unable to issue card/i);
    expect(warningText).toBeInTheDocument();
    const editUserButton = await findByText(/Edit user/i);
    fireEvent.click(editUserButton);

    expect(history.push).toHaveBeenCalledWith(
      constructRoute(USER_EDIT, {
        id: badNameUser.ID,
      }),
    );
  });

  it("should not allow to request the card", async () => {
    const getUsersWithoutCenterAccess = cloneDeep(getUsersSuccessMock);
    getUsersWithoutCenterAccess[0].result.data.users.items = [austin];
    getUsersWithoutCenterAccess[0].result.data.users.pagination.totalItems = 1;

    const { findByText } = render(<TestComponent mocks={getUsersWithoutCenterAccess} />);
    const cardInfo = await findByText("No Center access");
    expect(cardInfo).toBeInTheDocument();
  });
});
