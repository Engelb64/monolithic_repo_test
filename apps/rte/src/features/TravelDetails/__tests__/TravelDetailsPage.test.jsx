import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_PAGE_CONTEXT, PUT_TRAVEL_DETAILS } from "../../../common/useTravelDetails";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import Index from "../index";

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
  roles: [RoleCode.FM],
  toggles: [featureFlags.TRAVEL_DETAILS],
};

const mock = [
  {
    ID: "e9b5a8c9-db80-4e1e-96ad-871b5f01df24",
    lockedFields: [],
    fields: [
      {
        ID: "ce5b22ed-680f-48e6-9003-14f692786f23",
        referenceID: "396e3f56-0670-4cd0-a51f-3ffc3095be36",
        name: "Ticket number",
        isRequired: true,
        __typename: "SectionField",
      },
      {
        ID: "fcec9cb5-8af9-435b-820c-940aaf190e4c",
        referenceID: "68fc7a11-e6a6-42c4-b8f2-1b546da63350",
        name: "Booked on date",
        isRequired: false,
        __typename: "SectionField",
      },
    ],
    name: "Airfare",
    uiType: "airfare",
    __typename: "Section",
  },
];

const mocksRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        sections: mock,
      },
    },
  },
  {
    request: {
      query: PUT_TRAVEL_DETAILS,
      awaitRefetchQueries: true,
      variables: {
        sectionID: mock[0].ID,
        fieldID: mock[0].fields[0].ID,
        input: {
          isRequired: !mock[0].fields[0].isRequired,
        },
      },
    },
    result: {
      data: {
        updateFieldSection: {
          ID: mock[0].fields[0].ID,
          isRequired: !mock[0].fields[0].isRequired,
          __typename: "SectionField",
        },
      },
    },
  },
];

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <Index {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

describe("TravelDetailsPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
    const closeNotifierBtn = document.querySelectorAll(".ant-notification-notice-close");
    if (closeNotifierBtn.length) fireEvent.click(closeNotifierBtn[0]);
  });

  it("should render without crashing", async () => {
    const { findAllByText } = render(<TestComponent mocks={mocksRequests} />);
    await findAllByText("Travel Details");
  });

  it("should render correct table", async () => {
    const { findByText } = render(<TestComponent mocks={mocksRequests} />);
    await findByText(`Ticket number`);
    await findByText(`Booked on date`);
    await findByText(`Airfare`);
    await findByText(
      `For airfare, lodging, and car rental bookings, Center will provide additional information about the booking that may be helpful for travel policy and audit practices. In the case that such information is unavailable, use this configuration to customize which travel booking details employees will be required to enter before submitting an expense.`,
    );
  });

  it("should update field", async () => {
    const { findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const checkbox = await findByTestId("ticket number-checkbox");
    fireEvent.click(checkbox);
  });

  it("should send error", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent
        mocks={[
          mocksRequests[0],
          {
            request: {
              query: PUT_TRAVEL_DETAILS,
              awaitRefetchQueries: true,
              variables: {
                sectionID: mock[0].ID,
                fieldID: mock[0].fields[0].ID,
                input: {
                  isRequired: !mock[0].fields[0].isRequired,
                },
              },
            },
            error: {
              message: "GraphQL Error.",
            },
          },
        ]}
      />,
    );

    const checkbox = await findByTestId("ticket number-checkbox");
    fireEvent.click(checkbox);
    await findByText("Travel detail have been not changed.");
  });
});
