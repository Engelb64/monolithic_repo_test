import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import SpendMyCards from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_MY_CARDS, MY_CARDS_PAGE_LIMIT } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import { cardStatusCodesEnums, sleep } from "../../../utils";
import featureFlags from "../../../utils/featureFlags";
import { SPEND_CARDS } from "../../../utils/routes";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  toggles: [featureFlags.VIRTUAL_MULTI_CARD],
};

jest.mock("../../../services/rest/api");

API.uploadUsersFile = async () => {
  await sleep(1000);
  return {
    fileID: "mocked-file-id",
    filename: "mocked-file-name",
  };
};

const myCards = [
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb00",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 88899900,
    balance: 10000,
    cardBehavior: "standard",
    cardFormat: "physical",
    lastName: "Doe",
    firstName: "John",
    cardholder: {
      lastName: "Doe",
      firstName: "John",
      __typename: "Cardholder",
    },
    expirationYYMM: "2511",
    scheduledEvents: [],
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusCode: "IssuedInactive",
    typeLabel: "Credit",
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    __typename: "Card",
  },
  {
    ID: "89b3e884-59eb-4c25-84ae-67caa5301539",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…6242)",
    limit: 545300,
    balance: 20000,
    cardBehavior: "standard",
    cardFormat: "virtual",
    firstName: "Name",
    lastName: "Card",
    cardholder: {
      firstName: "Name",
      lastName: "Card",
      __typename: "Cardholder",
    },
    expirationYYMM: "2611",
    scheduledEvents: [],
    last4: "6242",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusCode: "FraudBlocked",
    typeLabel: "Credit",
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    __typename: "Card",
  },
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbecb80",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 59933900,
    balance: 30000,
    cardBehavior: "standard",
    cardFormat: "physical",
    firstName: "Education",
    lastName: "My",
    cardholder: {
      firstName: "Education",
      lastName: "My",
      __typename: "Cardholder",
    },
    expirationYYMM: "2711",
    scheduledEvents: [],
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusCode: "Open",
    typeLabel: "Credit",
    isProvisioning: false,
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    __typename: "Card",
  },
  {
    ID: "950ec17b-2818-495c-a1c0-702e6bbegb80",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…9725)",
    limit: 66999900,
    balance: 100,
    cardBehavior: "standard",
    cardFormat: "physical",
    firstName: "Doe",
    lastName: "John",
    cardholder: {
      firstName: "Doe",
      lastName: "John",
      __typename: "Cardholder",
    },
    expirationYYMM: "2811",
    scheduledEvents: [],
    last4: "9725",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusCode: "Inactive",
    typeLabel: "Credit",
    isProvisioning: false,
    isActive: true,
    isAdminLocked: false,
    isPendingClose: false,
    __typename: "Card",
  },
  {
    ID: "89b3e884-59eb-4c25-84ae-67caa53015yd",
    orgID: "9ee28716-4f48-4253-8a73-b86963257401",
    cardholderID: "123",
    type: "credit",
    cardReferenceID: "376N33P233",
    displayLabel: "Credit (…6242)",
    limit: 445400,
    balance: 50000,
    cardBehavior: "standard",
    cardFormat: "virtual",
    firstName: "Doe",
    lastName: "JDoe",
    cardholder: {
      firstName: "Doe",
      lastName: "JDoe",
      __typename: "Cardholder",
    },
    expirationYYMM: "2911",
    scheduledEvents: [],

    last4: "6242",
    cardProgramInstanceID: "Q-919|DCSXF",
    reissued: null,
    statusCode: "IssuedInactive",
    typeLabel: "Credit",
    isProvisioning: false,
    isActive: false,
    isAdminLocked: false,
    isPendingClose: false,
    __typename: "Card",
  },
];

