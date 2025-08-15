import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";

import { Notifier } from "@core/ui-legacy";

import ExpenseTypeEditPage from "..";
import {
  GET_EXPENSE_TYPE_ITEM,
  GET_PAGE_CONTEXT,
  UPDATE_EXPENSE_TYPE,
} from "../../../common/useExpenseTypes";
import {
  DEACTIVATE_LIST_ITEMS,
  REACTIVATE_LIST_ITEMS as REACTIVATE_EXPENSE_TYPE,
} from "../../../common/useFieldListValues";
import { DEACTIVATE_EXPENSE_TYPE } from "../../../services/graphql/mutations";
import localResolvers from "../../../services/graphql/resolvers";
import { EXPENSE_TYPES } from "../../../utils/routes";

const expenseFieldsMock = [
  {
    ID: "123",
    property: "expenseTypeID",
    name: "name",
    __typename: "ExpenseField",
  },
];

const generalLedgerAccountsMock = {
  items: [
    {
      ID: "1",
      name: "gl1",
      code: "111",
      glAccount: "glAccount",
      __typename: "GeneralLedgerAccount",
    },
  ],
  __typename: "GeneralLedgerAccounts",
};

const expenseTypeMock = {
  ID: "1",
  name: "Amock",
  isDeleted: false,
  glCodeID: generalLedgerAccountsMock.items[0].ID,
  __typename: "ExpenseFieldValue",
};

const changedExpenseTypeMock = {
  ...expenseTypeMock,
  name: "Bmock",
};

const getPageContextMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        expenseFields: expenseFieldsMock,
        generalLedgerAccounts: generalLedgerAccountsMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPE_ITEM,
      variables: { listItemID: expenseTypeMock.ID, fieldID: "123" },
    },
    result: {
      data: {
        expenseFieldValue: expenseTypeMock,
      },
    },
  },
];

const getDeactivateExpenseTypeSuccessMock = {
  request: {
    query: DEACTIVATE_LIST_ITEMS,
    variables: { fieldID: "123", listItemIDs: [expenseTypeMock.ID] },
  },
  result: {
    data: {
      deactivateExpenseFieldValues: [
        {
          ID: expenseTypeMock.ID,
          isDeleted: true,
          __typename: "ExpenseFieldValues",
        },
      ],
    },
  },
};

const gqlSuccessMock = [
  ...getPageContextMock,
  {
    request: {
      query: UPDATE_EXPENSE_TYPE,
      variables: {
        fieldID: "123",
        listItemID: changedExpenseTypeMock.ID,
        input: {
          ID: changedExpenseTypeMock.ID,
          name: changedExpenseTypeMock.name,
          glCodeID: changedExpenseTypeMock.glCodeID,
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        updateExpenseFieldItemValues: {
          ...changedExpenseTypeMock,
        },
      },
    },
  },
];

const gqlErrorMock = [
  ...getPageContextMock,
  {
    request: {
      query: UPDATE_EXPENSE_TYPE,
      variables: {
        fieldID: "123",
        listItemID: changedExpenseTypeMock.ID,
        input: {
          ID: changedExpenseTypeMock.ID,
          name: changedExpenseTypeMock.name,
          glCodeID: changedExpenseTypeMock.glCodeID,
          isDeleted: false,
        },
      },
    },
    error: new Error("aw shucks"),
  },
];

const getReactivatedExpenseTypeMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        expenseFields: expenseFieldsMock,
        generalLedgerAccounts: generalLedgerAccountsMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPE_ITEM,
      variables: { listItemID: expenseTypeMock.ID, fieldID: "123" },
    },
    result: {
      data: {
        expenseFieldValue: { ...expenseTypeMock, isDeleted: true },
      },
    },
  },
];

