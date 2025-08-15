import { MockLink } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";

import { RoleCode } from "@core/access-checker";

import { UPDATE_EXPENSE } from "../../../common/useExpenseUpdate";
import {
  DELETE_OUT_OF_POCKET_EXPENSE,
  UPDATE_EXPENSE_STATUS,
} from "../../../services/graphql/mutations";
import {
  GET_EXPENSE,
  GET_MY_EXPENSE_FILTERS,
  GET_MY_EXPENSES,
} from "../../../services/graphql/queries";
import { getStatusGroups } from "../../../utils/expense";
import { constructRoute, MYCARD_EXPENSE_DETAILS, MYCARD_EXPENSES } from "../../../utils/routes";
import {
  afterEach,
  authUserMock,
  authUserSpenderMock,
  beforeEach,
  costCenters,
  delegateOfMock,
  expense,
  expenseSuccessAndGetNextExpenseIDsQueryMocks,
  expenseTypes,
  getExpenseSuccessMock,
  getLoadNextExpenseIDsEmptyMock,
  initialRoute,
  mockCache,
  TestComponent,
} from "./mocks";

describe("ExpenseDetailsPage component", () => {
  beforeEach(beforeEach);

  afterEach(afterEach);

  it("should render without crashing", async () => {
    const { findByText } = render(
      <TestComponent
        mocks={[...getExpenseSuccessMock(), getLoadNextExpenseIDsEmptyMock]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("Expense Details")).toBeInTheDocument();
  });

  it("should render delegateOf expense details", async () => {
    const { findByText, getAllByText } = render(
      <TestComponent
        mocks={[...getExpenseSuccessMock(), getLoadNextExpenseIDsEmptyMock]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("$19.17")).toBeInTheDocument();
    expect(getAllByText(/comrade's/i).length).toBe(2);
  });

  it("should submit delegate expense", async () => {
    const mocks = [
      ...getExpenseSuccessMock(),
      getLoadNextExpenseIDsEmptyMock,
      {
        request: {
          query: UPDATE_EXPENSE_STATUS,
          variables: {
            id: expense.ID,
            status: "submitted",
            delegateOf: delegateOfMock[0].ID,
            prioritizeRole: RoleCode.SP,
          },
        },
        result: {
          data: {
            updateExpenseStatus: {
              ID: expense.ID,
              status: "submitted",
              approvers: null,
              __typename: "Expense",
            },
          },
        },
      },
    ];

    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole } = render(
      <TestComponent
        mocks={mocks}
        history={history}
        authUser={{ ...authUserSpenderMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Submit/i });
    expect(submitButton).toBeInTheDocument();
    fireEvent.click(submitButton);
    await wait();

    expect(history.push).toHaveBeenCalledWith(MYCARD_EXPENSES);
  });

  it("should delete delegate expense", async () => {
    const onDelete = jest.fn(() => {
      mockCache.writeQuery({
        query: GET_MY_EXPENSES,
        variables: {
          status: getStatusGroups("unsubmitted"),
          delegateOf: delegateOfMock[0].ID,
        },
        data: {
          myExpenses: {
            items: [],
            pagination: {
              next: null,
              previousOffset: null,
              offset: null,
              pages: 1,
              totalItems: 0,
              __typename: "Pagination",
            },
            __typename: "Expenses",
          },
        },
      });
      mockLink.addMockedResponse({
        request: {
          query: GET_MY_EXPENSES,
          variables: {
            status: getStatusGroups("unsubmitted"),
            delegateOf: delegateOfMock[0].ID,
          },
        },
        result: {
          data: {
            myExpenses: {
              items: [],
              pagination: {
                next: null,
                previousOffset: null,
                offset: null,
                pages: 1,
                totalItems: 0,
                __typename: "Pagination",
              },
              __typename: "Expenses",
            },
          },
        },
      });
      mockLink.addMockedResponse({
        request: {
          query: GET_MY_EXPENSE_FILTERS,
          variables: {},
        },
        result: {
          data: { myExpenseFilters: [] },
        },
      });
      return {
        data: {
          deleteOutOfPocket: {
            ID: expense.ID,
            __typename: "Expense",
          },
        },
      };
    });
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: DELETE_OUT_OF_POCKET_EXPENSE,
          variables: {
            id: expense.ID,
            delegateOf: delegateOfMock[0].ID,
          },
        },
        result: onDelete,
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);

    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText } = render(
      <TestComponent
        mockLink={mockLink}
        history={history}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    const btn1 = await findByText("Delete expense");
    expect(btn1).toBeInTheDocument();
    fireEvent.click(btn1);

    const modal = await findByText("Are you sure you want to delete this expense?");
    expect(modal).toBeInTheDocument();
    const btn2 = within(modal.parentNode.parentNode).getByText("Delete expense");
    expect(btn2).toBeInTheDocument();
    fireEvent.click(btn2);

    const notifier = await findByText(/successfully deleted/i);
    expect(notifier).toBeInTheDocument();
    expect(history.push).toHaveBeenCalledWith(MYCARD_EXPENSES);
  });

  it("should update delegate expense with new amount", async () => {
    const newAmount = 1982;
    const newAmountStr = "$19.82";
    const oldAmountStr = "$19.17";
    const onUpdateExpense = jest.fn(() => {
      mockCache.writeQuery({
        query: GET_EXPENSE,
        variables: {
          id: expense.ID,
          delegateOf: delegateOfMock[0].ID,
        },
        data: {
          expense: {
            ...expense,
            amount: newAmount,
          },
        },
      });
      return {
        data: {
          updateExpenseV2: {
            ...expense,
            amount: newAmount,
          },
        },
      };
    });
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: UPDATE_EXPENSE,
          variables: {
            id: expense.ID,
            splitID: expense.ID,
            input: JSON.stringify({ amount: newAmount }),
            delegateOf: delegateOfMock[0].ID,
            prioritizeRole: RoleCode.SP,
          },
        },
        result: onUpdateExpense,
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);

    const { getByLabelText, findByTestId } = render(
      <TestComponent
        mockLink={mockLink}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    await wait();
    expect(await findByTestId("loading-spin")).toBeInTheDocument();
    let input = getByLabelText("Amount");
    await waitFor(() => {
      expect(input.value).toBe(oldAmountStr);
    });

    fireEvent.click(input);
    input = getByLabelText("Amount");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: newAmountStr } });
    fireEvent.blur(input);
    expect(input).toBeInTheDocument();
    expect(input.value).toBe(newAmountStr);
    await waitFor(() => {
      expect(onUpdateExpense).toHaveBeenCalled();
    });
  });

  it("should update delegate expense with new cost center", async () => {
    const onUpdateExpense = jest.fn(() => {
      mockCache.writeQuery({
        query: GET_EXPENSE,
        variables: {
          id: expense.ID,
          delegateOf: delegateOfMock[0].ID,
        },
        data: {
          expense: {
            ...expense,
            costCenterID: costCenters[0].ID,
            costCenterName: costCenters[0].name,
            costCenter: costCenters[0],
          },
        },
      });
      return {
        data: {
          updateExpenseV2: {
            ...expense,
            costCenterID: costCenters[0].ID,
            costCenterName: costCenters[0].name,
            costCenter: costCenters[0],
          },
        },
      };
    });
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: UPDATE_EXPENSE,
          variables: {
            id: expense.ID,
            splitID: expense.ID,
            input: JSON.stringify({ costCenterID: costCenters[0].ID }),
            delegateOf: delegateOfMock[0].ID,
            prioritizeRole: RoleCode.SP,
          },
        },
        result: onUpdateExpense,
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);

    const { findByLabelText, findByText } = render(
      <TestComponent
        mockLink={mockLink}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    const input = await findByLabelText("Cost Center");
    const selectedItem = await findByText(expense.costCenterName);
    expect(selectedItem).toBeInTheDocument();

    fireEvent.click(input);
    const item = await findByText("Company 1");
    fireEvent.click(item);

    await waitFor(() => {
      expect(onUpdateExpense).toHaveBeenCalled();
    });
  });

  it("should update delegate expense with new expense type", async () => {
    const onUpdateExpense = jest.fn(() => {
      mockCache.writeQuery({
        query: GET_EXPENSE,
        variables: {
          id: expense.ID,
          delegateOf: delegateOfMock[0].ID,
        },
        data: {
          expense: {
            ...expense,
            expenseTypeID: expenseTypes[0].ID,
            expenseType: expenseTypes[0],
          },
        },
      });
      return {
        data: {
          updateExpenseV2: {
            ...expense,
            expenseTypeID: expenseTypes[0].ID,
          },
        },
      };
    });
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: UPDATE_EXPENSE,
          variables: {
            id: expense.ID,
            splitID: expense.ID,
            input: JSON.stringify({ expenseTypeID: expenseTypes[0].ID }),
            delegateOf: delegateOfMock[0].ID,
            prioritizeRole: RoleCode.SP,
          },
        },
        result: onUpdateExpense,
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);

    const { findByLabelText, findByText } = render(
      <TestComponent
        mockLink={mockLink}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    const input = await findByLabelText("Expense Type");
    fireEvent.click(input);

    const item = await findByText("Advertising Services");
    fireEvent.click(item);

    await waitFor(() => {
      expect(onUpdateExpense).toHaveBeenCalled();
    });
  });

  it("should redirect to next expense after submit, next expense is OOP", async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole } = render(
      <TestComponent
        history={history}
        mocks={expenseSuccessAndGetNextExpenseIDsQueryMocks}
        authUser={{ ...authUserSpenderMock, delegateOf: delegateOfMock }}
      />,
    );

    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Submit/i });
    expect(submitButton).toBeInTheDocument();
    fireEvent.click(submitButton);
    await wait();
    expect(history.push).toHaveBeenCalledWith(constructRoute(MYCARD_EXPENSE_DETAILS, { id: 2 }));
  });

  it("should redirect to next expense after submit, next expense is Mileage", async () => {
    const history = createMemoryHistory({
      initialEntries: [initialRoute],
      initialIndex: 0,
    });
    jest.spyOn(history, "push");

    const { findByText, findByRole } = render(
      <TestComponent
        history={history}
        mocks={expenseSuccessAndGetNextExpenseIDsQueryMocks}
        authUser={{ ...authUserSpenderMock, delegateOf: delegateOfMock }}
      />,
    );
    await wait();
    expect(await findByText(/unsubmitted/i)).toBeInTheDocument();
    const submitButton = await findByRole("button", { name: /Submit/i });
    expect(submitButton).toBeInTheDocument();
    fireEvent.click(submitButton);
    await wait();
    expect(history.push).toHaveBeenCalledWith(constructRoute(MYCARD_EXPENSE_DETAILS, { id: 2 }));
  });
});
