import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import localResolvers from "../../../services/graphql/resolvers";
import { TripOverview } from "../TripOverview";

const mockTrip = {
  ID: "42c2a3fe-b209-4d07-918b-1f2a69361d10",
  name: "Chi town 22",
  type: "Customer Onboarding",
  purpose: "LA conference omega1",
  startDateTime: "2022-12-29T00:00:00.000Z",
  endDateTime: "2023-02-02T23:59:59.000Z",
  status: "Completed",
  expenses: {
    ID: "42c2a3fe-b209-4d07-918b-1f2a69361d10",
    statuses: ["submitted", "readyToSubmit"],
    expenseCount: 2,
    spent: 4796754,
    bookingTypes: ["airfare", "vehicleRental"],
    __typename: "TripExpense",
  },
  __typename: "Trip",
};

const TestComponent = () => (
  <MemoryRouter>
    <MockedProvider mocks={[]} addTypename resolvers={localResolvers.resolvers}>
      <TripOverview trip={mockTrip} />
    </MockedProvider>
  </MemoryRouter>
);

describe("TripOverview component", () => {
  it("should render trip overview info", async () => {
    const { findByText } = render(<TestComponent />);

    expect(await findByText("Trip Overview")).toBeInTheDocument();
    expect(await findByText("LA conference omega1")).toBeInTheDocument();
    expect(await findByText("2 total expenses")).toBeInTheDocument();
    expect(await findByText("1 unsubmitted")).toBeInTheDocument();
  });
});
