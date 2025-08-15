import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";

import { cache as mockCache } from "../../../../App";
import AuthUserContext from "../../../../common/contexts/AuthUserContext";
import { SPEND_BY } from "../../../../services/graphql/queries";
import localResolvers from "../../../../services/graphql/resolvers";
import SpendByCustomFields from "../SpendByCustomFields";

const customFieldsMock = [
  {
    description: "Project Name",
    property: "customFields.projectName",
  },
  {
    description: "Trip Name",
    property: "customFields.tripName",
  },
];

const spendByCostCenterMock = [
  {
    ID: "1",
    key: "1",
    label: "Cost Center 1",
    amount: 10,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
  {
    ID: "2",
    key: "2",
    label: "Cost Center 2",
    amount: 50,
    expenseCount: 2,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByExpenseTypeMock = [
  {
    ID: "1",
    key: "1",
    label: "Expense Type 1",
    amount: 10,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
  {
    ID: "2",
    key: "2",
    label: "Expense Type 2",
    amount: 50,
    expenseCount: 2,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByProjectNameMock = [
  {
    ID: "1",
    key: "1",
    label: "Project 1",
    amount: 10,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
  {
    ID: "2",
    key: "2",
    label: "Project 2",
    amount: 50,
    expenseCount: 2,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByTripNameMock = [
  {
    ID: "1",
    key: "1",
    label: "Trip 1",
    amount: 10,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
  {
    ID: "2",
    key: "2",
    label: "Trip 2",
    amount: 50,
    expenseCount: 2,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const getSpendBySuccessMock = [
  {
    request: {
      query: SPEND_BY,
      variables: {
        path: "costcenter",
        pivotType: "costcenter",
      },
    },
    result: {
      data: {
        spendBy: spendByCostCenterMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        path: "expensetype",
        pivotType: "expensetype",
      },
    },
    result: {
      data: {
        spendBy: spendByExpenseTypeMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        path: "customFields.projectName",
        pivotType: "customFields.projectName",
      },
    },
    result: {
      data: {
        spendBy: spendByProjectNameMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        path: "customFields.tripName",
        pivotType: "customFields.tripName",
      },
    },
    result: {
      data: {
        spendBy: spendByTripNameMock,
      },
    },
  },
];

const TestComponent = ({ mocks, ...rest }) => (
  <AuthUserContext.Provider value={{ organization: { currencyCode: "USD" } }}>
    <MockedProvider
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      mocks={mocks}
      addTypename
    >
      <SpendByCustomFields {...rest} />
    </MockedProvider>
  </AuthUserContext.Provider>
);

describe("InsightsPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });
  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent customFields={[]} />);
    expect(getByText("Spend by Custom Field")).toBeInTheDocument();
  });

  it("should render list of custom fields in the dropdown", async () => {
    const { findByTestId, findAllByRole } = render(
      <TestComponent mocks={getSpendBySuccessMock} customFields={customFieldsMock} />,
    );
    const select = await findByTestId("custom-fields-dropdown");
    fireEvent.click(select);

    const options = await findAllByRole("option");
    expect(options.length).toBe(2);
  });

  it("should render data of the default selected custom field", async () => {
    const { getByTestId } = render(
      <TestComponent mocks={getSpendBySuccessMock} customFields={customFieldsMock} />,
    );
    await wait();
    const { getByText, getAllByTestId } = within(getByTestId("dashboard-table"));
    const labels = getAllByTestId("bar-chart-table-label-col");
    expect(labels.length).toBe(2);
    expect(getByText("Project 1")).toBeInTheDocument();
    expect(getByText("Project 2")).toBeInTheDocument();
  });

  it("should render data of the selected custom field", async () => {
    const { findByTestId, findAllByRole } = render(
      <TestComponent mocks={getSpendBySuccessMock} customFields={customFieldsMock} />,
    );
    const select = await findByTestId("custom-fields-dropdown");
    fireEvent.click(select);

    const options = await findAllByRole("option");
    expect(options.length).toBe(2);

    fireEvent.click(options[1]);

    const { getByText, getAllByTestId } = within(await findByTestId("dashboard-table"));
    const labels = getAllByTestId("bar-chart-table-label-col");
    expect(labels.length).toBe(2);
    expect(getByText("Trip 1")).toBeInTheDocument();
    expect(getByText("Trip 2")).toBeInTheDocument();
  });
});
