import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";

import { Notifier } from "@core/ui-legacy";

import ExpenseFieldsCreatePage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import { CREATE_EXPENSE_FIELD } from "../../../services/graphql/mutations";
import { GET_EXPENSE_FIELDS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import * as Routes from "../../../utils/routes";

const authUserMock = {
  organization: { ID: "123", currencyCode: "USD" },
};

const mockCache = new InMemoryCache();

const expenseFieldMock = {
  ID: "cdcc9445-1dd9-42ae-a4ca-fdc9e66d2435",
  createdDateTime: "2020-11-02T23:12:05.495Z",
  creatorID: "5df95f74f3f8c70eb8d41b3b",
  description: "Expense Field",
  name: "Expense Field",
  isDeleted: false,
  isUserDefined: true,
  property: "customFields.expenseField",
  uiType: "input-dropdown-list-search",
  canBeUsedOn: [],
  values: [
    {
      ID: "value_1",
      name: "field of expense",
      __typename: "ExpenseFieldValue",
    },
    {
      ID: "value_2",
      name: "army of darkness",
      __typename: "ExpenseFieldValue",
    },
  ],
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const expenseFieldsMock = [
  {
    ID: "81eb83f5-6028-4eec-9738-c6652672496c",
    createdDateTime: "2020-11-02T22:18:40.041Z",
    creatorID: "5df95f74f3f8c70eb8d41b3b",
    description: "Big Friendly Giant",
    name: "The BFG",
    isDeleted: false,
    isUserDefined: true,
    property: "customFields.theBFG",
    uiType: "input-dropdown-list-search",
    canBeUsedOn: [],
    defaultValue: null,
    values: [
      {
        ID: "value_3",
        name: "BFG",
        __typename: "ExpenseFieldValue",
      },
    ],
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const gqlSuccessMock = [
  {
    request: {
      query: CREATE_EXPENSE_FIELD,
      variables: {
        input: {
          name: expenseFieldMock.name,
          description: expenseFieldMock.description,
          uiType: "input-text-field",
        },
      },
    },
    result: {
      data: {
        createExpenseField: expenseFieldMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELDS,
    },
    result: {
      data: {
        expenseFields: expenseFieldsMock,
      },
    },
  },
];

const gqlErrorMock = [
  {
    request: {
      query: CREATE_EXPENSE_FIELD,
      variables: {
        input: {
          name: expenseFieldsMock[0].name,
          description: expenseFieldsMock[0].description,
          uiType: "input-text-field",
        },
      },
    },
    error: new Error("Error creating expense field"),
  },
];

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => {
  window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};

  return (
    <MockedProvider
      cache={mockCache}
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <ERPConnectorsContext.Provider value={{}}>
          <ExpenseFieldsCreatePage {...rest} />
          <Notifier />
        </ERPConnectorsContext.Provider>
      </AuthUserContext.Provider>
    </MockedProvider>
  );
};

describe("ExpenseFieldsCreatePage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  const submitButtonId = "create-expense-field-btn";
  const cancelButtonId = "create-expense-field-cancel-btn";

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent />);
    expect(await findByText("New expense field")).toBeInTheDocument();
  });

  it("should redirect to previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByText } = render(<TestComponent history={history} />);

    await wait();
    const breadcrumb = getByText("Expense Fields");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
  });

  it("should redirect to previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByTestId } = render(<TestComponent history={history} />);

    await wait();
    const cancel = getByTestId(cancelButtonId);
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
  });

  it("should display a form", async () => {
    const { getByLabelText, getByTestId } = render(<TestComponent />);
    await wait();
    expect(getByLabelText("Field name")).toBeInTheDocument();
    expect(getByLabelText("Description (optional)")).toBeInTheDocument();
    expect(getByLabelText("Field type")).toBeInTheDocument();
    expect(getByTestId(submitButtonId)).toBeInTheDocument();
    expect(getByTestId(cancelButtonId)).toBeInTheDocument();
  });

  it("should validate required form fields with missing input", async () => {
    const { getByLabelText, getByTestId, getByText } = render(<TestComponent />);
    await wait();
    expect(getByLabelText("Field name")).toBeEmptyDOMElement();
    expect(getByLabelText("Field type").value).toBe(undefined);

    await wait();
    fireEvent.submit(getByTestId(submitButtonId));
    expect(getByText("Please add a field name")).toBeInTheDocument();
    expect(getByText("Please select a field type")).toBeInTheDocument();
  });

  it("should display the list search form section", async () => {
    const { getByLabelText, getByRole, getByText } = render(<TestComponent mocks={gqlErrorMock} />);
    await wait();
    const fieldName = getByLabelText("Field name");
    fireEvent.change(fieldName, {
      target: { value: expenseFieldsMock[0].name },
    });
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe("The BFG");

    const description = getByLabelText("Description (optional)");
    fireEvent.change(description, {
      target: { value: expenseFieldsMock[0].description },
    });
    expect(description).toBeInTheDocument();
    expect(description.value).toBe("Big Friendly Giant");

    const fieldType = getByRole("combobox");
    expect(fieldType).toBeInTheDocument();
    fireEvent.click(fieldType);

    const uiTypeOptions = getByText("List");
    fireEvent.click(uiTypeOptions);

    const { getByText: getFieldTypeValue } = within(fieldType);
    expect(getFieldTypeValue("List")).toBeInTheDocument();
    expect(getByText("Field options")).toBeInTheDocument();
    expect(getByText("Add list item")).toBeInTheDocument();
  });

  it("should display an error message if Expense Field creation fails", async () => {
    const { getByLabelText, getByRole, getByText, getByTestId } = render(
      <TestComponent mocks={gqlErrorMock} />,
    );
    await wait();
    const fieldName = getByLabelText("Field name");
    fireEvent.change(fieldName, {
      target: { value: expenseFieldsMock[0].name },
    });
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe("The BFG");

    const description = getByLabelText("Description (optional)");
    fireEvent.change(description, {
      target: { value: expenseFieldsMock[0].description },
    });
    expect(description).toBeInTheDocument();
    expect(description.value).toBe("Big Friendly Giant");

    const fieldType = getByRole("combobox");
    expect(fieldType).toBeInTheDocument();
    fireEvent.click(fieldType);

    const uiTypeOptions = getByText("Free-form text input");
    fireEvent.click(uiTypeOptions);

    const { getByText: getTextContent } = within(fieldType);
    expect(getTextContent("Free-form text input")).toBeInTheDocument();

    const saveBtn = getByTestId(submitButtonId);
    fireEvent.submit(saveBtn);
    expect(saveBtn).toHaveClass("ant-btn-loading");

    await wait();
    const notifier = getByText(/failed/i);
    expect(notifier).toBeInTheDocument();
  });

  it("should create an Expense Field successfully", async () => {
    mockCache.readQuery = jest.fn(() => ({
      expenseFields: [],
    }));
    mockCache.writeQuery = jest.fn();

    const history = createMemoryHistory();
    jest.spyOn(history, "replace");

    const { getByLabelText, getByTestId, getByText, getByRole } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );

    const fieldName = getByLabelText("Field name");
    fireEvent.change(fieldName, {
      target: { value: expenseFieldMock.name },
    });
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe("Expense Field");

    const description = getByLabelText("Description (optional)");
    fireEvent.change(description, {
      target: { value: expenseFieldMock.description },
    });
    expect(description).toBeInTheDocument();
    expect(description.value).toBe("Expense Field");

    const fieldType = getByRole("combobox");
    expect(fieldType).toBeInTheDocument();
    fireEvent.click(fieldType);

    const uiTypeOptions = getByText("Free-form text input");
    fireEvent.click(uiTypeOptions);

    const { getByText: getTextContent } = within(fieldType);
    expect(getTextContent("Free-form text input")).toBeInTheDocument();

    const saveBtn = getByTestId(submitButtonId);
    fireEvent.submit(saveBtn);
    expect(saveBtn).toHaveClass("ant-btn-loading");

    await wait();
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
    expect(getByText(/successfully/i)).toBeInTheDocument();
  });
});
