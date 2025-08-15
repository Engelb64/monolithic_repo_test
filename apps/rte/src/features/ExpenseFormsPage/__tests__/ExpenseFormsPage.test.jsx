import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";

import ExpenseFormPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_EXPENSE_FORMS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { constructRoute, EXPENSE_FORMS_EDIT } from "../../../utils/routes";

const mockPush = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useHistory: () => ({
    push: mockPush,
  }),
}));

const authUserMock = {
  organization: {
    ID: "123",
  },
};

const validExpenseFormsMock = [
  {
    ID: "3a0673e1-3039-471c-91c3-07a24606530e",
    name: "Mileage Expense Form",
    description: "When user selects Mileage Expense, use this form",
    __typename: "ExpenseForm",
  },
  {
    ID: "4fcb64c3-5141-492a-88fc-03be608f9af3",
    name: "Personal Expense Form",
    description: "When user marks expense as Personal, use this form",
    __typename: "ExpenseForm",
  },
  {
    ID: "b096a650-6ae8-4ee6-8015-ab351b38c0b0",
    name: "General Expense Form",
    description: "If expense does not trigger any any other form, then use this form",
    __typename: "ExpenseForm",
  },
];

const getValidExpenseFormsSuccessMock = [
  {
    request: {
      query: GET_EXPENSE_FORMS,
    },
    result: {
      data: { expenseForms: validExpenseFormsMock },
    },
  },
];

const getEmptyExpenseFormsSuccessMock = [
  {
    request: {
      query: GET_EXPENSE_FORMS,
    },
    result: {
      data: {
        expenseForms: [],
      },
    },
  },
];

const getExpenseFormsErrorMock = [
  {
    request: {
      query: GET_EXPENSE_FORMS,
    },
    error: new Error("Some error during getting expense forms"),
  },
];

const mockCache = new InMemoryCache();

// eslint-disable-next-line react/prop-types
const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers} mocks={mocks} addTypename>
    <AuthUserContext.Provider value={authUser}>
      <ExpenseFormPage {...rest} />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("ExpenseForms page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCache.reset();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={getValidExpenseFormsSuccessMock} />);
    expect(getByText("Expense Forms")).toBeInTheDocument();
  });

  it("should render list of expense forms", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getValidExpenseFormsSuccessMock} />);
    const links = await findAllByTestId("expense-form-link");
    expect(links.length).toBe(validExpenseFormsMock.length);
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getValidExpenseFormsSuccessMock} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const { findByAltText } = render(<TestComponent mocks={getExpenseFormsErrorMock} />);
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", () => {
    const { getByText } = render(<TestComponent mocks={getEmptyExpenseFormsSuccessMock} />);
    expect(getByText("No expense forms yet")).toBeInTheDocument();
  });

  it("should redirect to edit page when clicking on form item", async () => {
    const { findByText } = render(<TestComponent mocks={getValidExpenseFormsSuccessMock} />);
    const validExpenseForm = validExpenseFormsMock[0];
    const foundExpenseFormElement = await findByText(validExpenseForm.name);

    fireEvent.click(foundExpenseFormElement);

    expect(mockPush).toHaveBeenCalledWith(
      constructRoute(EXPENSE_FORMS_EDIT, { id: validExpenseForm.ID }),
    );
  });
});
