/* eslint-disable testing-library/no-node-access */

import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";
import { camelCase } from "lodash";

import ExpenseSearchBar from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_CUSTOM_FIELDS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";

const customFieldsMock = [
  {
    description: "Trip Name",
    property: "customFields.tripName",
    __typename: "ExpensePolicyFormField",
  },
];

const getCustomFieldsSuccessMock = [
  {
    request: {
      query: GET_CUSTOM_FIELDS,
    },
    result: {
      data: {
        customFields: customFieldsMock,
      },
    },
  },
];

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {},
  toggles: [],
};

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers} addTypename>
    <AuthUserContext.Provider value={authUser}>
      <ExpenseSearchBar {...rest} />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("ExpenseSearchBar component", () => {
  it("should render ExpenseSearchBar without crashing", async () => {
    const { getAllByText } = render(<TestComponent mocks={getCustomFieldsSuccessMock} />);
    await wait();
    expect(getAllByText(/Search\/filter/)[0]).toBeInTheDocument();
  });

  it("should trigger min amount value", async () => {
    const onSearchFunctionMocked = jest.fn();

    const { container } = render(
      <TestComponent mocks={getCustomFieldsSuccessMock} onSearch={onSearchFunctionMocked} />,
    );

    await wait();

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(0);

    const searchBar = container.firstChild;
    const { getByPlaceholderText, getByRole } = within(searchBar);

    const rangeInput = getByPlaceholderText(/Amount Min\s+~\s+Max/i);
    fireEvent.click(rangeInput);

    const minInput = getByRole("textbox", { name: /min/i });
    const applyButton = getByRole("button", { name: /apply/i });
    fireEvent.change(minInput, { target: { value: 100 } });
    fireEvent.click(applyButton);

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
    expect(onSearchFunctionMocked).toHaveBeenCalledWith(
      { amount: { operator: "range", value: [10000, 99999999] } },
      { amount: { max: undefined, min: 100 } },
    );
  });

  it("should trigger max amount value", async () => {
    const onSearchFunctionMocked = jest.fn();

    const { container } = render(
      <TestComponent mocks={getCustomFieldsSuccessMock} onSearch={onSearchFunctionMocked} />,
    );

    await wait();

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(0);

    const searchBar = container.firstChild;
    const { getByPlaceholderText, getByRole } = within(searchBar);

    const rangeInput = getByPlaceholderText(/Amount Min\s+~\s+Max/i);
    fireEvent.click(rangeInput);

    const maxInput = getByRole("textbox", { name: /max/i });
    const applyButton = getByRole("button", { name: /apply/i });
    fireEvent.change(maxInput, { target: { value: 100 } });
    fireEvent.click(applyButton);

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
    expect(onSearchFunctionMocked).toHaveBeenCalledWith(
      { amount: { operator: "range", value: [-99999999, 10000] } },
      { amount: { max: 100, min: undefined } },
    );
    fireEvent.click(rangeInput);
    const clearBtn = getByRole("button", { name: /clear/i });
    fireEvent.click(clearBtn);
    fireEvent.click(applyButton);
  });

  it("should render search by flags popover without crashing", async () => {
    const { container } = render(<TestComponent mocks={getCustomFieldsSuccessMock} />);

    await wait();

    const searchBar = container.firstChild;
    const { getByPlaceholderText, getByRole } = within(searchBar);

    const flagsInput = getByPlaceholderText("Flags");
    fireEvent.click(flagsInput);

    const searchFiltersInput = getByPlaceholderText("Search filters");
    const selectAllCheckbox = getByRole("checkbox", { name: /select all/i });
    const overdueCheckbox = getByRole("checkbox", { name: /overdue/i });
    const personalCheckbox = getByRole("checkbox", { name: /personal/i });
    const policyCheckbox = getByRole("checkbox", { name: /policy violation/i });
    const splitCheckbox = getByRole("checkbox", { name: /split/i });

    const applyButton = getByRole("button", { name: /apply/i });
    const clearButton = getByRole("button", { name: /clear/i });

    expect(searchFiltersInput).toBeInTheDocument();
    expect(selectAllCheckbox).toBeInTheDocument();
    expect(overdueCheckbox).toBeInTheDocument();
    expect(personalCheckbox).toBeInTheDocument();
    expect(policyCheckbox).toBeInTheDocument();
    expect(splitCheckbox).toBeInTheDocument();
    expect(applyButton).toBeInTheDocument();
    expect(clearButton).toBeInTheDocument();
  });

  it("should search by all flags", async () => {
    const onSearchFunctionMocked = jest.fn();

    const { container } = render(
      <TestComponent mocks={getCustomFieldsSuccessMock} onSearch={onSearchFunctionMocked} />,
    );

    await wait();

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(0);

    const searchBar = container.firstChild;
    const { getByPlaceholderText, getByRole } = within(searchBar);

    const flagsInput = getByPlaceholderText("Flags");
    fireEvent.click(flagsInput);

    const selectAllCheckbox = getByRole("checkbox", { name: /select all/i });
    const applyButton = getByRole("button", { name: /apply/i });

    expect(selectAllCheckbox).toBeInTheDocument();
    expect(applyButton).toBeInTheDocument();
    fireEvent.click(selectAllCheckbox);
    fireEvent.click(applyButton);

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
    expect(onSearchFunctionMocked).toHaveBeenCalledWith(
      {
        bubbles: {
          value: ["overdue", "personal", "Reimbursable", "policyViolation", "split"],
          operator: "contains",
        },
      },
      {
        bubbles: {
          searchFilters: null,
          selectAll: true,
          overdue: true,
          personal: true,
          Reimbursable: true,
          policyViolation: true,
          split: true,
        },
        amount: {
          max: null,
          min: null,
        },
      },
    );
  });

  it.each(["Overdue", "Policy Violation", "Personal", "Split"])(
    `should search by %s flag`,
    async (flag) => {
      const onSearchFunctionMocked = jest.fn();

      const { container } = render(
        <TestComponent mocks={getCustomFieldsSuccessMock} onSearch={onSearchFunctionMocked} />,
      );

      await wait();

      expect(onSearchFunctionMocked).toHaveBeenCalledTimes(0);

      const searchBar = container.firstChild;
      const { getByPlaceholderText, getByRole } = within(searchBar);

      const flagsInput = getByPlaceholderText("Flags");
      fireEvent.click(flagsInput);

      const selectAllCheckbox = getByRole("checkbox", { name: flag });
      const applyButton = getByRole("button", { name: /apply/i });

      expect(selectAllCheckbox).toBeInTheDocument();
      expect(applyButton).toBeInTheDocument();
      fireEvent.click(selectAllCheckbox);
      fireEvent.click(applyButton);

      const filter = {};
      const rawFilter = {
        bubbles: {
          searchFilters: null,
          selectAll: false,
          overdue: null,
          personal: null,
          policyViolation: null,
          split: null,
          Reimbursable: false,
        },
        amount: {
          max: null,
          min: null,
        },
      };
      const filterValue = camelCase(flag);
      filter.bubbles = {
        value: [filterValue],
        operator: "contains",
      };
      rawFilter.bubbles[filterValue] = true;
      expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
      expect(onSearchFunctionMocked).toHaveBeenCalledWith(filter, rawFilter);
    },
  );

  it.each([
    "Paid - Indirect",
    "Paid - Direct",
    "Payment Error",
    "Pending Payment",
    "Pending Transfer",
    "Denied Payment",
    "Unpaid",
  ])(`should search by %s flag`, async (flag) => {
    const onSearchFunctionMocked = jest.fn();
    const userWithToggleMock = {
      ID: "5ce46eed6b24680e065a0be2",
      organization: { ID: "unit_test" },
      toggles: [featureFlags.REIMBURSEMENTS],
    };
    const { container } = render(
      <TestComponent
        mocks={getCustomFieldsSuccessMock}
        onSearch={onSearchFunctionMocked}
        authUser={userWithToggleMock}
        orgDwollaCustomerData={{
          orgDwollaCustomerInfo: {
            customerID: "77b490e1-1a0d-47e7-a8ca-0e38df320361",
            isDirectReimbursable: true,
            wasDirectPolicyEverSelected: true,
            fundingSources: [],
            maxExpenseAmount: 1000000,
            __typename: "DwollaCustomerOrgInfo",
          },
        }}
      />,
    );

    await wait();

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(0);

    const searchBar = container.firstChild;
    const { getByPlaceholderText, getByRole } = within(searchBar);

    const flagsInput = getByPlaceholderText("Flags");
    fireEvent.click(flagsInput);

    const selectAllCheckbox = getByRole("checkbox", { name: flag });
    const applyButton = getByRole("button", { name: /apply/i });

    expect(selectAllCheckbox).toBeInTheDocument();
    expect(applyButton).toBeInTheDocument();
    fireEvent.click(selectAllCheckbox);
    fireEvent.click(applyButton);

    const filter = {};
    const rawFilter = {
      bubbles: {
        searchFilters: null,
        selectAll: false,
        overdue: null,
        personal: null,
        policyViolation: null,
        split: null,
        "Paid - Direct": null,
        "Paid - Indirect": null,
        "Payment Error": null,
        "Pending Payment": null,
        "Pending Transfer": null,
        "Denied Payment": null,
        Unpaid: null,
        Reimbursable: null,
      },
      amount: {
        max: null,
        min: null,
      },
    };
    filter.bubbles = {
      value: ["Reimbursable", flag],
      operator: "contains",
    };
    rawFilter.bubbles[flag] = true;
    rawFilter.bubbles.Reimbursable = true;

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
    expect(onSearchFunctionMocked).toHaveBeenCalledWith(filter, rawFilter);
  });

  it("should search by employee field", async () => {
    const onSearchFunctionMocked = jest.fn();

    const { container } = render(
      <TestComponent mocks={getCustomFieldsSuccessMock} onSearch={onSearchFunctionMocked} />,
    );

    await wait();

    const searchBar = within(container.firstChild);

    const searchFilter = searchBar.getByText(/Search\/filter expenses/i);
    fireEvent.click(searchFilter);

    const searchInput = searchBar.getAllByRole("textbox")[0];
    expect(searchInput).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "John Doe" } });

    const selectOption = searchBar.getByText(/in Employee/i);
    expect(selectOption).toBeInTheDocument();
    expect(selectOption.textContent).toEqual("John Doe in Employee");
    fireEvent.click(selectOption);

    expect(onSearchFunctionMocked).toHaveBeenCalledTimes(1);
    expect(onSearchFunctionMocked).toHaveBeenCalledWith(
      {
        bubbles: {
          operator: "contains",
          value: ["Reimbursable", "Unpaid"],
        },
        userFullName: {
          value: ["John Doe"],
          operator: "contains",
        },
      },
      {
        amount: {
          max: null,
          min: null,
        },
        bubbles: {
          "Denied Payment": null,
          "Paid - Direct": null,
          "Paid - Indirect": null,
          "Payment Error": null,
          "Pending Payment": null,
          "Pending Transfer": null,
          Reimbursable: true,
          Unpaid: true,
          overdue: null,
          personal: null,
          policyViolation: null,
          searchFilters: null,
          selectAll: false,
          split: null,
        },
        inputSearch: [
          {
            key: "userFullName:John Doe",
            label: "Employee",
            operator: undefined,
            value: "John Doe",
          },
        ],
      },
    );
  });
});
