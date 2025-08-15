import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { GET_POLICY_RULE_GROUP } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { ExternalPolicy } from "../ExternalPolicy";

const mockPolicyGroup = {
  request: {
    query: GET_POLICY_RULE_GROUP,
    fetchPolicy: "network-only",
    variables: {
      policyID: "ca0d181f-75b5-4131-a36b-4a82d08f7b6b",
    },
  },
  result: {
    data: {
      travelPolicyRuleGroup: [
        {
          ID: "9c48704b-18f3-41b1-a9a3-3ef3f0ff680d",
          name: "Car rental policy",
          type: "vehicleRental",
          tmcType: "spotnana",
          policyID: "ca0d181f-75b5-4131-a36b-4a82d08f7b6b",
          rules: [
            {
              conditions: [
                {
                  operator: "exists",
                  property: "fields.travel.booking.vehicleRental[*].rentalClassType",
                  value: true,
                  __typename: "TravelPolicyRuleCondition",
                },
                {
                  operator: "nof",
                  property: "fields.travel.booking.vehicleRental[*].rentalClassType",
                  value: JSON.stringify(["ECONOMY", "COMPACT", "STANDARD"]),
                  __typename: "TravelPolicyRuleCondition",
                },
              ],
              description: "Allowed Car Types",
              if: "all",
              __typename: "TravelPolicyRule",
            },
            {
              conditions: [
                {
                  operator: "gt",
                  property: "fields.forex.billingCurrency.amountRaw",
                  value: 200,
                  __typename: "TravelPolicyRuleCondition",
                },
              ],
              description: "Max car price per number of days",
              if: "all",
              __typename: "TravelPolicyRule",
            },
          ],
          __typename: "TravelPolicyRuleGroup",
        },
        {
          ID: "e0ff94dd-343e-430f-ad25-f288eb2de598",
          name: "Hotel policy",
          type: "hotel",
          tmcType: "spotnana",
          policyID: "ca0d181f-75b5-4131-a36b-4a82d08f7b6b",
          rules: [
            {
              description: "Max price of a hotel booking",
              conditions: [
                {
                  value: "600",
                  operator: "gt",
                  property: "fields.forex.billingCurrency.amountRaw",
                  __typename: "TravelPolicyRuleCondition",
                },
              ],
              __typename: "TravelPolicyRule",
            },
          ],
          __typename: "TravelPolicyRuleGroup",
        },
        {
          ID: "7165959e-cefc-46d4-9500-39f64f0164e9",
          name: "Airfare policy",
          type: "airfare",
          tmcType: "spotnana",
          policyID: "ca0d181f-75b5-4131-a36b-4a82d08f7b6b",
          rules: [
            {
              description: "Max price of flight booking",
              conditions: [
                {
                  value: "600",
                  operator: "gt",
                  property: "fields.forex.billingCurrency.amountRaw",
                  __typename: "TravelPolicyRuleCondition",
                },
              ],
              __typename: "TravelPolicyRule",
            },
          ],
          __typename: "TravelPolicyRuleGroup",
        },
      ],
    },
    loading: false,
  },
};

const mocksRequests = [{ ...mockPolicyGroup }];

const policy = {
  ID: "ca0d181f-75b5-4131-a36b-4a82d08f7b6b",
  sourceIDs: [
    { sourceID: { ID: "7165959e-cefc-46d4-9500-39f64f0164e9" } },
    { sourceID: { ID: "e0ff94dd-343e-430f-ad25-f288eb2de598" } },
    { sourceID: { ID: "9c48704b-18f3-41b1-a9a3-3ef3f0ff680d" } },
  ],
};

const TestComponent = ({ mocks = [] }) => (
  <MemoryRouter>
    <MockedProvider
      mocks={[...mocksRequests, ...mocks]}
      addTypename
      resolvers={localResolvers.resolvers}
    >
      <ExternalPolicy policy={policy} />
    </MockedProvider>
  </MemoryRouter>
);

describe("ExternalPolicy component", () => {
  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent />);
    expect(await findByText("Flight")).toBeInTheDocument();
    expect(await findByText("Lodging")).toBeInTheDocument();
    expect(await findByText("Car Rental")).toBeInTheDocument();
  });

  it("should render booking sections", async () => {
    const { findByText } = render(<TestComponent />);
    expect(await findByText("Maximum price per booking")).toBeInTheDocument();
    expect(
      await findByText("Flights above the price would be marked out of policy."),
    ).toBeInTheDocument();
    expect(await findByText("Highest cabin class - Domestic flights")).toBeInTheDocument();
    expect(
      await findByText("Domestic flights above this class would be marked out of policy."),
    ).toBeInTheDocument();
    expect(await findByText("Highest cabin class - International flights")).toBeInTheDocument();
    expect(
      await findByText("International flights above this class would be marked out of policy."),
    ).toBeInTheDocument();
    expect(await findByText("Highest cabin class - Overnight")).toBeInTheDocument();
    expect(
      await findByText("Overnight flights above this class would be marked out of policy."),
    ).toBeInTheDocument();
    expect(await findByText("Booking window")).toBeInTheDocument();
    expect(
      await findByText("Number of days before departure a flight becomes out of policy."),
    ).toBeInTheDocument();
    expect(await findByText("Maximum average price per night")).toBeInTheDocument();
    expect(
      await findByText(
        "If the average nightly rate is above this price, booking would be marked out of policy.",
      ),
    ).toBeInTheDocument();
    expect(await findByText("Maximum price per day")).toBeInTheDocument();
    expect(
      await findByText(
        "Rental with the average daily rate above this price would be marked out of policy.",
      ),
    ).toBeInTheDocument();
    expect(await findByText("Allowed car categories")).toBeInTheDocument();
    expect(await findByText("The types of cars that are in policy.")).toBeInTheDocument();
    expect(await findByText("Economy, Compact, Standard")).toBeInTheDocument();
  });
});
