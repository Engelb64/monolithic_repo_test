import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";

import { Notifier } from "@core/ui-legacy";

import ExpenseTypeCreatePage, { GET_PAGE_CONTEXT } from "..";
import { ADD_EXPENSE_FIELD_VALUE as ADD_EXPENSE_TYPE } from "../../../common/useFieldListValues";
import localResolvers from "../../../services/graphql/resolvers";
import * as Routes from "../../../utils/routes";

const mockCache = new InMemoryCache();

const generalLedgerAccounts = {
  items: [
    {
      ID: "1",
      name: "gl1",
      code: "111",
      __typename: "GeneralLedgerAccount",
    },
  ],
  __typename: "GeneralLedgerAccounts",
};

const expenseFieldsMock = [
  {
    ID: "123",
    property: "expenseTypeID",
    __typename: "ExpenseField",
  },
];

const createExpenseType = {
  ID: "10",
  name: "Transportation",
  isDeleted: false,
  externalID: null,
  glCode: {
    ID: "1",
    __typename: "GeneralLedgerAccount",
  },
  __typename: "ExpenseType",
};

const gqlSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: { generalLedgerAccounts, expenseFields: expenseFieldsMock },
    },
  },
  {
    request: {
      query: ADD_EXPENSE_TYPE,
      variables: {
        fieldID: "123",
        input: {
          name: createExpenseType.name,
          glCodeID: createExpenseType.glCode.ID,
        },
      },
    },
    result: {
      data: {
        addExpenseFieldValue: {
          appliedChanges: [
            {
              ID: createExpenseType.ID,
              name: createExpenseType.name,
              __typename: "ExpenseFieldValue",
            },
          ],
          notAppliedChanges: [],
          __typename: "ExpenseFieldValues",
        },
      },
    },
  },
];

const gqlErrorMock = [
  {
    request: {
      query: ADD_EXPENSE_TYPE,
      variables: {
        fieldID: "123",
        input: {
          name: createExpenseType.name,
          glCodeID: undefined,
        },
      },
    },
    error: new Error("Error creating expense"),
  },
];

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
    <>
      <ExpenseTypeCreatePage {...rest} />
      <Notifier />
    </>
  </MockedProvider>
);

describe("ExpenseTypeCreatePage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
    expect(await findByText("Create new expense type")).toBeInTheDocument();
  });

  it("should display a form", async () => {
    const { getByLabelText, getByTestId } = render(<TestComponent mocks={gqlSuccessMock} />);
    await wait();
    const input = getByLabelText("Expense type name");
    const select = getByLabelText("GL account");
    const submit = getByTestId("create-new-expense-type-btn");
    const cancel = getByTestId("cancel-btn");

    expect(input).toBeInTheDocument();
    expect(select).toBeInTheDocument();
    expect(submit).toBeInTheDocument();
    expect(cancel).toBeInTheDocument();
  });

  it("should validate required form fields with missing input", async () => {
    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlSuccessMock} />,
    );
    await wait();
    const input = getByLabelText("Expense type name");
    expect(input.value).toBe("");

    await wait();
    const saveBtn = getByTestId("create-new-expense-type-btn");
    fireEvent.submit(saveBtn);
    expect(getByText("Please enter expense type name.")).toBeInTheDocument();
  });

  it("should display an error message when failing to create an expense type", async () => {
    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlErrorMock} />,
    );
    await wait();

    const input = getByLabelText("Expense type name");
    fireEvent.change(input, { target: { value: createExpenseType.name } });
    expect(input.value).toBe("Transportation");

    const saveBtn = getByTestId("create-new-expense-type-btn");
    fireEvent.submit(saveBtn);

    expect(saveBtn).toHaveClass("ant-btn-loading");

    await wait();
    const notifier = getByText(/failed/i);
    expect(notifier).toBeInTheDocument();
  });

  it("should create an expense type successfully", async () => {
    mockCache.readQuery = jest.fn(() => ({ expenseTypes: [] }));
    mockCache.writeQuery = jest.fn();

    const history = createMemoryHistory();
    jest.spyOn(history, "replace");

    const { getByLabelText, findByRole, getByTestId, getByText } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );

    await wait();
    const input = getByLabelText("Expense type name");
    fireEvent.change(input, { target: { value: createExpenseType.name } });
    expect(input.value).toBe("Transportation");

    const select = getByLabelText("GL account");

    fireEvent.click(select);

    const option = await findByRole("option");
    expect(option).toBeInTheDocument();
    fireEvent.click(option);
    const value = `${generalLedgerAccounts.items[0].code} - ${generalLedgerAccounts.items[0].name}`;

    const { findByTitle } = within(select);
    expect(await findByTitle(value)).toBeInTheDocument();

    const saveButton = getByTestId("create-new-expense-type-btn");
    expect(saveButton).not.toHaveClass("ant-btn-loading");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");

    await wait();
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_TYPES);
    expect(getByText(/successfully/i)).toBeInTheDocument();
  });

  it("should redirect to previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByText } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    await wait();
    const breadcrumb = getByText("Expense Types");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_TYPES);
  });

  it("should redirect to previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByTestId } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    await wait();
    const cancel = getByTestId("cancel-btn");
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_TYPES);
  });
});