const gqlReactivatedSuccessMock = [
  ...getReactivatedExpenseTypeMock,
  {
    request: {
      query: REACTIVATE_EXPENSE_TYPE,
      variables: {
        listItemIDs: [expenseTypeMock.ID],
        fieldID: "123",
      },
    },
    result: {
      data: {
        reactivateExpenseFieldValues: [
          {
            ID: expenseTypeMock.ID,
            isDeleted: false,
            __typename: "ExpenseFieldValue",
          },
        ],
      },
    },
  },
];

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider mocks={mocks} addTypename resolvers={localResolvers.resolvers}>
    <>
      <ExpenseTypeEditPage match={{ params: { id: expenseTypeMock.ID } }} {...rest} />
      <Notifier />
    </>
  </MockedProvider>
);

describe("ExpenseTypeEditPage component", () => {
  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
    await wait();
    expect(await findByText("Edit expense type")).toBeInTheDocument();
  });

  it("should render error page if context is not fetched", async () => {
    const { getByAltText } = render(<TestComponent mocks={[]} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should pre-populate form fields", async () => {
    const { findByLabelText, findByTitle } = render(<TestComponent mocks={gqlSuccessMock} />);
    await wait();
    const nameInput = await findByLabelText("Expense type name");
    expect(nameInput.value).toBe(expenseTypeMock.name);

    expect(
      await findByTitle(
        `${generalLedgerAccountsMock.items[0].code} - ${generalLedgerAccountsMock.items[0].name}`,
      ),
    ).toBeInTheDocument();
  });

  it("should validate fields", async () => {
    const { findByLabelText, getByText, getByTestId } = render(
      <TestComponent mocks={gqlSuccessMock} />,
    );
    await wait();
    const nameInput = await findByLabelText("Expense type name");
    fireEvent.change(nameInput, { target: { value: "" } });

    const saveButton = getByTestId("update-expense-type-btn");
    fireEvent.submit(saveButton);

    expect(getByText("Please enter expense type name.")).toBeInTheDocument();
  });

  it("should update expense type", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByLabelText, findByText, getByTestId } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );
    await wait();
    const nameInput = await findByLabelText("Expense type name");
    fireEvent.change(nameInput, {
      target: { value: changedExpenseTypeMock.name },
    });

    const saveButton = getByTestId("update-expense-type-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");
    await wait();
    const notifier = await findByText(/successfully/i);
    expect(notifier).toBeInTheDocument();
    expect(history.replace).toHaveBeenCalledWith(EXPENSE_TYPES);
  });

  it("should render error if update fails", async () => {
    const { findByLabelText, findByText, getByTestId } = render(
      <TestComponent mocks={gqlErrorMock} />,
    );
    await wait();
    const nameInput = await findByLabelText("Expense type name");
    fireEvent.change(nameInput, {
      target: { value: changedExpenseTypeMock.name },
    });

    const saveButton = getByTestId("update-expense-type-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");
    await wait();
    expect(await findByText(/failed/i)).toBeInTheDocument();
  });

  it("should not render save and cancel buttons unless the user edits any field", async () => {
    const { findByLabelText, queryByTestId } = render(<TestComponent mocks={gqlSuccessMock} />);

    await wait();

    expect(queryByTestId("cancel-btn")).not.toBeInTheDocument();
    expect(queryByTestId("update-expense-type-btn")).not.toBeInTheDocument();

    const nameInput = await findByLabelText("Expense type name");
    fireEvent.change(nameInput, {
      target: { value: changedExpenseTypeMock.name },
    });

    expect(queryByTestId("cancel-btn")).toBeInTheDocument();
    expect(queryByTestId("update-expense-type-btn")).toBeInTheDocument();
  });

  it("should redirect to the previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByTestId, findByLabelText } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );
    await wait();

    const nameInput = await findByLabelText("Expense type name");
    fireEvent.change(nameInput, {
      target: { value: changedExpenseTypeMock.name },
    });
    const cancel = getByTestId("cancel-btn");
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(EXPENSE_TYPES);
  });

  it("should redirect to the previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);
    const breadcrumb = await findByText("Expense Types");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(EXPENSE_TYPES);
  });

  it("should deactivate expense type", async () => {
    const cache = new InMemoryCache();
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByText, findByTestId, queryByText } = render(
      <TestComponent
        mocks={[...getPageContextMock, getDeactivateExpenseTypeSuccessMock]}
        cache={cache}
        history={history}
      />,
    );

    const deactivateETButton = await findByTestId("deactivate-expense-type-btn");

    const modalHeading = "Deactivate expense type?";
    const modalBody =
      "Are you sure you want to deactivate this expense type? This expense type will be removed from the list of expense types shown on the expense form.";

    const openModal = () => {
      fireEvent.click(deactivateETButton);
      expect(queryByText(modalHeading)).toBeInTheDocument();
      expect(queryByText(modalBody)).toBeInTheDocument();
    };

    const checkClosedModal = () => {
      expect(queryByText(modalHeading)).not.toBeInTheDocument();
      expect(queryByText(modalBody)).not.toBeInTheDocument();
    };

    checkClosedModal();
    openModal();

    // Cancel button
    const cancelButton = await findByTestId("cancel-deactivation-btn");
    fireEvent.click(cancelButton);

    checkClosedModal();
    openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await wait();

    expect(await findByText("Expense type deactivated")).toBeInTheDocument();
    expect(
      await findByText(`Expense type ${expenseTypeMock.name} has been deactivated successfully`),
    ).toBeInTheDocument();
    expect(history.replace).toHaveBeenCalledWith(EXPENSE_TYPES);
  });

  it("should notify the user on expense type deactivate failure", async () => {
    const deactivateExpenseTypeFailureMock = {
      request: {
        query: DEACTIVATE_EXPENSE_TYPE,
        variables: { id: expenseTypeMock.ID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { findByText, findByTestId } = render(
      <TestComponent mocks={[...getPageContextMock, deactivateExpenseTypeFailureMock]} />,
    );

    const deactivateETButton = await findByTestId("deactivate-expense-type-btn");

    const modalHeading = "Deactivate expense type?";
    const modalBody =
      "Are you sure you want to deactivate this expense type? This expense type will be removed from the list of expense types shown on the expense form.";

    const openModal = async () => {
      fireEvent.click(deactivateETButton);
      expect(await findByText(modalHeading)).toBeInTheDocument();
      expect(await findByText(modalBody)).toBeInTheDocument();
    };

    await openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    expect(await findByText("Error")).toBeInTheDocument();
    expect(
      await findByText(
        "We have encountered an issue deactivating this expense type, please contact Center Support at support@getcenter.com",
      ),
    ).toBeInTheDocument();
  });

  it("should reactivate expense type", async () => {
    const { findByText, findByTestId } = render(
      <TestComponent mocks={gqlReactivatedSuccessMock} />,
    );

    const reactivateBtn = await findByTestId("reactivate-btn");

    expect(reactivateBtn).toBeInTheDocument();
    expect(await findByText("This expense type is currently deactivated.")).toBeInTheDocument();

    fireEvent.click(reactivateBtn);
    expect(reactivateBtn).toHaveClass("ant-btn-loading");

    expect(await findByText("Expense type reactivated")).toBeInTheDocument();
    expect(
      await findByText(`${expenseTypeMock.name} expense type reactivated successfully.`),
    ).toBeInTheDocument();
  });

  it("should notify the user on expense type reactivate failure", async () => {
    const reactivateExpenseTypeFailureMock = {
      request: {
        query: UPDATE_EXPENSE_TYPE,
        variables: {
          id: expenseTypeMock.ID,
          input: {
            name: expenseTypeMock.name,
            glCodeID: expenseTypeMock.glCodeID,
            isDeleted: true,
          },
        },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { findByText, findByTestId } = render(
      <TestComponent
        mocks={[...getReactivatedExpenseTypeMock, reactivateExpenseTypeFailureMock]}
      />,
    );
    const reactivateBtn = await findByTestId("reactivate-btn");

    fireEvent.click(reactivateBtn);

    expect(
      await findByText(
        "We have encountered an issue reactivating this expense type, please contact Center Support at support@getcenter.com.",
      ),
    ).toBeInTheDocument();
  });
});
