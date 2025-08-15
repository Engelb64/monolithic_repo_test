import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";

import ExpenseFieldsPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import { GET_EXPENSE_FIELDS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import { constructRoute, EXPENSE_FIELDS_EDIT } from "../../../utils/routes";

const mockPush = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useHistory: () => ({
    push: mockPush,
  }),
}));

const authUser = {
  organization: { ID: "123", currencyCode: "USD" },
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

const notCustomExpenseFieldsMock = [
  {
    ID: "1582c2a2-9552-4530-b6e5-30f7c1fae68b",
    isUserDefined: false,
    isDeleted: false,
    name: "Not Custom Active Field",
    description: null,
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "1582c2a2-9552-4530-b6e5-30f7c1fae78e",
    isUserDefined: false,
    isDeleted: false,
    name: "Not Custom Active Field 2",
    description: null,
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "e364522a-6ac5-4b9b-bf63-266500d7121c",
    isUserDefined: false,
    isDeleted: false,
    name: "Not Custom Inactive Field",
    description: null,
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const customExpenseFieldsMock = [
  {
    ID: "6e66406e-cf5c-40a3-a8d1-b21cbbc86c92",
    isUserDefined: true,
    isDeleted: false,
    name: "Custom Active Field",
    description: null,
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "261d6165-a549-4d82-93b4-4d7ddccc26af",
    isUserDefined: true,
    isDeleted: false,
    name: "Custom Inactive Field",
    description: null,
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const allExpenseFieldsMock = [...notCustomExpenseFieldsMock, ...customExpenseFieldsMock];

const ImportedExpenseFieldsMock = [
  ...notCustomExpenseFieldsMock,
  ...customExpenseFieldsMock,
  {
    ID: "161d6165-a549-4d82-93b4-4d7ddccc25af",
    isUserDefined: true,
    isDeleted: false,
    name: "Custom Active Field",
    description: "classes from cloud",
    property: "",
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: true,
    connectorID: null,
    connectorTypeCode: ERP_TYPE_CODE.quickbooks,
    __typename: "ExpenseField",
  },
];

const getPolicyFieldsSuccessMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  result: {
    data: {
      expenseFields: allExpenseFieldsMock,
    },
  },
};

const getImportedExpenseFieldsSuccessMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  result: {
    data: {
      expenseFields: ImportedExpenseFieldsMock,
    },
  },
};

const getExpenseFieldsEmptySuccessMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  result: {
    data: {
      expenseFields: [],
    },
  },
};

const getExpenseFieldsErrorMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  error: new Error("Some error during getting expense fields"),
};

const mockCache = new InMemoryCache();

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers} mocks={mocks}>
    <AuthUserContext.Provider value={authUser}>
      <ERPConnectorsContext.Provider value={ERPContext}>
        <ExpenseFieldsPage {...rest} />
      </ERPConnectorsContext.Provider>
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("ExpenseFields page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCache.reset();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    expect(getByText("Expense Fields")).toBeInTheDocument();
  });

  it("should render list of all expense fields", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    await waitFor(() => {
      const links = getAllByTestId("expense-field-link");
      expect(links.length).toBe(allExpenseFieldsMock.length);
    });
  });

  it("should render expense fields descriptions", async () => {
    const { getByText } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    await wait();
    expect(getByText("Description")).toBeInTheDocument();
  });

  it("should render input types of the expense fields", async () => {
    const { getByText } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    await wait();
    expect(getByText("Input type")).toBeInTheDocument();
  });

  it("should render list of custom expense fields only", async () => {
    const { getByTestId, getAllByTestId } = render(
      <TestComponent mocks={[getPolicyFieldsSuccessMock]} />,
    );
    await wait();

    const toggle = getByTestId("toggle-showing-custom-fields");
    const spin = getAllByTestId("loading-spin");
    let links = getAllByTestId("expense-field-link");
    expect(toggle).not.toBeChecked();
    expect(links.length).toBe(allExpenseFieldsMock.length);

    // Check the checkbox to show only custom fields
    fireEvent.click(toggle);
    expect(spin[0]).toHaveClass("ant-spin-nested-loading");

    await wait();

    links = getAllByTestId("expense-field-link");
    expect(toggle).toBeChecked();
    expect(links.length).toBe(customExpenseFieldsMock.length);
  });

  it("should render imported expense fields", async () => {
    const { getByText } = render(<TestComponent mocks={[getImportedExpenseFieldsSuccessMock]} />);
    await wait();
    expect(getByText(/Imported/i)).toBeInTheDocument();
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const { getByAltText } = render(<TestComponent mocks={[getExpenseFieldsErrorMock]} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", () => {
    const { getByText } = render(<TestComponent mocks={[getExpenseFieldsEmptySuccessMock]} />);
    expect(getByText("No expense fields yet")).toBeInTheDocument();
  });

  it("should redirect to edit page when clicking on field item", async () => {
    const { getByText } = render(<TestComponent mocks={[getPolicyFieldsSuccessMock]} />);
    await wait();
    const validExpenseField = allExpenseFieldsMock.at(-1);
    const foundExpenseFieldElement = getByText(validExpenseField.name);

    fireEvent.click(foundExpenseFieldElement);

    expect(mockPush).toHaveBeenCalledWith(
      constructRoute(EXPENSE_FIELDS_EDIT, { id: validExpenseField.ID }),
    );
  });
});
