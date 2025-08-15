import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import MyApprovalsPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import ExpenseBulkActionProvider from "../../../common/ExpenseBulkActionContext";
import { GET_EXPENSES_TABLE } from "../../../components/Expenses/ExpensesTable/ExpensesTableQueries";
import { EXPENSES_THUMBNAILS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { getApprovalStatusGroupByTabName } from "../../../utils/expense";
import { constructRoute, MY_APPROVALS, MY_APPROVALS_EXPENSE_DETAILS } from "../../../utils/routes";
import expenses from "../forTests/Expenses";
import {
  authUserMock,
  authUserWithReimbursementsMock,
  deniedExpensesMock,
  doneExpensesMock,
  errorReimbursableExpenseMock,
  mockAuditClearedKPI,
  mockFlaggedKPI,
  orgDirectReimbursmentDwollaCustomerMock,
  paginationMock,
  paidReimbursableExpenseMock,
  pendingReimbursableExpenseMock,
  todoExpensesMock,
  userMock,
} from "./mocks";

const mockCache = new InMemoryCache();
jest.setTimeout(10000);

jest.mock("../../../services/rest/api");

jest.mock("../../../services/rest/expenses/api", () => ({
  getSpendKPI: ({ viewID }) => {
    switch (viewID) {
      case "audit-cleared":
        return Promise.resolve(mockAuditClearedKPI);
      case "flagged-expenses":
        return Promise.resolve(mockFlaggedKPI);
      default:
        return Promise.resolve({});
    }
  },
  getSpendKPIQueryKey: () => ["mockSpendKPICacheKey"],
}));

const getExpensesMock = (items) => ({
  items,
  pagination: paginationMock,
  __typename: "Expenses",
});

const expensesThumbnailsMock = (items) =>
  JSON.stringify(
    items.reduce((acc, e) => {
      acc[e.ID] = null;
      return acc;
    }, {}),
  );

const mapExpensesToThumbnailInput = (items) =>
  items.map((expense) => ({
    expenseID: expense.ID,
    userID: expense.userID,
    getMapScreenshot:
      expense.isMileage && expense.fields?.mileage?.distanceMode === "Calculate by route",
  }));

const graphQLSuccessMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(todoExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(todoExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(todoExpensesMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(doneExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(doneExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(doneExpensesMock),
      },
    },
  },
];

const graphQLSubmittedMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(todoExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(todoExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(todoExpensesMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(todoExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(todoExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(todoExpensesMock),
      },
    },
  },
];

const graphQLDeniedMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(deniedExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(deniedExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(deniedExpensesMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(deniedExpensesMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(deniedExpensesMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(deniedExpensesMock),
      },
    },
  },
];

const graphQLPaidReimbursableMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(paidReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(paidReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(paidReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(paidReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(paidReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(paidReimbursableExpenseMock),
      },
    },
  },
];

const graphQLPendingReimbursableMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(pendingReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(pendingReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(pendingReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(pendingReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(pendingReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(pendingReimbursableExpenseMock),
      },
    },
  },
];

const graphQLErrorReimbursableMock = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(errorReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(errorReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(errorReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("done"),
        offset: null,
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(errorReimbursableExpenseMock),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(errorReimbursableExpenseMock),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(errorReimbursableExpenseMock),
      },
    },
  },
];

const graphQLMockForPagination = [
  {
    request: {
      query: GET_EXPENSES_TABLE,
      variables: {
        limit: 50,
        filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
        offset: null,
        prioritizeRole: RoleCode.EA,
        approvalStatus: getApprovalStatusGroupByTabName("todo"),
        sort: null,
      },
    },
    result: {
      data: {
        expenses: getExpensesMock(expenses),
      },
    },
  },
  {
    request: {
      query: EXPENSES_THUMBNAILS,
      variables: {
        expenses: mapExpensesToThumbnailInput(expenses),
      },
    },
    result: {
      data: {
        expensesThumbnails: expensesThumbnailsMock(expenses),
      },
    },
  },
];

const history = createMemoryHistory();

const ERPContext = {};

const TestComponent = ({ mocks = [], authUser = authUserMock, ...rest }) => (
  <Router>
    <MockedProvider
      cache={mockCache}
      mocks={mocks}
      addTypename
      resolvers={localResolvers.resolvers}
    >
      <QueryClientProvider client={new QueryClient()}>
        <AuthUserContext.Provider value={authUser}>
          <ExpenseBulkActionProvider>
            <ERPConnectorsContext.Provider value={ERPContext}>
              <MyApprovalsPage {...rest} history={history} />
            </ERPConnectorsContext.Provider>
          </ExpenseBulkActionProvider>
        </AuthUserContext.Provider>
      </QueryClientProvider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("MyApprovalsPage component", () => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    value: 500,
  });
  beforeEach(async () => {
    await mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });
  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={graphQLSuccessMock} />);

    let pageTitle = "My Approvals";
    if (history.location.pathname.endsWith("expenses")) {
      pageTitle = "Expenses";
    }

    expect(await findByText(pageTitle)).toBeInTheDocument();
  });

  it("should render tabs", async () => {
    const { findByRole } = render(<TestComponent mocks={graphQLSuccessMock} />);

    const tabList = await findByRole("tablist");
    const { getAllByRole } = within(tabList);
    const tabs = getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveTextContent("To do");
    expect(tabs[1]).toHaveTextContent("Done");
  });

  it("should select the `To do` tab as default", async () => {
    const { findByRole } = render(<TestComponent mocks={graphQLSuccessMock} />);
    const tabList = await findByRole("tablist");
    const { getAllByRole } = within(tabList);
    const [todoTab] = getAllByRole("tab");
    expect(todoTab).toHaveAttribute("aria-selected", "true");
  });

  it("should render the Audit cleared and Flagged KPIs under the `To do` tab", async () => {
    const { findByText, findByRole } = render(<TestComponent mocks={graphQLSuccessMock} />);
    const tabList = await findByRole("tablist");
    const { getAllByRole } = within(tabList);
    const [todoTab] = getAllByRole("tab");
    fireEvent.click(todoTab);
    expect(
      await findByText(`${mockAuditClearedKPI.expenseCount} Audit cleared`),
    ).toBeInTheDocument();
    expect(await findByText(`${mockFlaggedKPI.expenseCount} Flagged`)).toBeInTheDocument();
  });

  it("should render the expenses table", async () => {
    render(<TestComponent mocks={graphQLSuccessMock} />);

    expect(await screen.findByText("Transaction")).toBeInTheDocument();
    expect(await screen.findByText("Employee")).toBeInTheDocument();
    expect(await screen.findByText("Expense")).toBeInTheDocument();
    expect(await screen.findByText("Flags")).toBeInTheDocument();
    expect(await screen.findByText("Amount")).toBeInTheDocument();
  });

  it("should render the expenses under the `To do` tab", async () => {
    render(<TestComponent mocks={graphQLSuccessMock} />);

    expect(await screen.findByText(userMock.fullName)).toBeInTheDocument();
    expect(await screen.findByText("Engineering • Travels")).toBeInTheDocument();
    expect(await screen.findByText("$100.00")).toBeInTheDocument();
    expect(await screen.findByText("In Review")).toBeInTheDocument();
  });

  it("should render the expenses under the `Done` tab", async () => {
    render(<TestComponent mocks={graphQLSuccessMock} />);
    const tabList = await screen.findByRole("tablist");
    const { getAllByRole } = within(tabList);
    const [, doneTab] = getAllByRole("tab");
    fireEvent.click(doneTab);

    expect(await screen.findByText(userMock.fullName)).toBeInTheDocument();
    expect(await screen.findByText("Sales • Rental")).toBeInTheDocument();
    expect(await screen.findByText("$200.00")).toBeInTheDocument();
    expect(await screen.findByText("Approved")).toBeInTheDocument();
  });

  it("should render page size button", async () => {
    const { findByRole } = render(<TestComponent mocks={graphQLMockForPagination} />);

    const tabs = await findByRole("tabpanel");
    const pageSizeButton = tabs.querySelector(".ant-select-selection-item");
    expect(pageSizeButton.innerHTML).toEqual("50 / page");
  });

  it("should redirect to the expense details page when expense is clicked", async () => {
    jest.spyOn(history, "push");
    const { findByText } = render(<TestComponent mocks={graphQLSuccessMock} history={history} />);

    const spender = await findByText(userMock.fullName);
    fireEvent.click(spender);
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(MY_APPROVALS_EXPENSE_DETAILS, {
        id: "699ec6e6-a3ae-4194-884f-a9d800b8dfa5",
      }),
      {
        route: MY_APPROVALS,
        text: "My Approvals",
      },
    );
  });
});

