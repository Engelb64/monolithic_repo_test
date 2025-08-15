import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { cloneDeep } from "lodash";

import { convertToDollars, formatNumber } from "@core/ui-legacy/utils";

import ExpenseErpExportDetails, { GET_EXPENSES_BY_IDS } from "..";
import AuthUserContext from "../../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../../common/contexts/ERPConnectorsContext";
import localResolvers from "../../../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../../../utils/erp";
import { constructRoute, EXPENSEHUB_EXPENSE_DETAILS } from "../../../../utils/routes";

// MOCK AutoSizer as doesn't play nice with JSDom
jest.mock("react-virtualized-auto-sizer", () => ({ children }) => (
  <div>{children({ height: 200, width: 200 })}</div>
));

const mockPush = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useHistory: () => ({
    push: mockPush,
  }),
}));

const expensesMock = [
  {
    ID: "expense1",
    postedDateTime: "2020-04-23T01:02:41.077Z",
    currencyCode: "USD",
    amount: 300,
    status: "approved",
    merchant: {
      ID: "22c1e786-3b83-49d7-818f-e750fef0978c",
      name: "#40-BELLEVUE VILLAGE",
      rawName: "#40-BELLEVUE VILLAGE",
      __typename: "Merchant",
    },
    splits: [],
    __typename: "Expense",
  },
  {
    ID: "expense2",
    postedDateTime: "2020-04-13T17:33:05.100Z",
    currencyCode: "USD",
    amount: 499,
    status: "approved",
    merchant: {
      ID: "4145ae2d-0343-45f4-9b92-e7ed31d2dc78",
      name: "207 - FAIRPLAY FOODS",
      rawName: "207 - FAIRPLAY FOODS",
      __typename: "Merchant",
    },
    splits: [],
    __typename: "Expense",
  },
  {
    ID: "expense3",
    postedDateTime: "2020-04-13T17:31:04.071Z",
    currencyCode: "USD",
    amount: 2475,
    status: "approved",
    merchant: {
      ID: "18fdeef5-aa15-4133-8c29-3c9f59b6eee4",
      name: "13 COINS BELLEVUE",
      rawName: "13 COINS BELLEVUE",
      __typename: "Merchant",
    },
    splits: [],
    __typename: "Expense",
  },
];

const expensesResult = {
  data: {
    expensesByIDs: expensesMock,
  },
};

const mockExpensesSuccess = {
  request: {
    query: GET_EXPENSES_BY_IDS,
    variables: {
      ids: ["expense1", "expense2", "expense3"],
    },
  },
  result: expensesResult,
};

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    type: ERP_TYPE_CODE.quickbooks,
    areCredentialsValid: true,
    __typename: "ERPConnector",
  },
];

const ERPContext = {
  erpConnectors: connectorsMock,
  refetchERPConnectors: () => connectorsMock,
};

const defaultMocks = [mockExpensesSuccess];

const job0 = {
  ID: "mockId",
  operations: [
    {
      ID: "expense1",
      status: "pending",
      __typename: "JobOperation",
    },
    {
      ID: "expense2",
      status: "in progress",
      __typename: "JobOperation",
    },
    {
      ID: "expense3",
      status: "completed",
      __typename: "JobOperation",
    },
  ],
  status: "pending",
  timeStamp: null,
  warning: null,
  __typename: "Job",
  jobType: "erpExpenseExport",
};

const authUser = { toggles: [] };

const TestComponent = ({ job, mocks }) => (
  <AuthUserContext.Provider value={authUser}>
    <ERPConnectorsContext.Provider value={ERPContext}>
      <MockedProvider mocks={mocks || defaultMocks} resolvers={localResolvers.resolvers}>
        <ExpenseErpExportDetails job={job} />
      </MockedProvider>
    </ERPConnectorsContext.Provider>
  </AuthUserContext.Provider>
);