const myCardsMock = {
  items: myCards,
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

const getMyCardsSuccessMock = [
  {
    request: {
      query: GET_MY_CARDS,
      variables: {
        limit: MY_CARDS_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        sort: `date|asc`,
      },
    },
    result: {
      data: {
        myCards: myCardsMock,
      },
    },
  },
];

const getMyCardsEmptySuccessMock = [
  {
    request: {
      query: GET_MY_CARDS,
      variables: {
        limit: MY_CARDS_PAGE_LIMIT,
        status: `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`,
        sort: `date|asc`,
      },
    },
    result: {
      data: {
        myCards: {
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

const getMyCardsErrorMock = [
  {
    request: {
      query: GET_MY_CARDS,
    },
    error: new Error("some error"),
  },
];

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter initialEntries={[SPEND_CARDS]}>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <SpendMyCards {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

describe("SpendMyCards", () => {
  afterEach(async () => {
    await mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render list of cards", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const links = await findAllByTestId("my-cards-list");
    expect(links.length).toBe(myCardsMock.items.length);
  });

  it("should render empty list", async () => {
    const { findByTestId } = render(<TestComponent mocks={getMyCardsEmptySuccessMock} />);
    const emptyList = await findByTestId("empty-list");
    expect(emptyList).toBeInTheDocument();
  });

  it("should render error", async () => {
    const { findByTestId } = render(<TestComponent mocks={getMyCardsErrorMock} />);
    const error = await findByTestId("error-message");
    expect(error).toBeInTheDocument();
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render status correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const status = await findAllByTestId("card-status");

    expect(status[0]).toHaveTextContent("Not Activated");
    expect(status[1]).toHaveTextContent("Fraud Blocked");
    expect(status[2]).toHaveTextContent("Active");
    expect(status[3]).toHaveTextContent("Locked");
    expect(status[4]).toHaveTextContent("Not Activated");
  });

  it("should render limit correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const limit = await findAllByTestId("card-limit");

    expect(limit[0]).toHaveTextContent("$888,999");
    expect(limit[1]).toHaveTextContent("$5,453");
    expect(limit[2]).toHaveTextContent("$599,339");
    expect(limit[3]).toHaveTextContent("$669,999");
    expect(limit[4]).toHaveTextContent("$4,454");
  });

  it("should render balance correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const limit = await findAllByTestId("card-balance");

    expect(limit[0]).toHaveTextContent("$100.00");
    expect(limit[1]).toHaveTextContent("$200.00");
    expect(limit[2]).toHaveTextContent("$300.00");
    expect(limit[3]).toHaveTextContent("$1.00");
    expect(limit[4]).toHaveTextContent("$500.00");
  });

  it("should render names correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const names = await findAllByTestId("my-cards-name");

    names.forEach((name_, i) => {
      expect(name_).toHaveTextContent(`${myCards[i]?.firstName} ${myCards[i]?.lastName}`);
    });
  });

  it("should render last4 correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const last4 = await findAllByTestId("my-cards-last4");

    last4.forEach((element, i) => {
      expect(element).toHaveTextContent(`**** ${myCards[i]?.last4}`);
    });
  });

  it("should render expires date correctly", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const expiresDate = await findAllByTestId("my-cards-expires-date");

    expect(expiresDate[0]).toHaveTextContent("Expires 11/25");
    expect(expiresDate[1]).toHaveTextContent("Expires 11/26");
    expect(expiresDate[2]).toHaveTextContent("Expires 11/27");
    expect(expiresDate[3]).toHaveTextContent("Expires 11/28");
    expect(expiresDate[4]).toHaveTextContent("Expires 11/29");
  });

  it.skip("should render card details and button show details if card format is virtual", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const myCardsList = await findAllByTestId("my-cards-list");

    expect(
      myCardsList[0]?.querySelector('[data-testid="my-cards-details"]'),
    ).not.toBeInTheDocument();
    expect(
      myCardsList[0]?.querySelector('[data-testid="show-card-number-btn"]'),
    ).not.toBeInTheDocument();
    expect(myCardsList[1]?.querySelector('[data-testid="my-cards-details"]')).toBeInTheDocument();
    expect(
      myCardsList[1]?.querySelector('[data-testid="show-card-number-btn"]'),
    ).toBeInTheDocument();
    expect(
      myCardsList[2]?.querySelector('[data-testid="my-cards-details"]'),
    ).not.toBeInTheDocument();
    expect(
      myCardsList[2]?.querySelector('[data-testid="show-card-number-btn"]'),
    ).not.toBeInTheDocument();
    expect(
      myCardsList[3]?.querySelector('[data-testid="my-cards-details"]'),
    ).not.toBeInTheDocument();
    expect(
      myCardsList[3]?.querySelector('[data-testid="show-card-number-btn"]'),
    ).not.toBeInTheDocument();
    expect(myCardsList[4]?.querySelector('[data-testid="my-cards-details"]')).toBeInTheDocument();
    expect(
      myCardsList[4]?.querySelector('[data-testid="show-card-number-btn"]'),
    ).toBeInTheDocument();
  });

  it("should render active card button if card format is physical", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getMyCardsSuccessMock} />);
    const myCardsList = await findAllByTestId("my-cards-list");

    expect(within(myCardsList[0]!).getByTestId("activate-card-btn")).toBeInTheDocument();
    expect(within(myCardsList[1]!).queryByTestId("activate-card-btn")).not.toBeInTheDocument();
    expect(within(myCardsList[2]!).queryByTestId("activate-card-btn")).not.toBeInTheDocument();
    expect(within(myCardsList[3]!).queryByTestId("activate-card-btn")).not.toBeInTheDocument();
    expect(within(myCardsList[4]!).queryByTestId("activate-card-btn")).not.toBeInTheDocument();
  });

  it("active card button is clicable and open modal window", async () => {
    const { findAllByTestId, getByTestId, getByText } = render(
      <TestComponent mocks={getMyCardsSuccessMock} />,
    );
    const myCardsList = await findAllByTestId("my-cards-list");
    const activateCardButton = myCardsList[0]?.querySelector('[data-testid="activate-card-btn"]');

    expect(activateCardButton).toBeInTheDocument();

    if (activateCardButton) fireEvent.click(activateCardButton);

    expect(getByText("Activate CenterCard?")).toBeInTheDocument();

    const cancelBtn = getByTestId("cancel-dialog-btn");
    fireEvent.click(cancelBtn);

    expect(myCardsList[0]?.querySelector('[data-testid="activate-card-btn"]')).toBeInTheDocument();
  });
});
