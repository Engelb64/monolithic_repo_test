import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cloneDeep } from "lodash";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import InsetPageTemplate from "..";
import { cache as mockCache } from "../../../App";
import { CardActivationWizardProvider } from "../../../common/CardActivationWizardContext";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { CardExpirationProvider } from "../../../common/contexts/CardExpirationProvider";
import { UPDATE_USER_PHONE } from "../../../common/useAccountInfo";
import TopNav from "../../../components/TopNav";
import { ACTIVATE_CARD, FRAUD_ALERT } from "../../../services/graphql/mutations";
import { GET_ME_CARDS_AND_FRAUD } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { getPrimaryCard } from "../../../utils";
import { USERS } from "../../../utils/routes";

const ME = {
  ID: "63c166655b4f662d753c3cc6",
  fullName: "card decline notify",
  roles: [RoleCode.SP, RoleCode.EA],
  loginID: "scenaristkh+carddecline@gmail.com",
  avatarBackgroundColor: null,
  billingAddress: {
    address: "address1",
    address1: null,
    city: "city",
    state: "kh",
    postalCode: "61000",
    country: "USA",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  delegateOf: [],
  cardItems: [
    {
      ID: "663f8f12-9d42-451d-b4d9-e6a6e0d76b25",
      statusCode: "Closed",
      last4: "7245",
      typeLabel: "Credit",
      reissued: false,
      cardInfo: {
        activeState: false,
      },
      __typename: "Card",
    },
    {
      ID: "6f3664ff-08f8-4b92-93de-402eb2f108a4",
      statusCode: "IssuedInactive",
      last4: "5257",
      typeLabel: "Credit",
      reissued: false,
      cardInfo: {
        activeState: true,
      },
      __typename: "Card",
    },
  ],
  costCenters: [
    {
      ID: "677e3113-c772-4432-8ac4-624bdabe825b",
      __typename: "CostCenter",
    },
    {
      ID: "d991ab2e-a386-4bc3-91d1-4c1e471e7682",
      __typename: "CostCenter",
    },
  ],
  flags: null,
  phone: "3232323232",
  expenseHubConfiguredFields: null,
  organization: {
    ID: "97a6a44e-dc33-43a9-b4c6-54eadd2343aa",
    name: "Bug Bash 1",
    timeZone: "America/Chicago",
    createdOn: "2022-01-05T22:41:53.443Z",
    currencyCode: "USD",
    partnerFields: {
      spotnana: null,
      test: null,
      __typename: "TravelPartners",
    },
    shippingAddress: {
      address1: "500 108TH AVENUE NE SUITE 2150",
      address2: "Suite 2150",
      city: "Bellevue",
      state: "WA",
      postalCode: "98004",
      country: "USA",
      __typename: "Address",
    },
    cardPrograms: [],
    __typename: "Organization",
  },
  toggles: [],
  __typename: "User",
};

const mockPhoneNumber = "0123456789";

const errorResponse = jest.fn(() => ({
  data: { activateCard: null },
  errors: [
    {
      message: "Invalid request. Last 4 digits do not match.",
      errorType: "400",
      data: null,
      errorInfo: null,
      path: ["activateCard"],
      locations: [{ line: 2, column: 3, sourceName: "GraphQL request" }],
    },
  ],
}));
const successResponse = jest.fn(() => ({ data: { activateCard: "success" } }));

const activateCardMock = [
  {
    request: {
      query: ACTIVATE_CARD,
      variables: {
        cardID: ME.cardItems[1].ID,
        last4: ME.cardItems[1].last4,
      },
    },
    result: successResponse,
  },
  {
    request: {
      query: ACTIVATE_CARD,
      variables: {
        cardID: ME.cardItems[1].ID,
        last4: "0123",
      },
    },
    result: errorResponse,
  },
  {
    request: {
      query: GET_ME_CARDS_AND_FRAUD,
      awaitRefetchQueries: true,
      variables: {
        limit: 25,
      },
    },
    result: {
      data: {
        me: {
          ID: ME.ID,
          cardItems: ME.cardItems.map((item) => {
            if (item.statusCode === "IssuedInactive") {
              return { ...item, statusCode: "Open" };
            }
            return item;
          }),
          fraudEnrolled: false,
          phone: "",
          __typename: "User",
        },
      },
    },
  },
];

jest.mock("../../../services/rest/hris");
jest.mock("../../../services/rest/api");
const renderTopNav = () => {
  const location = { pathname: "/mycard/overview" };
  return <TopNav location={location} />;
};
const TestComponent = ({ mocks, me }) => (
  <MemoryRouter initialEntries={[USERS]}>
    <QueryClientProvider client={new QueryClient()}>
      <MockedProvider
        cache={mockCache}
        resolvers={localResolvers.resolvers}
        mocks={mocks}
        addTypename
      >
        <AuthUserContext.Provider value={me}>
          <CardActivationWizardProvider>
            <CardExpirationProvider me={ME}>
              <InsetPageTemplate me={me} header={renderTopNav()}>
                <div>Mock children component</div>
              </InsetPageTemplate>
            </CardExpirationProvider>
          </CardActivationWizardProvider>
        </AuthUserContext.Provider>
      </MockedProvider>
    </QueryClientProvider>
  </MemoryRouter>
);

describe("InsetPageTemplate component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={activateCardMock} me={ME} />);
    expect(getByText("Mock children component")).toBeInTheDocument();
  });

  it("should render blue line notification and popup if primary card not activated", async () => {
    const { getByText } = render(<TestComponent mocks={activateCardMock} me={ME} />);
    const primaryCard = getPrimaryCard(ME.cardItems);
    expect(primaryCard.last4).toEqual("5257");
    const blueLineSpan = getByText(
      "Your CenterCard is not yet activated. Click to activate it now!",
    );
    expect(blueLineSpan).toBeInTheDocument();
    expect(blueLineSpan.parentNode).toHaveStyleRule("display", "flex");
    expect(getByText("Activate CenterCard?")).toBeInTheDocument();
  });

  it("should not render blue banner and popup if primary card activated", async () => {
    const me = cloneDeep(ME);
    me.cardItems[1].statusCode = "Open";
    render(<TestComponent mocks={activateCardMock} me={me} />);
    const primaryCard = getPrimaryCard(me.cardItems);
    expect(primaryCard.last4).toEqual("5257");

    const bannerText = "Your CenterCard is not yet activated. Click to activate it now!";
    const popUpText = "Activate CenterCard?";
    const expectedError = "Unable to find an element";
    expect(() => screen.getByText(bannerText)).toThrow(expectedError);
    expect(() => screen.getByText(popUpText)).toThrow(expectedError);
  });

  it("should pass all steps", async () => {
    const { getByText, getByTestId } = render(<TestComponent mocks={activateCardMock} me={ME} />);
    const primaryCard = getPrimaryCard(ME.cardItems);
    expect(primaryCard.last4).toEqual("5257");
    const blueLineSpan = getByText(
      "Your CenterCard is not yet activated. Click to activate it now!",
    );
    expect(blueLineSpan).toBeInTheDocument();
    expect(blueLineSpan.parentNode).toHaveStyleRule("display", "flex");
    expect(getByText("Activate CenterCard?")).toBeInTheDocument();
    const nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);
    const nextStepPopupTitle = getByText("Connect CenterCard");
    expect(nextStepPopupTitle).toBeInTheDocument();
    const modalWrapper = nextStepPopupTitle.closest(".ant-modal-body");

    const changeInputValue = (index, newValue) => {
      const inputsCollection = modalWrapper.querySelectorAll("input.ant-input");
      fireEvent.change(inputsCollection[index], {
        target: { value: newValue },
      });
    };
    changeInputValue(0, 0);
    changeInputValue(1, 1);
    changeInputValue(2, 2);
    changeInputValue(3, 3);

    await waitFor(() => expect(errorResponse).toHaveBeenCalled());
    const inputsCollection = modalWrapper.querySelectorAll("input.ant-input");
    const inputsWrapper = inputsCollection[0].parentNode;
    expect(inputsWrapper.className).toContain("errored");
    expect(inputsCollection.length).toEqual(4);
    changeInputValue(0, 5);
    changeInputValue(1, 2);
    changeInputValue(2, 5);
    changeInputValue(3, 7);
    await waitFor(() => expect(successResponse).toHaveBeenCalled());
  });

  it("should render card activation without phone", async () => {
    const ME_WITHOUT_PHONE = {
      ...ME,
      phone: "",
      fraudEnrolled: false,
    };
    const activateCardWithoutPhoneMock = [
      ...activateCardMock,
      {
        request: {
          query: UPDATE_USER_PHONE,
          awaitRefetchQueries: true,
          variables: {
            id: ME_WITHOUT_PHONE.ID,
            input: {
              phone: mockPhoneNumber,
            },
          },
        },
        result: {
          data: {
            updateUser: {
              ID: ME_WITHOUT_PHONE.ID,
              phone: mockPhoneNumber,
              __typename: "User",
            },
          },
        },
      },
      {
        request: {
          query: FRAUD_ALERT,
          awaitRefetchQueries: true,
          variables: {
            enable: true,
          },
        },
        result: {
          data: { fraudAlert: {} },
        },
      },
      {
        request: {
          query: GET_ME_CARDS_AND_FRAUD,
          awaitRefetchQueries: true,
          variables: {
            limit: 25,
          },
        },
        result: {
          data: {
            me: {
              ID: ME.ID,
              cardItems: ME.cardItems.map((item) => {
                if (item.statusCode === "IssuedInactive") {
                  return { ...item, statusCode: "Open" };
                }
                return item;
              }),
              phone: mockPhoneNumber,
              fraudEnrolled: true,
              __typename: "User",
            },
          },
        },
      },
    ];
    const { getByText, getByTestId, findByText, rerender } = render(
      <TestComponent mocks={activateCardWithoutPhoneMock} me={ME_WITHOUT_PHONE} />,
    );
    const primaryCard = getPrimaryCard(ME.cardItems);
    expect(primaryCard.last4).toEqual("5257");
    const blueLineSpan = getByText(
      "Your CenterCard is not yet activated. Click to activate it now!",
    );
    expect(blueLineSpan).toBeInTheDocument();
    expect(blueLineSpan.parentNode).toHaveStyleRule("display", "flex");
    expect(getByText("Activate CenterCard?")).toBeInTheDocument();
    let nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);
    const nextStepPopupTitle = getByText("Connect CenterCard");
    expect(nextStepPopupTitle).toBeInTheDocument();
    const modalWrapper = nextStepPopupTitle.closest(".ant-modal-body");

    const inputsCollection = modalWrapper.querySelectorAll("input.ant-input");
    const changeInputValue = (index, newValue) => {
      const inputsCollectionValue = modalWrapper.querySelectorAll("input.ant-input");
      fireEvent.change(inputsCollectionValue[index], {
        target: { value: newValue },
      });
    };
    expect(inputsCollection.length).toEqual(4);
    changeInputValue(0, 5);
    changeInputValue(1, 2);
    changeInputValue(2, 5);
    changeInputValue(3, 7);
    await waitFor(() => expect(successResponse).toHaveBeenCalled());
    rerender(
      <TestComponent
        mocks={activateCardWithoutPhoneMock}
        me={{
          ...ME_WITHOUT_PHONE,
          cardItems: ME.cardItems.map((item) => {
            if (item.statusCode === "IssuedInactive") {
              return { ...item, statusCode: "Open" };
            }
            return item;
          }),
        }}
      />,
    );
    const cardActiveSuccessfullyLabel = await findByText("Card activated successfully!");
    expect(cardActiveSuccessfullyLabel).toBeInTheDocument();
    const cardActivateSuccessfullyBody = getByText(
      "You may now start using your CenterCard to make transactions. Continue to enable fraud alerts.",
    );
    expect(cardActivateSuccessfullyBody).toBeInTheDocument();
    nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);

    const enableFraudLabel = await findByText("Enable fraud alerts");
    expect(enableFraudLabel).toBeInTheDocument();
    const enableFraudBody = getByText(
      "Enter your phone number to receive text alerts when there is a potential fraud associated with one of your Center cards.",
    );
    expect(enableFraudBody).toBeInTheDocument();
    const enableFraudNote = getByText("You can enable fraud alerts anytime later.");
    expect(enableFraudNote).toBeInTheDocument();
    const countryBtn = getByTestId("select-country-btn");
    expect(countryBtn).toBeInTheDocument();
    const phoneInput = getByTestId("phone-input");
    expect(phoneInput).toBeInTheDocument();
    fireEvent.click(countryBtn);

    const countrySelect = getByText("Search for a country");
    expect(countrySelect).toBeInTheDocument();
    const canadaOption = getByText("Canada");
    fireEvent.click(canadaOption);
    const newPhoneInput = getByTestId("phone-input");
    expect(newPhoneInput).toBeInTheDocument();

    fireEvent.change(newPhoneInput, {
      target: { value: mockPhoneNumber },
    });
    nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);

    const enableFraudConfirmBodyPart = await findByText("57911");
    expect(enableFraudConfirmBodyPart).toBeInTheDocument();
    const enableFraudConfirmLabel = getByText("Enable fraud alerts");
    expect(enableFraudConfirmLabel).toBeInTheDocument();
    const finishBtn = getByTestId("finish-dialog-btn");
    fireEvent.click(finishBtn);
  });

  it("should render card activation with phone without fraud", async () => {
    const ME_WITHOUT_FRAUD = {
      ...ME,
      phone: "1234567890",
      fraudEnrolled: false,
    };
    const activateCardWithoutPhoneMock = [
      ...activateCardMock,
      {
        request: {
          query: FRAUD_ALERT,
          awaitRefetchQueries: true,
          variables: {
            enable: true,
          },
        },
        result: {
          data: { fraudAlert: {} },
        },
      },
      {
        request: {
          query: GET_ME_CARDS_AND_FRAUD,
          awaitRefetchQueries: true,
          variables: {
            limit: 25,
          },
        },
        result: {
          data: {
            me: {
              ID: ME.ID,
              cardItems: ME.cardItems.map((item) => {
                if (item.statusCode === "IssuedInactive") {
                  return { ...item, statusCode: "Open" };
                }
                return item;
              }),
              fraudEnrolled: true,
              phone: "1234567890",
              __typename: "User",
            },
          },
        },
      },
    ];
    const { getByText, getByTestId, findByText } = render(
      <TestComponent mocks={activateCardWithoutPhoneMock} me={ME_WITHOUT_FRAUD} />,
    );
    const primaryCard = getPrimaryCard(ME.cardItems);
    expect(primaryCard.last4).toEqual("5257");
    const blueLineSpan = getByText(
      "Your CenterCard is not yet activated. Click to activate it now!",
    );
    expect(blueLineSpan).toBeInTheDocument();
    expect(blueLineSpan.parentNode).toHaveStyleRule("display", "flex");
    expect(getByText("Activate CenterCard?")).toBeInTheDocument();
    const nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);
    const nextStepPopupTitle = getByText("Connect CenterCard");
    expect(nextStepPopupTitle).toBeInTheDocument();
    const modalWrapper = nextStepPopupTitle.closest(".ant-modal-body");

    const inputsCollection = modalWrapper.querySelectorAll("input.ant-input");
    const changeInputValue = (index, newValue) => {
      const inputsCollectionValue = modalWrapper.querySelectorAll("input.ant-input");
      fireEvent.change(inputsCollectionValue[index], {
        target: { value: newValue },
      });
    };
    expect(inputsCollection.length).toEqual(4);
    changeInputValue(0, 5);
    changeInputValue(1, 2);
    changeInputValue(2, 5);
    changeInputValue(3, 7);
    await waitFor(() => expect(successResponse).toHaveBeenCalled());

    const enableFraudLabel = await findByText("Enable fraud alerts");
    expect(enableFraudLabel).toBeInTheDocument();
    const phoneLabel = getByText("+1 (123) 456-7890");
    expect(phoneLabel).toBeInTheDocument();
    const enableFraudConfirmBodyPart = getByText("57911");
    expect(enableFraudConfirmBodyPart).toBeInTheDocument();

    const finishBtn = getByTestId("finish-dialog-btn");
    fireEvent.click(finishBtn);
  });

  it("should render card activation with phone with fraud", async () => {
    const ME_WITH_FRAUD = {
      ...ME,
      phone: "1234567890",
      fraudEnrolled: true,
    };
    const { getByText, getByTestId, findByText } = render(
      <TestComponent mocks={activateCardMock} me={ME_WITH_FRAUD} />,
    );
    const primaryCard = getPrimaryCard(ME.cardItems);
    expect(primaryCard.last4).toEqual("5257");
    const blueLineSpan = getByText(
      "Your CenterCard is not yet activated. Click to activate it now!",
    );
    expect(blueLineSpan).toBeInTheDocument();
    expect(blueLineSpan.parentNode).toHaveStyleRule("display", "flex");
    expect(getByText("Activate CenterCard?")).toBeInTheDocument();
    const nextBtn = getByTestId("next-dialog-btn");
    fireEvent.click(nextBtn);
    const nextStepPopupTitle = getByText("Connect CenterCard");
    expect(nextStepPopupTitle).toBeInTheDocument();
    const modalWrapper = nextStepPopupTitle.closest(".ant-modal-body");

    const inputsCollection = modalWrapper.querySelectorAll("input.ant-input");
    const changeInputValue = (index, newValue) => {
      const inputsCollectionValue = modalWrapper.querySelectorAll("input.ant-input");
      fireEvent.change(inputsCollectionValue[index], {
        target: { value: newValue },
      });
    };
    expect(inputsCollection.length).toEqual(4);
    changeInputValue(0, 5);
    changeInputValue(1, 2);
    changeInputValue(2, 5);
    changeInputValue(3, 7);
    await waitFor(() => expect(successResponse).toHaveBeenCalled());

    const enableFraudLabel = await findByText("Enable fraud alerts");
    expect(enableFraudLabel).toBeInTheDocument();
    const phoneLabel = getByText("+1 (123) 456-7890");
    expect(phoneLabel).toBeInTheDocument();
    const enableFraudConfirmBodyPart = getByText("57911");
    expect(enableFraudConfirmBodyPart).toBeInTheDocument();

    const finishBtn = getByTestId("finish-dialog-btn");
    fireEvent.click(finishBtn);
  });
});