describe("MyApprovalsPage Reimbursement features", () => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    value: 500,
  });
  it("if org has direct reimbursement policy enabled, and a user has an unsubmitted expense, then the Unpaid flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...graphQLSubmittedMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Unpaid/i)).toBeInTheDocument();
  });

  // broken test, started failing as soon as .only was removed from sibling test case.
  it.skip("if org has direct reimbursement policy enabled, and a user has a denied expense, then the Denied Payment flag should display", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...graphQLDeniedMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText("Bernie Sanders")).toBeInTheDocument();

    expect(await findByText(/Denied Payment/i)).toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a paid reimbursable expense, then the Paid - Direct Payment flag should display", async () => {
    await mockCache.reset();

    const { findByText } = render(
      <TestComponent
        mocks={[...graphQLPaidReimbursableMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Paid - Direct/i)).toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has a pending reimbursable expense, then the Pending payment flag should display", async () => {
    await mockCache.reset();

    const { findByText } = render(
      <TestComponent
        mocks={[...graphQLPendingReimbursableMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );
    expect(await findByText(/Pending Payment/i)).toBeInTheDocument();
  });

  it("if org has direct reimbursement policy enabled, and a user has an error with a reimbursable expense, then the Error payment flag should display", async () => {
    await mockCache.reset();

    const { findByText } = render(
      <TestComponent
        mocks={[...graphQLErrorReimbursableMock, ...orgDirectReimbursmentDwollaCustomerMock]}
        authUser={{
          ...authUserWithReimbursementsMock,
        }}
      />,
    );

    expect(await findByText(/Payment Error/i)).toBeInTheDocument();
  });
});
