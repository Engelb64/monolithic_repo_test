import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";

import DataSelector from "..";
import { GET_EXPENSE_FIELD_VALUES, GET_USER_FULLNAMES } from "../../../services/graphql/queries";

const mockCache = new InMemoryCache();

const aphrodite = {
  ID: "4",
  firstName: "Aphrodite",
  lastName: "Theos",
  fullName: "Aphrodite Theos",
  __typename: "User",
};

const hercules = {
  ID: "3",
  firstName: "Hercules",
  lastName: "Hercules",
  fullName: "Hercules Hurcules",
  __typename: "User",
};

const nike = {
  ID: "5",
  firstName: "Nike",
  lastName: "Victory",
  fullName: "Nike Victory",
  __typename: "User",
};

const hera = {
  ID: "2",
  firstName: "Hera",
  lastName: "Deus",
  fullName: "Hera Deus",
  __typename: "User",
};

const zeus = {
  ID: "1",
  firstName: "Zeus",
  lastName: "Deus",
  fullName: "Zeus Deus",
  __typename: "User",
};

const userItems = [zeus, hera, nike, hercules, aphrodite];
const userItemsSorted = [aphrodite, hera, hercules, nike, zeus];

const usersMock = {
  items: userItems,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: "b4",
    pages: 1,
    totalItems: userItems.length,
    __typename: "Pagination",
  },
  __typename: "Users",
};

const getUsersSuccessMock = [
  {
    request: {
      query: GET_USER_FULLNAMES,
      variables: { limit: -1, archived: false },
    },
    result: {
      data: { users: usersMock },
    },
  },
];

const mockFieldValues = [
  {
    ID: "3c996f34-8670-42ff-a3f8-1cb37ce1a20d",
    name: "Item 1",
    description: null,
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "1626d841-1a9a-4b5b-8ef5-b37b2c08990a",
    description: null,
    name: "Item 2",
    externalID: null,
    ruleIDs: ["0b1e9d66-f3c4-4f00-9597-1d30d1e15a54"],
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "990cbf6a-b31f-4707-8ff8-b82cd8a4e827",
    description: null,
    name: "Item 3",
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "abd11c60-8882-4655-bdae-139dcf44c33f",
    description: null,
    name: "Item 4",
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "125bfab1-7d37-46b2-a050-029aa80f9d35",
    description: null,
    name: "Item 5",
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "640d6248-ff89-4f83-aced-590a9e0c0d9e",
    description: null,
    name: "Item 6",
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "8e3a2dfb-a911-4674-af1d-5d2a6e66ca6e",
    description: null,
    name: "Item 7",
    ruleIDs: [],
    externalID: null,
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "546d069d-730c-4877-9e4c-a6779b4e1a11",
    description: null,
    name: "Item 8",
    externalID: null,
    ruleIDs: ["dc503870-df64-4751-ae18-67d76ab10da3"],
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "6a186847-f3fc-46f0-8aa9-db44839a51c9",
    description: null,
    name: "Item 9",
    externalID: null,
    ruleIDs: ["6dcf7ef3-9cad-45a7-a560-440fba8e19f5"],
    __typename: "ExpenseFieldValue",
  },
  {
    ID: "6a186847-f3fc-46f0-8aa9-db44839a5110",
    description: null,
    name: "Item 10",
    externalID: null,
    ruleIDs: ["6dcf7ef3-9cad-45a7-a560-440fba8e19f5"],
    __typename: "ExpenseFieldValue",
  },
];

const totalItems = 100;

