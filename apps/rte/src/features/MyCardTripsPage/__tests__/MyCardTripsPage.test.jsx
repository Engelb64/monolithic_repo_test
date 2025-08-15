import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import MyTripsPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  GET_CATEGORY_VALUES,
  GET_PAGE_CONTEXT,
  GET_TRIP_TYPES_VALUES,
} from "../../../common/useTripTypes";
import { CREATE_TRIP } from "../../../services/graphql/mutations";
import { GET_TRIPS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";

const authUserMock = {
  ID: "808",
  fullName: "Israel Kaʻanoʻi Kamakawiwoʻole",
  delegateOf: [],
  toggles: [featureFlags.TRIPS_HUB],
  roles: [RoleCode.FM],
  organization: {
    ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  },
  __typename: "User",
};

const mockCategories = [
  {
    name: "test1",
    ID: "1",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test2",
    ID: "2",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test3",
    ID: "3",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    name: "test4",
    ID: "4",
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
];

const mockTripType = [
  {
    ID: "mockFirsTripType",
    name: "Firs Trip Type",
    category: mockCategories[0].ID,
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockSecondTripType",
    name: "Second Trip Type",
    category: mockCategories[1].ID,
    isDeleted: true,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockThirdTripType",
    name: "Third Trip Type",
    category: mockCategories[2].ID,
    isDeleted: false,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "mockFourthTripType",
    name: "Fourth Trip Type",
    category: mockCategories[3].ID,
    isDeleted: true,
    __typename: "ExpenseFieldValue",
  },
];

const tripTypeField = {
  ID: "33a32697-c5f6-4353-8b4b-209924227cae",
  name: "Trip Type",
  property: "fields.travel.tripTypeID",
  __typename: "ExpenseField",
};

const tripTypeCategoryField = {
  ID: "46a6fddf-97c5-442e-87f7-a07cd1ba2895",
  name: "Trip Type Categories",
  property: "fields.travel.tripTypeCategory",
  __typename: "ExpenseField",
};

const mockNewTripType = {
  ID: "Test",
  name: "TEST",
  category: mockCategories[0].ID,
  isDeleted: false,
  __typename: "ExpenseFieldValue",
};

const mockGetTrips = {
  request: {
    query: GET_TRIPS,
    fetchPolicy: "network-only",
    nextFetchPolicy: "cache-first",
    variables: {
      userid: authUserMock.ID,
      withExpenses: true,
      sort: "startDateTime|desc",
    },
  },
  result: {
    data: {
      trips: [
        {
          ID: "testId",
          name: "Test-Trip-Name",
          purpose: "Test-Purpose",
          type: "test",
          startDateTime: "2019-11-20T19:29:12.000Z",
          endDateTime: "2019-11-21T19:29:12.000Z",
          groupEventID: null,
          userID: authUserMock.ID,
          status: "Completed",
          expenses: {
            ID: "testId",
            statuses: ["submitted"],
            expenseCount: 1,
            spent: 999,
            bookingTypes: ["airfare"],
            __typename: "TripExpense",
          },
          __typename: "Trip",
        },
      ],
    },
  },
};

const mocksRequests = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
    },
    result: {
      data: {
        expenseFields: [tripTypeField, tripTypeCategoryField],
        __typename: "ExpenseFields",
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockTripType,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_CATEGORY_VALUES,
      variables: {
        fieldID: tripTypeCategoryField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockCategories,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_TRIP_TYPES_VALUES,
      variables: {
        fieldID: tripTypeField.ID,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: [...mockTripType, mockNewTripType],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  { ...mockGetTrips },
];

const TestComponent = ({ mocks = [] }) => (
  <MemoryRouter>
    <MockedProvider
      mocks={[...mocksRequests, ...mocks]}
      addTypename
      resolvers={localResolvers.resolvers}
    >
      <AuthUserContext.Provider value={authUserMock}>
        <MyTripsPage />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </MemoryRouter>
);

describe("MyTripsPage component", () => {
  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent />);
    expect(await findByText("Trips")).toBeInTheDocument();
  });

  it("should render list of trips", async () => {
    const { findByText } = render(<TestComponent />);
    expect(await findByText("Test-Trip-Name")).toBeInTheDocument();
    expect(await findByText("Test-Purpose")).toBeInTheDocument();
  });

  it('should render "Create a new trip" button and modal after click by button', async () => {
    const { findByText, container } = render(<TestComponent />);
    expect(await findByText("Create a new trip")).toBeInTheDocument();

    const createTripBtn = container.querySelector("#create_trip-button-id");
    fireEvent.click(createTripBtn);
    await wait();
    expect(await findByText("Trip purpose")).toBeInTheDocument();
  });

  it("check validation on Create new trip modal", async () => {
    const { findByText, findByTestId, findByLabelText, container } = render(<TestComponent />);
    expect(await findByText("Create a new trip")).toBeInTheDocument();

    const createTripBtn = container.querySelector("#create_trip-button-id");
    fireEvent.click(createTripBtn);
    await wait();

    const submitButton = await findByTestId("Create Trip");
    fireEvent.click(submitButton);

    expect(await findByText("Enter a name for your trip")).toBeInTheDocument();
    expect(await findByText("Enter a type for your trip")).toBeInTheDocument();
    expect(await findByText("Select a date range")).toBeInTheDocument();

    const tripName = await findByLabelText("Trip name");
    expect(tripName).toBeInTheDocument();

    fireEvent.change(tripName, {
      target: {
        value: `Test Trip`,
      },
    });

    expect(await findByText("Enter a name for your trip")).not.toBeInTheDocument();
  });

  it("submit Create trip modal with success", async () => {
    // TODO: find a way for mocked response to use same dates that are later selected using date picker
    // Find out why test does not fail even though CREATE_TRIP request fails with "no more mocked responses"
    const { findByText, findByTestId, findByLabelText, findByRole, queryAllByRole, container } =
      render(
        <TestComponent
          mocks={[
            {
              request: {
                query: CREATE_TRIP,
                variables: {
                  input: {
                    endDateTime: "2023-03-27T23:59:59-05:00",
                    name: "Test Trip",
                    purpose: "",
                    startDateTime: "2023-03-26T00:00:00-05:00",
                    type: "Firs Trip Type",
                  },
                  orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
                },
              },
              result: {
                data: {
                  createTrip: {
                    ID: "TEST",
                    endDateTime: "2023-03-27T23:59:59-05:00",
                    groupEventID: null,
                    name: "Test Trip",
                    purpose: "",
                    startDateTime: "2023-03-26T00:00:00-05:00",
                    type: "Firs Trip Type",
                    userID: "test",
                    __typename: "Trip",
                  },
                },
              },
            },
            { ...mockGetTrips },
          ]}
        />,
      );
    expect(await findByText("Create a new trip")).toBeInTheDocument();

    const createTripBtn = container.querySelector("#create_trip-button-id");
    fireEvent.click(createTripBtn);
    await wait();

    const tripName = await findByLabelText("Trip name");
    fireEvent.change(tripName, {
      target: {
        value: `Test Trip`,
      },
    });

    const tripType = await findByRole("combobox");
    expect(tripType).toBeInTheDocument();
    fireEvent.click(tripType);
    const options = queryAllByRole("option");
    fireEvent.click(options[0]);

    const dateRangeField = await findByText("Trip dates");
    expect(dateRangeField).toBeInTheDocument();
    const dateRangeTilde = await findByText("~");
    fireEvent.click(dateRangeTilde);

    const items = queryAllByRole("gridcell");
    fireEvent.click(items[0]);
    fireEvent.click(items[1]);

    const submitButton = await findByTestId("Create Trip");
    fireEvent.click(submitButton);

    const notifier = await findByText("Trip was created.");
    expect(notifier).toBeInTheDocument();
  });

  it("submit Create trip modal with error", async () => {
    // TODO: find a way for mocked response to use same dates that are later selected using date picker
    const { findByText, findByTestId, findByLabelText, findByRole, queryAllByRole, container } =
      render(
        <TestComponent
          mocks={[
            {
              request: {
                query: CREATE_TRIP,
                variables: {
                  input: {
                    endDateTime: "2023-03-27T23:59:59-05:00",
                    name: "Test Trip",
                    purpose: "",
                    startDateTime: "2023-03-26T00:00:00-05:00",
                    type: "Firs Trip Type",
                  },
                  orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
                },
              },
              error: {
                message: "GraphQL Error.",
              },
            },
          ]}
        />,
      );

    const createTripBtn = container.querySelector("#create_trip-button-id");
    fireEvent.click(createTripBtn);
    await wait();

    const tripName = await findByLabelText("Trip name");
    fireEvent.change(tripName, {
      target: {
        value: `Test Trip`,
      },
    });

    const tripType = await findByRole("combobox");
    expect(tripType).toBeInTheDocument();
    fireEvent.click(tripType);
    const options = queryAllByRole("option");
    fireEvent.click(options[0]);

    const dateRangeField = await findByText("Trip dates");
    expect(dateRangeField).toBeInTheDocument();
    const dateRangeTilde = await findByText("~");
    fireEvent.click(dateRangeTilde);

    const items = queryAllByRole("gridcell");
    fireEvent.click(items[0]);
    fireEvent.click(items[1]);

    const submitButton = await findByTestId("Create Trip");
    fireEvent.click(submitButton);

    const notifier = await findByText("Failed to create a trip. Please try again.");
    expect(notifier).toBeInTheDocument();
  });
});
