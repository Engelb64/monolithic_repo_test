import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Permissions, RoleCode } from "@core/access-checker";

import CardsPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { DEFAULT_PAGE_LIMIT, GET_CARDS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import {
  cardBehaviorEnum,
  cardStatusCodesEnums,
  getFirstLatterUppercase,
  sleep,
} from "../../../utils";
import { CARD_TYPE } from "../../../utils/constants";
import featureFlags from "../../../utils/featureFlags";
import { CARDS } from "../../../utils/routes";

const authUserMock = {
  roles: [RoleCode.FM],
  ID: "5ce46eed6b24680e065a0be2",
  toggles: [featureFlags.VIRTUAL_MULTI_CARD],
  permissions: [Permissions.cards.edit, Permissions.cards.action.issue, Permissions.cards.read],
};

jest.mock("../../../services/rest/api");

jest.mock("../../../services/rest/utils", () => {
  const actualUtils = jest.requireActual("../../../services/rest/utils") as object;
  return {
    ...actualUtils,
    wrapRequest: jest.fn(async ({ url }) => {
      if (url.includes("/card-templates/v3.0/dropdown-list")) {
        return [
          {
            ID: "1",
            name: "Template A",
            isDefault: true,
            type: "singleTransaction",
          },
        ];
      }
      return [
        {
          ID: "1",
          name: "Template A",
          isDefault: true,
          type: "singleTransaction",
        },
      ];
    }),
  };
});

API.uploadUsersFile = async () => {
  await sleep(1000);
  return {
    fileID: "mocked-file-id",
    filename: "mocked-file-name",
  };
};

const queryClient = new QueryClient();

const cardsList = [
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cadence: null,
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 88899900,
    balance: 10000,
    cardBehavior: "standard",
    cardFormat: "physical",
    lastName: "DOE",
    firstName: "JOHN",
    expirationYYMM: "2511",
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "IssuedInactive",
    typeLabel: "Credit",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    scheduledEvents: [],
    cardInfo: {
      ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
  {
    ID: "89b3e884-59eb-4c25-84ae-67caa5301539",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cadence: null,
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…6242)",
    limit: 545300,
    balance: 20000,
    cardBehavior: "standard",
    cardFormat: "virtual",
    lastName: "CARD",
    firstName: "NAME",
    expirationYYMM: "2611",
    last4: "6242",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "FraudBlocked",
    typeLabel: "Credit",
    cardholder: {
      firstName: "CardholderName",
      lastName: "Name",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    scheduledEvents: [],
    cardInfo: {
      ID: "89b3e884-59eb-4c25-84ae-67caa5301539",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb80",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cadence: null,
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 59933900,
    balance: 30000,
    cardBehavior: "standard",
    cardFormat: "physical",
    lastName: "TEST",
    firstName: "ANOTHER NAME",
    expirationYYMM: "2711",
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "Open",
    typeLabel: "Credit",
    cardholder: {
      firstName: "Another Name",
      lastName: "Test",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    scheduledEvents: [],
    cardInfo: {
      ID: "950ec17b-2818-495c-a1c0-702e6bbecb80",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbegb80",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cadence: null,
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 66999900,
    balance: 100,
    cardBehavior: "standard",
    cardFormat: "physical",
    lastName: "John",
    firstName: "Doe",
    expirationYYMM: "2811",
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "Inactive",
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    typeLabel: "Credit",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    scheduledEvents: [],
    cardInfo: {
      ID: "950ec17b-2818-495c-a1c0-702e6bbegb80",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
  {
    ID: "89b3e884-59eb-4c25-84ae-67caa53015yd",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cadence: null,
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…6242)",
    limit: 445400,
    balance: 50000,
    cardBehavior: "standard",
    cardFormat: "virtual",
    firstName: "Doe",
    lastName: "Joe",
    expirationYYMM: "2911",
    scheduledEvents: [],
    last4: "6242",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "IssuedInactive",
    typeLabel: "Credit",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    cardInfo: {
      ID: "89b3e884-59eb-4c25-84ae-67caa53015yd",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
];

const cardWithoutCardFormat = [
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cadence: null,
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 88899900,
    balance: 10000,
    cardBehavior: "standard",
    cardFormat: null,
    lastName: "Doe",
    firstName: "John",
    expirationYYMM: "2511",
    scheduledEvents: [],
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "IssuedInactive",
    typeLabel: "Credit",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    cardInfo: {
      ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
];

const secondCardsList = [
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cadence: null,
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 88899900,
    balance: 10000,
    cardBehavior: "standard",
    cardFormat: "physical",
    lastName: "DOE",
    firstName: "JOHN",
    expirationYYMM: "2511",
    scheduledEvents: [],
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "Open",
    typeLabel: "Credit",
    cardholder: {
      firstName: "John",
      lastName: "Doe",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    cardInfo: {
      ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
  {
    ID: "89b3e884-59eb-4c25-84ae-67caa5301539",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cadence: null,
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…6242)",
    limit: 545300,
    balance: 20000,
    cardBehavior: "standard",
    cardFormat: "virtual",
    lastName: "CARD",
    firstName: "NAME",
    expirationYYMM: "2611",
    scheduledEvents: [],

    last4: "6242",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusLabel: "null",
    statusCode: "Inactive",
    typeLabel: "Credit",
    cardholder: {
      firstName: "Cardholder TEST",
      lastName: "Name",
      __typename: "Cardholder",
    },
    isProvisioning: false,
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    cardInfo: {
      ID: "89b3e884-59eb-4c25-84ae-67caa5301539",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    defaultCostCenterID: null,
    templateID: null,
    templateName: "",
    __typename: "Card",
  },
];

const cardsListMock = {
  items: cardsList,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: null,
    pages: 1,
    totalItems: 5,
    __typename: "Pagination",
  },
  __typename: "CardsFromOrg",
};

const getCardsListSuccessMock = [
  {
    request: {
      query: GET_CARDS,
      variables: {
        limit: DEFAULT_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        behavior: `${cardBehaviorEnum.STANDARD},${cardBehaviorEnum.NEVER_RESET},${cardBehaviorEnum.SINGLE_TRANSACTION}`,
        ispendingclose: false,
        search: "",
        format: "",
        includeguestcards: false,
        sort: "cardholderName|asc",
        templateids: "",
      },
    },
    result: {
      data: {
        cards: cardsListMock,
      },
    },
  },
];

const getCardWithoutCardFormatSuccessMock = [
  {
    request: {
      query: GET_CARDS,
      variables: {
        limit: DEFAULT_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        behavior: `${cardBehaviorEnum.STANDARD},${cardBehaviorEnum.NEVER_RESET},${cardBehaviorEnum.SINGLE_TRANSACTION}`,
        ispendingclose: false,
        search: "",
        format: "",
        includeguestcards: false,
        sort: "cardholderName|asc",
        templateids: "",
      },
    },
    result: {
      data: {
        cards: {
          items: cardWithoutCardFormat,
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "CardsFromOrg",
        },
      },
    },
  },
];

const getSecondCardListSuccessMock = [
  {
    request: {
      query: GET_CARDS,
      variables: {
        limit: DEFAULT_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        behavior: `${cardBehaviorEnum.STANDARD},${cardBehaviorEnum.NEVER_RESET},${cardBehaviorEnum.SINGLE_TRANSACTION}`,
        ispendingclose: false,
        search: "",
        format: "",
        includeguestcards: false,
        sort: "cardholderName|asc",
        templateids: "",
      },
    },
    result: {
      data: {
        cards: {
          items: secondCardsList,
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 2,
            __typename: "Pagination",
          },
          __typename: "CardsFromOrg",
        },
      },
    },
  },
];

const getCardListEmptySuccessMock = [
  {
    request: {
      query: GET_CARDS,
      variables: {
        limit: DEFAULT_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        templateids: "",
      },
    },
    result: {
      data: {
        cards: {
          items: [],
          pagination: {
            next: null,
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 0,
            __typename: "Pagination",
          },
          __typename: "Card",
        },
      },
    },
  },
];

const getCardsListErrorMock = [
  {
    request: {
      query: GET_CARDS,
    },
    error: new Error("some error"),
  },
];

const getOneCardSuccessMock = [
  {
    request: {
      query: GET_CARDS,
      variables: {
        limit: DEFAULT_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        behavior: `${cardBehaviorEnum.STANDARD},${cardBehaviorEnum.NEVER_RESET},${cardBehaviorEnum.SINGLE_TRANSACTION}`,
        ispendingclose: false,
        search: "",
        format: "",
        includeguestcards: false,
        sort: "cardholderName|asc",
        templateids: "",
      },
    },
    result: {
      data: {
        cards: {
          items: [cardsList[0]],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "CardsFromOrg",
        },
      },
    },
  },
];

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter initialEntries={[CARDS]}>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <QueryClientProvider client={queryClient}>
        <AuthUserContext.Provider value={authUser}>
          <CardsPage {...rest} />
        </AuthUserContext.Provider>
      </QueryClientProvider>
    </MockedProvider>
  </MemoryRouter>
);

describe("CardsList", () => {
  afterEach(async () => {
    await mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render list of cards", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />); //
    const links = await findAllByTestId("cards-list");
    expect(links.length).toBe(cardsListMock.items.length);
  });

  it("should render empty list", async () => {
    const { queryByTestId } = render(<TestComponent mocks={getCardListEmptySuccessMock} />);
    const emptyList = queryByTestId("cards-list");
    expect(emptyList).not.toBeInTheDocument();
  });

  it("should render error", async () => {
    const { findByTestId } = render(<TestComponent mocks={getCardsListErrorMock} />);
    const error = await findByTestId("error-message");
    expect(error).toBeInTheDocument();
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render status correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />);
    const status = await findAllByTestId("card-status");

    expect(status[0]).toHaveTextContent("Not Activated");
    expect(status[1]).toHaveTextContent("Fraud Blocked");
    expect(status[2]).toHaveTextContent("Active");
    expect(status[3]).toHaveTextContent("Locked");
    expect(status[4]).toHaveTextContent("Not Activated");
  });

  it("should render balance correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />);
    const limit = await findAllByTestId("card-balance");

    expect(limit[0]).toHaveTextContent("$100.00");
    expect(limit[1]).toHaveTextContent("$200.00");
    expect(limit[2]).toHaveTextContent("$300.00");
    expect(limit[3]).toHaveTextContent("$1.00");
    expect(limit[4]).toHaveTextContent("$500.00");
  });

  it("should render limit correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />);
    const limit = await findAllByTestId("card-limit");

    expect(limit[0]).toHaveTextContent("$888,999");
    expect(limit[1]).toHaveTextContent("$5,453");
    expect(limit[2]).toHaveTextContent("$599,339");
    expect(limit[3]).toHaveTextContent("$669,999");
    expect(limit[4]).toHaveTextContent("$4,454");
  });

  it("should render card info correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getCardsListSuccessMock} />);
    const cardInfo = await findAllByTestId("card-info");

    cardInfo.forEach((element, i) => {
      expect(element).toHaveTextContent(
        `${getFirstLatterUppercase(cardsList[i]?.cardFormat)} card (... ${cardsList[i]?.last4})`,
      );
    });
  });

  it("should render physical card format if no card format in card", async () => {
    const { findAllByTestId } = render(
      <TestComponent mocks={getCardWithoutCardFormatSuccessMock} />,
    );
    const cardInfo = await findAllByTestId("card-info");

    expect(cardInfo[0]).toHaveTextContent(
      `${getFirstLatterUppercase(CARD_TYPE.PHYSICAL)} card (... ${cardsList[0]?.last4})`,
    );
  });

  it.skip("should render cardholder cell correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getSecondCardListSuccessMock} />);
    const cardInfo = await findAllByTestId("cards-list");

    expect(cardInfo[0]).toHaveTextContent(
      `${getFirstLatterUppercase(
        secondCardsList[0]?.cardholder.firstName,
      )} ${getFirstLatterUppercase(secondCardsList[0]?.cardholder.lastName)}`,
    );

    expect(cardInfo[1]).toHaveTextContent(
      `${getFirstLatterUppercase(
        secondCardsList[1]?.cardholder.firstName,
      )} ${getFirstLatterUppercase(
        secondCardsList[1]?.cardholder.lastName,
      )}${getFirstLatterUppercase(secondCardsList[1]?.firstName)} ${getFirstLatterUppercase(
        secondCardsList[1]?.lastName,
      )}`,
    );
  });

  it("should show adjust card limit modal", async () => {
    const { findByTestId, getByText } = render(<TestComponent mocks={getOneCardSuccessMock} />);

    const actionButton = await findByTestId("invoke-actions-btn");
    expect(actionButton).toBeInTheDocument();
    fireEvent.click(actionButton);
    const adjustButton = await findByTestId("adjust-card-limit");
    expect(adjustButton).toBeInTheDocument();
    fireEvent.click(adjustButton);
    const okButton = getByText("Set limit");
    expect(okButton).toBeInTheDocument();
    const cancelButton = getByText("Cancel");
    expect(cancelButton).toBeInTheDocument();
  });

  it("should show selected employees number and show modal", async () => {
    const { findByRole, findByText, getByTestId } = render(
      <TestComponent mocks={getSecondCardListSuccessMock} />,
    );
    const tableEl = await findByRole("table");
    const checkboxes = within(tableEl).getAllByRole("checkbox");
    if (checkboxes[0]) fireEvent.click(checkboxes[0]);

    expect(await findByText(`${secondCardsList.length} cards selected`)).toBeInTheDocument();

    const adjustLimitBtn = getByTestId("adjust-limit-btn");
    const closeCardBtn = getByTestId("close-card-btn");

    expect(adjustLimitBtn).toBeInTheDocument();
    expect(closeCardBtn).toBeInTheDocument();
    if (checkboxes[1]) fireEvent.click(checkboxes[1]);

    const unlockCardBtn = getByTestId("unlock-card-btn");

    expect(adjustLimitBtn).toBeInTheDocument();
    expect(closeCardBtn).toBeInTheDocument();
    expect(unlockCardBtn).toBeInTheDocument();

    // click on first checkbox for unchecked all checkboxes
    if (checkboxes[0]) fireEvent.click(checkboxes[0]);
    if (checkboxes[2]) fireEvent.click(checkboxes[2]);

    const lockCardBtn = getByTestId("lock-card-btn");

    expect(adjustLimitBtn).toBeInTheDocument();
    expect(closeCardBtn).toBeInTheDocument();
    expect(lockCardBtn).toBeInTheDocument();
  });
});