describe("ExpenseErpExportDetails", () => {
  it("should render", async () => {
    const { container } = render(<TestComponent job={job0} />);
    await wait();

    expect(container.firstChild).toBeInTheDocument();
  });

  it("should load expenses based on job operations", async () => {
    const { findByText, getByText } = render(<TestComponent job={job0} />);
    expect(await findByText(expensesMock[0].merchant?.name)).toBeInTheDocument();
    expensesMock.forEach((exp) => {
      expect(getByText(exp.merchant?.name)).toBeInTheDocument();
    });
  });

  it("should display merchant names", async () => {
    const { findByText, getByText } = render(<TestComponent job={job0} />);
    expect(await findByText(expensesMock[0].merchant?.name)).toBeInTheDocument();

    expensesMock.forEach((exp) => {
      expect(getByText(exp.merchant?.name)).toBeInTheDocument();
    });
  });

  it("should display expense amount", async () => {
    const { findByText, getByText } = render(<TestComponent job={job0} />);
    expect(await findByText(expensesMock[0].merchant?.name)).toBeInTheDocument();

    expensesMock.forEach((exp) => {
      const formattedAmount = formatNumber({
        currencyCode: exp.currencyCode,
        value: exp.amount,
        transform: (value) => convertToDollars(value),
      });

      expect(getByText(`$${formattedAmount}`.trim())).toBeInTheDocument();
    });
  });

  it("should display expense status", async () => {
    const { findAllByText } = render(<TestComponent job={job0} />);

    expect((await findAllByText(/reviewed/i)).length).toBe(3);
  });

  /*
clicking the sync status symbol (row?) goes to expense details

  */
  it("should display check mark for synced operation", async () => {
    const { findAllByLabelText } = render(<TestComponent job={job0} />);
    const success = await findAllByLabelText("icon: check-circle");
    expect(success.length).toBeGreaterThan(0);
  });

  it("should display spinner for active operation", async () => {
    const { findByTestId, queryAllByLabelText } = render(<TestComponent job={job0} />);
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    await waitFor(() => {
      const active = queryAllByLabelText("icon: loading");
      expect(active.length).toBeGreaterThan(0);
    });
  });

  it("should display exclamation point for failed operation", async () => {
    const job = cloneDeep(job0);
    // change an operation status to failed
    job.operations[2] = { ...job.operations[2], status: "failed" };
    const { findByTestId, findAllByLabelText } = render(<TestComponent job={job} />);
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    const failed = await findAllByLabelText("icon: exclamation-circle");
    expect(failed.length).toBeGreaterThan(0);
  });

  it("should display nothing for pending operation", async () => {
    const job = cloneDeep(job0);
    // change all operation status to pending
    job.operations = job.operations.map((op) => ({
      ...op,
      status: "pending",
    }));
    const { findByTestId, queryAllByLabelText } = render(<TestComponent job={job} />);
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    const active = queryAllByLabelText("icon: loading");
    const failed = queryAllByLabelText("icon: exclamation-circle");
    const success = queryAllByLabelText("icon: check-circle");

    expect(active).toEqual([]);
    expect(failed).toEqual([]);
    expect(success).toEqual([]);
  });

  it("should route to details view on click of row", async () => {
    const { findByTestId, findByText } = render(<TestComponent job={job0} />);
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    const expense = expensesMock[2];
    const row = await findByText(expense.merchant?.name);
    const expected = constructRoute(EXPENSEHUB_EXPENSE_DETAILS, {
      id: job0.operations[2].ID,
    });
    fireEvent.click(row);

    expect(mockPush).toHaveBeenCalledWith(expected);
  });

  it("should display error message for non-split", async () => {
    const job = cloneDeep(job0);
    // change an operation status to failed
    job.operations[2] = { ...job.operations[2], status: "failed" };
    const { findByTestId, findByText } = render(<TestComponent job={job} />);
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    const msg = /this expense has not been synced/i;
    const failedMsg = await findByText(msg);
    expect(failedMsg).toBeInTheDocument();
  });

  it("should display error message for splits", async () => {
    const job = cloneDeep(job0);
    // change an operation status to failed
    job.operations[2] = { ...job.operations[2], status: "failed" };

    const expensesWithSplits = cloneDeep(mockExpensesSuccess);
    const expenses = expensesWithSplits.result.data.expensesByIDs;
    expenses[2].splits = [
      {
        ID: "expense3-split1",
        __typename: "split",
      },
    ];

    const { findByTestId, findByText } = render(
      <TestComponent mocks={[expensesWithSplits]} job={job} />,
    );
    // wait for DOM to stablize
    await findByTestId("expense-export-details-list");

    const msg = /one or more of these splits were not synced/i;
    const failedMsg = await findByText(msg);
    expect(failedMsg).toBeInTheDocument();
  });
});
