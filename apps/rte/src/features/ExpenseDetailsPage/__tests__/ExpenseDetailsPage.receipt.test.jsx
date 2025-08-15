import { MockLink } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";

import {
  ATTACH_RECEIPTS_TO_EXPENSE,
  DETACH_RECEIPTS_FROM_EXPENSE,
  UPDATE_HAS_RECEIPTS,
} from "../../../services/graphql/mutations";
import { GET_EXPENSE, GET_RECEIPTS, GET_RECEIPTS_BIN } from "../../../services/graphql/queries";
import {
  afterEach,
  authUserMock,
  beforeEach,
  delegateOfMock,
  expense,
  getExpenseSuccessMock,
  getLoadNextExpenseIDsEmptyMock,
  receiptsMock,
  TestComponent,
} from "./mocks";

// Page is not ready
// eslint-disable-next-line jest/no-disabled-tests
describe.skip("Receipts on ExpenseDetailsPage component", () => {
  beforeEach(beforeEach);

  afterEach(afterEach);

  it("should open receipts bin as a delegate", async () => {
    const { findByText, queryAllByText, findByTestId } = render(
      <TestComponent
        mocks={[...getExpenseSuccessMock(), getLoadNextExpenseIDsEmptyMock]}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    expect(await findByText("$19.17")).toBeInTheDocument();
    expect(queryAllByText(/comrade's/i).length).toBe(3);
    expect(await findByText("Receipts")).toBeInTheDocument();
    const actionsButton = await findByTestId("receipt-actions");
    fireEvent.click(actionsButton);
    const binButton = await findByText("View stored receipts");
    expect(binButton).toBeInTheDocument();

    fireEvent.click(binButton);
    expect(await findByText("Bernie Sanders's Receipts")).toBeInTheDocument();
  });

  it("should attach receipt from bin to expense as a delegate", async () => {
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: ATTACH_RECEIPTS_TO_EXPENSE,
          variables: {
            expenseId: expense.ID,
            fileIds: ["2"],
            delegateOf: delegateOfMock[0].ID,
          },
        },
        result: () => {
          mockLink.addMockedResponse({
            request: {
              query: GET_RECEIPTS,
              variables: {
                expenseId: expense.ID,
                delegateOf: delegateOfMock[0].ID,
              },
            },
            result: {
              data: {
                receipts: receiptsMock,
                __typename: "Receipts",
              },
            },
          });
          mockLink.addMockedResponse({
            request: {
              query: GET_RECEIPTS_BIN,
              variables: { delegateOf: delegateOfMock[0].ID },
            },
            result: {
              data: {
                receipts: [],
                __typename: "Receipts",
              },
            },
          });
          return {
            data: {
              attachReceiptsToExpense: [receiptsMock[1]],
            },
          };
        },
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);
    const { getByText, queryByTestId, queryAllByTestId, findAllByTestId, findByTestId } = render(
      <TestComponent
        mockLink={mockLink}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    await findByTestId("receipt-image-1");
    expect(queryByTestId("receipt-image-1")).toBeInTheDocument();
    expect(queryByTestId("receipt-image-2")).not.toBeInTheDocument();
    const actionsButton = await findByTestId("receipt-actions");
    fireEvent.click(actionsButton);
    await wait();
    const binButton = getByText("View stored receipts");
    expect(binButton).toBeInTheDocument();

    fireEvent.click(binButton);
    await wait();
    expect(getByText("Bernie Sanders's Receipts")).toBeInTheDocument();
    const image = queryByTestId("bin-receipt-image-2");
    expect(image).toBeInTheDocument();
    const checkbox = image.parentElement.querySelector('input[type="checkbox"]');
    expect(checkbox).toBeInTheDocument();
    fireEvent.click(checkbox);
    await wait();
    const addButton = getByText("Add to expense");
    expect(addButton).toBeInTheDocument();

    fireEvent.click(addButton);
    await findAllByTestId("receipt-image-2");
    expect(queryByTestId("bin-receipt-image-2")).not.toBeInTheDocument();
    expect(queryAllByTestId("receipt-image-2").length > 0).toBe(true);
    expect(queryAllByTestId("receipt-image-1").length > 0).toBe(true);
  });

  it("should detach receipt from expense to bin as a delegate", async () => {
    const mocks = [
      ...getExpenseSuccessMock(),
      {
        request: {
          query: DETACH_RECEIPTS_FROM_EXPENSE,
          variables: {
            expenseId: expense.ID,
            fileIds: ["1"],
            delegateOf: delegateOfMock[0].ID,
          },
        },
        result: () => {
          mockLink.addMockedResponse({
            request: {
              query: UPDATE_HAS_RECEIPTS,
              variables: {
                id: expense.ID,
                input: {
                  hasReceipts: false,
                  typesOfReceipts: [],
                },
                delegateOf: delegateOfMock[0].ID,
              },
            },
            result: {
              data: {
                updateExpense: {
                  ID: expense.ID,
                  hasAutogeneratedReceipt: false,
                  hasReceipts: false,
                  receiptAffidavit: {
                    receiptAffidavitAvailable: false,
                    __typename: "ReceiptAffidavit",
                  },
                  status: expense.status,
                  form: expense.form,
                  lockInfo: {
                    originatorId: "foo",
                    isLocked: false,
                    __typename: "LockInfo",
                  },
                  __typename: "Expense",
                },
              },
            },
          });
          mockLink.addMockedResponse({
            request: {
              query: GET_RECEIPTS,
              variables: {
                expenseId: expense.ID,
                delegateOf: delegateOfMock[0].ID,
              },
            },
            result: {
              data: {
                receipts: [],
                __typename: "Receipts",
              },
            },
          });
          mockLink.addMockedResponse({
            request: {
              query: GET_RECEIPTS_BIN,
              variables: { delegateOf: delegateOfMock[0].ID },
            },
            result: {
              data: {
                receipts: receiptsMock,
                __typename: "Receipts",
              },
            },
          });
          mockLink.addMockedResponse({
            request: {
              query: GET_EXPENSE,
              variables: { id: expense.ID, delegateOf: delegateOfMock[0].ID },
            },
            result: {
              data: { expense: { ...expense, hasReceipts: false } },
            },
          });
          return {
            data: {
              detachReceiptsFromExpense: [receiptsMock[0]],
            },
          };
        },
      },
      getLoadNextExpenseIDsEmptyMock,
    ];
    const mockLink = new MockLink(mocks);
    const { findByText, findByLabelText, queryByTestId } = render(
      <TestComponent
        mockLink={mockLink}
        authUser={{ ...authUserMock, delegateOf: delegateOfMock }}
      />,
    );
    const ellipsisButton1 = await findByLabelText("icon: ellipsis");
    fireEvent.click(ellipsisButton1);
    const removeButton1 = await findByText("Remove this receipt");
    await waitFor(() => {
      expect(queryByTestId("receipt-image-1")).toBeInTheDocument();
      expect(queryByTestId("receipt-image-2")).not.toBeInTheDocument();
    });

    fireEvent.click(removeButton1);
    await findByText("Remove receipt from this expense?");
    const removeButton2 = await findByText("Remove Receipt");
    fireEvent.click(removeButton2);

    const binButton = await findByText("View stored receipts");
    expect(binButton).toBeInTheDocument();
    fireEvent.click(binButton);
    expect(await findByText("Bernie Sanders's Receipts")).toBeInTheDocument();
    await waitFor(() => {
      expect(queryByTestId("bin-receipt-image-1")).toBeInTheDocument();
      expect(queryByTestId("bin-receipt-image-2")).toBeInTheDocument();
      expect(queryByTestId("receipt-image-1")).not.toBeInTheDocument();
      expect(queryByTestId("receipt-image-2")).not.toBeInTheDocument();
    });
  });
});