const mocksGetValues = [
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: { fieldID: "field-id" },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockFieldValues,
          pagination: {
            next: null,
            previousOffset: null,
            offset: "next",
            pages: totalItems / mockFieldValues.length,
            totalItems,
            __typename: "Pagination",
          },
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: {
        fieldID: "field-id",
        contains: "3",
        offset: null,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockFieldValues.filter((value) => value.name.includes("3")),
          pagination: {
            next: null,
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems,
            __typename: "Pagination",
          },
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: {
        fieldID: "field-id",
        contains: "1",
        offset: null,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: mockFieldValues.filter((value) => value.name.includes("1")),
          pagination: {
            next: null,
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 2,
            __typename: "Pagination",
          },
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const testCases = [
  [
    "from query",
    {
      query: GET_USER_FULLNAMES,
      variables: { limit: -1, archived: false },
      queryDataField: "users",
      optionValue: "fullName",
      mocks: getUsersSuccessMock,
    },
  ],
  [
    "from children",
    {
      variables: { fieldID: "user-field-id" },
      children: userItems,
      offset: null,
      totalValuesSize: userItems.length,
      optionValue: "fullName",
    },
  ],
];

const sort = (vals) =>
  vals.sort((a, b) => {
    const nameA = a.fullName.toLowerCase();
    const nameB = b.fullName.toLowerCase();
    if (nameA < nameB) {
      return -1;
    }
    if (nameA > nameB) {
      return 1;
    }
    return 0;
  });

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} addTypename>
    <DataSelector {...rest} />
  </MockedProvider>
);

describe("DataSelector component", () => {
  afterEach(() => {
    mockCache.reset();
  });

  describe.each(testCases)("%s", (_, dsProps) => {
    it("should render without crashing", async () => {
      const { findByRole } = render(<TestComponent {...dsProps} />);
      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
    });

    it("should render user list", async () => {
      const { findByRole, queryAllByRole } = render(<TestComponent {...dsProps} />);
      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
      fireEvent.click(select);
      await waitFor(() => {
        const items = queryAllByRole("option");
        expect(items[0].innerHTML).toBe(userItems[0].fullName);
        expect(items[1].innerHTML).toBe(userItems[1].fullName);
        expect(items[2].innerHTML).toBe(userItems[2].fullName);
        expect(items[3].innerHTML).toBe(userItems[3].fullName);
        expect(items[4].innerHTML).toBe(userItems[4].fullName);
      });
    });

    it("should render sorted user list", async () => {
      const { findByRole, queryAllByRole } = render(<TestComponent {...dsProps} sort={sort} />);
      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
      fireEvent.click(select);
      await waitFor(() => {
        const items = queryAllByRole("option");
        expect(items[0].innerHTML).toBe(userItemsSorted[0].fullName);
        expect(items[1].innerHTML).toBe(userItemsSorted[1].fullName);
        expect(items[2].innerHTML).toBe(userItemsSorted[2].fullName);
        expect(items[3].innerHTML).toBe(userItemsSorted[3].fullName);
        expect(items[4].innerHTML).toBe(userItemsSorted[4].fullName);
      });
    });

    it("should render value (not ID)", async () => {
      const { findByRole } = render(<TestComponent {...dsProps} value={zeus.ID} sort={sort} />);

      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
      expect(within(select).getByText(zeus.fullName)).toBeInTheDocument();
    });

    it("should render alternative value if value is unavailable in options", async () => {
      const { findByRole, getAllByRole } = render(
        <TestComponent
          {...dsProps}
          value={{
            ID: "123321",
            fullName: "Alt user",
          }}
          sort={sort}
        />,
      );

      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
      expect(within(select).getByText("Alt user")).toBeInTheDocument();
      fireEvent.click(select);
      expect(within(select).queryByTitle("")).not.toBeInTheDocument();

      await waitFor(() => {
        const items = getAllByRole("option");
        expect(items.length).toBe(5);
        expect(items[0].innerHTML).toBe(userItemsSorted[0].fullName);
        expect(items[4].innerHTML).toBe(userItemsSorted[4].fullName);
      });
    });

    it("should render value if key and label are null", async () => {
      const { findByRole, getAllByRole } = render(
        <TestComponent
          {...dsProps}
          value={{
            ID: null,
            fullName: null,
          }}
        />,
      );

      const select = await findByRole("combobox");
      expect(select).toBeInTheDocument();
      fireEvent.click(select);
      expect(await within(select).findByTitle("")).toBeInTheDocument();

      await waitFor(() => {
        const items = getAllByRole("option");
        expect(items.length).toBe(5);
        expect(items[0].innerHTML).toBe(userItems[0].fullName);
        expect(items[4].innerHTML).toBe(userItems[4].fullName);
      });
    });
  });

  it("should not load values if there is no query", async () => {
    const testProps = {
      notFoundContent: "No results",
    };

    const { findByRole, queryAllByRole } = render(
      <TestComponent mocks={mocksGetValues} {...testProps} />,
    );
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    await waitFor(() => {
      const items = queryAllByRole("option");
      expect(items.length).toBe(1);
      expect(items[0].innerHTML).toBe("No results");
    });
  });

  it("should load values if there are no children", async () => {
    const testProps = {
      query: GET_EXPENSE_FIELD_VALUES,
      queryDataField: "expenseFieldValues",
      serverSearchKey: "contains",
      variables: { fieldID: "field-id" },
      notFoundContent: "No results",
    };

    const { findByRole, queryAllByRole } = render(
      <TestComponent mocks={mocksGetValues} {...testProps} />,
    );
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    await waitFor(() => {
      const items = queryAllByRole("option");
      expect(items[0].innerHTML).toBe(mockFieldValues[0].name);
      expect(items[mockFieldValues.length - 1].title).toBe(mockFieldValues.at(-1).name);
    });
  });

  it("should use client search for passed children without pagination", async () => {
    const testProps = {
      query: GET_EXPENSE_FIELD_VALUES,
      queryDataField: "expenseFieldValues",
      serverSearchKey: "contains",
      variables: { fieldID: "field-id" },
      children: mockFieldValues,
      offset: null,
      totalValuesSize: mockFieldValues.length,
    };
    const { findByRole, queryAllByRole } = render(<TestComponent {...testProps} />);
    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);
    const textbox = await findByRole("textbox");
    fireEvent.change(textbox, { target: { value: "2" } });
    await waitFor(() => {
      const items = queryAllByRole("option");
      expect(items.length).toBe(1);
      expect(items[0].innerHTML).toBe(mockFieldValues[1].name);
    });
  });

  it("should use server search for passed children with pagination", async () => {
    const testProps = {
      query: GET_EXPENSE_FIELD_VALUES,
      queryDataField: "expenseFieldValues",
      serverSearchKey: "contains",
      variables: { fieldID: "field-id" },
      children: mockFieldValues.slice(0, 5),
      offset: "next",
      totalValuesSize: 100,
    };

    const { findByRole, queryAllByRole } = render(
      <TestComponent mocks={mocksGetValues} {...testProps} />,
    );

    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);

    await waitFor(() => {
      const items = queryAllByRole("option");
      expect(items.length).toBe(5);
      expect(items[0].innerHTML).toBe(mockFieldValues[0].name);
      expect(items[4].innerHTML).toBe(mockFieldValues[4].name);
    });

    const textbox = await findByRole("textbox");
    fireEvent.change(textbox, { target: { value: "3" } });

    await waitFor(() => {
      const searchResultItems = queryAllByRole("option");
      expect(searchResultItems.length).toBe(1);
      expect(searchResultItems[0].innerHTML).toBe(mockFieldValues[2].name);
    });
  });

  it("should use server search for given fieldID without passed children", async () => {
    const testProps = {
      query: GET_EXPENSE_FIELD_VALUES,
      queryDataField: "expenseFieldValues",
      serverSearchKey: "contains",
      variables: { fieldID: "field-id" },
    };

    const { findByRole, queryAllByRole } = render(
      <TestComponent mocks={mocksGetValues} {...testProps} />,
    );

    const select = await findByRole("combobox");
    expect(select).toBeInTheDocument();
    fireEvent.click(select);

    await waitFor(() => {
      const items = queryAllByRole("option");
      expect(items.length).toBe(10);
      expect(items[0].innerHTML).toBe(mockFieldValues[0].name);
    });

    const textbox = await findByRole("textbox");
    fireEvent.change(textbox, { target: { value: "1" } });

    await waitFor(() => {
      const searchResultItems = queryAllByRole("option");
      expect(searchResultItems.length).toBe(2);
      expect(searchResultItems[0].innerHTML).toBe(mockFieldValues[0].name);
      expect(searchResultItems[1].innerHTML).toBe(mockFieldValues[9].name);
    });
  });
});
