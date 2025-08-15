import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import PropTypes from "prop-types";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExpenseTypesPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import { GET_EXPENSE_TYPE_FIELD_VALUES, GET_PAGE_CONTEXT } from "../../../common/useExpenseTypes";
import { DEACTIVATE_LIST_ITEMS } from "../../../common/useFieldListValues";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import { constructRoute, EXPENSE_TYPES_CREATE, EXPENSE_TYPES_EDIT } from "../../../utils/routes";

const mockCache = new InMemoryCache();

const expenseFieldsMock = [
  {
    ID: "123",
    isUserDefined: false,
    isDeleted: false,
    name: "Expense Type",
    description: null,
    property: "expenseTypeID",
    canBeUsedOn: [],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const generalLedgerAccountsMock = {
  items: [
    {
      ID: "1",
      name: "gl1",
      code: "111",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "2",
      name: "gl2",
      code: "222",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "3",
      name: "gl3",
      code: "333",
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "4",
      name: "gl4",
      code: "444",
      __typename: "GeneralLedgerAccount",
    },
  ],
  __typename: "GeneralLedgerAccounts",
};

const expenseTypesMock = [
  {
    ID: "1",
    name: "Airfair",
    isDeleted: false,
    externalID: "123",
    ruleIDs: [],
    glCodeID: generalLedgerAccountsMock.items[0].ID,
    glCode: `${generalLedgerAccountsMock.items[0].code} - ${generalLedgerAccountsMock.items[0].name}`,
    __typename: "ExpenseFieldValues",
  },
  {
    ID: "2",
    name: "Meal",
    isDeleted: false,
    externalID: "123",
    ruleIDs: [],
    glCodeID: generalLedgerAccountsMock.items[1].ID,
    glCode: `${generalLedgerAccountsMock.items[1].code} - ${generalLedgerAccountsMock.items[1].name}`,
    __typename: "ExpenseFieldValues",
  },
  {
    ID: "3",
    name: "Transportation",
    isDeleted: false,
    externalID: "123",
    ruleIDs: [],
    glCodeID: generalLedgerAccountsMock.items[2].ID,
    glCode: `${generalLedgerAccountsMock.items[2].code} - ${generalLedgerAccountsMock.items[2].name}`,
    __typename: "ExpenseFieldValues",
  },
];

const deactivatedExpenseTypesMock = [
  {
    ID: "4",
    name: "Advertising",
    isDeleted: true,
    externalID: "123",
    ruleIDs: [],
    glCodeID: generalLedgerAccountsMock.items[3].ID,
    glCode: `${generalLedgerAccountsMock.items[3].code} - ${generalLedgerAccountsMock.items[3].name}`,
    __typename: "ExpenseFieldValues",
  },
];

const allExpenseTypesMock = [...deactivatedExpenseTypesMock, ...expenseTypesMock];

const getExpenseTypesSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        generalLedgerAccounts: generalLedgerAccountsMock,
        expenseFields: expenseFieldsMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPE_FIELD_VALUES,
      variables: { fieldID: "123", showDeleted: true },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: allExpenseTypesMock,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const targetExpenseTypeForDelete = expenseTypesMock[0];

const onUpdateExpenseType = jest.fn(() => {
  const deletedExpenseTypeIndex = allExpenseTypesMock.findIndex(
    (item) => item.ID === targetExpenseTypeForDelete.ID,
  );
  const expenseTypes = [
    ...allExpenseTypesMock.slice(0, deletedExpenseTypeIndex),
    {
      ...allExpenseTypesMock[deletedExpenseTypeIndex],
      isDeleted: true,
    },
    ...allExpenseTypesMock.slice(deletedExpenseTypeIndex + 1),
  ];
  mockCache.writeQuery({
    query: GET_EXPENSE_TYPE_FIELD_VALUES,
    variables: { fieldID: "123", showDeleted: true },
    data: {
      expenseFieldValues: {
        items: expenseTypes,
        __typename: "ExpenseFieldValues",
      },
    },
  });
  return {
    data: {
      deactivateExpenseFieldValues: [
        {
          ID: targetExpenseTypeForDelete.ID,
          isDeleted: true,
          __typename: "ExpenseFieldValue",
        },
      ],
    },
  };
});

const getDeactivateExpenseTypeSuccessMock = {
  request: {
    query: DEACTIVATE_LIST_ITEMS,
    variables: { fieldID: "123", listItemIDs: [targetExpenseTypeForDelete.ID] },
  },
  result: onUpdateExpenseType,
};

const getExpenseTypesErrorMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        generalLedgerAccounts: generalLedgerAccountsMock,
        expenseFields: expenseFieldsMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPE_FIELD_VALUES,
      variables: { fieldID: "error" },
    },
    error: new Error("aw shucks"),
  },
];

const mockERPConnectors = {};

const authUserMock = {
  roles: [RoleCode.FM],
  toggles: [],
};

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <Router>
    <ERPConnectorsContext.Provider value={mockERPConnectors}>
      <MockedProvider
        mocks={mocks}
        cache={mockCache}
        resolvers={localResolvers.resolvers}
        addTypename
      >
        <AuthUserContext.Provider value={authUser}>
          <ExpenseTypesPage {...rest} />
        </AuthUserContext.Provider>
      </MockedProvider>
    </ERPConnectorsContext.Provider>
    <Notifier />
  </Router>
);

TestComponent.propTypes = {
  mocks: PropTypes.array,
};

describe("ExpenseTypesPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
    mockCache.writeQuery({
      query: GET_EXPENSE_TYPE_FIELD_VALUES,
      data: {
        expenseFieldValues: { items: [], __typename: "ExpenseFieldValueList" },
      },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={[]} />);
    expect(getByText("Expense Types")).toBeInTheDocument();
  });

  it("should render list of expense types", async () => {
    const { findAllByTestId, findByTestId } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} />,
    );
    await wait();
    const toggle = await findByTestId("toggle-showing-expense-type");
    const links = await findAllByTestId("expense-type-link");

    expect(toggle).not.toBeChecked();
    expect(links.length).toBe(expenseTypesMock.length);
  });

  it("should render loading", async () => {
    const { container } = render(<TestComponent mocks={getExpenseTypesSuccessMock} />);
    const spin = container.querySelectorAll(".ant-spin-nested-loading");
    expect(spin[0]).toBeVisible();
  });

  it("should render error", async () => {
    const { findByAltText } = render(<TestComponent mocks={getExpenseTypesErrorMock} />);
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", async () => {
    const onlyDeactivated = [
      {
        request: {
          query: GET_EXPENSE_TYPE_FIELD_VALUES,
        },
        result: { data: { expenseTypes: deactivatedExpenseTypesMock } },
      },
    ];
    const { findByText } = render(<TestComponent mocks={onlyDeactivated} />);
    expect(await findByText("No Expense Types created yet")).toBeInTheDocument();
  });

  it("should display expense types sorted ascending by default", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getExpenseTypesSuccessMock} />);
    const links = await findAllByTestId("expense-type-link");
    links.forEach((nameNode, index) => {
      expect(nameNode).toHaveTextContent(expenseTypesMock[index].name);
    });
  });

  it("should display expense types sorted descending", async () => {
    const { getAllByTestId, findByTestId } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} />,
    );
    const { findByText } = within(await findByTestId("expense-fields-table"));
    const col = await findByText("Expense type");
    fireEvent.click(col);
    await waitFor(() => {
      const links = getAllByTestId("expense-type-link");
      links.forEach((nameNode, index) => {
        expect(nameNode).toHaveTextContent(
          expenseTypesMock[expenseTypesMock.length - index - 1].name,
        );
      });
    });
  });

  it("should redirect to edit page when clicking on expense type name", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { findAllByTestId } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} history={history} />,
    );
    const links = await findAllByTestId("expense-type-link");
    fireEvent.click(links[0]);
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(EXPENSE_TYPES_EDIT, {
        id: 1,
      }),
    );
  });

  it("should redirect to edit page when clicking on flyout menu", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { findAllByRole, getByText } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} history={history} />,
    );
    const flyouts = await findAllByRole("img", { name: /actions menu/i });
    fireEvent.click(flyouts[0]);

    fireEvent.click(getByText("Edit expense type"));
    await waitFor(() => {
      expect(history.push).toHaveBeenCalledWith(
        constructRoute(EXPENSE_TYPES_EDIT, {
          id: 1,
        }),
      );
    });
  });

  it("should deactivate expense type", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { getAllByRole, getByText, queryByText, getByTestId, findByText } = render(
      <TestComponent
        mocks={[...getExpenseTypesSuccessMock, getDeactivateExpenseTypeSuccessMock]}
        history={history}
      />,
    );
    await wait();
    const targetExpenseTypeName = targetExpenseTypeForDelete.name;
    const deactivateMenuItem = "Deactivate";
    const modalHeading = "Deactivate expense type?";
    const modalBody =
      "Are you sure you want to deactivate this expense type? This expense type will be removed from the list of expense types shown on the expense form.";

    const openModal = () => {
      const flyouts = getAllByRole("img", { name: /actions menu/i });
      fireEvent.click(flyouts[0]);

      expect(getByText(deactivateMenuItem)).toBeInTheDocument();

      fireEvent.click(getByText(deactivateMenuItem));

      expect(getByText(modalHeading)).toBeInTheDocument();
      expect(getByText(modalBody)).toBeInTheDocument();
    };

    const checkClosedModal = () => {
      expect(queryByText(modalHeading)).not.toBeInTheDocument();
      expect(queryByText(modalBody)).not.toBeInTheDocument();
    };

    expect(await findByText(targetExpenseTypeName)).toBeInTheDocument();

    checkClosedModal();
    openModal();

    // Cancel button
    const cancelButton = getByText("Cancel");
    fireEvent.click(cancelButton);
    expect(await findByText(targetExpenseTypeName)).toBeInTheDocument();

    checkClosedModal();
    openModal();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await wait();

    checkClosedModal();
    expect(getByText("Expense type deactivated")).toBeInTheDocument();
    expect(
      getByText(`Expense type ${targetExpenseTypeName} has been deactivated successfully`),
    ).toBeInTheDocument();
    expect(queryByText(targetExpenseTypeName)).not.toBeInTheDocument();
  });

  it("should notify the user on expense type delete failure", async () => {
    const deactivateExpenseTypeFailureMock = {
      request: {
        query: DEACTIVATE_LIST_ITEMS,
        variables: {
          fieldID: "123",
          listItemIDs: [targetExpenseTypeForDelete.ID],
        },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText, findAllByRole, findByTestId, findByText } = render(
      <TestComponent mocks={[...getExpenseTypesSuccessMock, deactivateExpenseTypeFailureMock]} />,
    );

    await wait();

    const targetExpenseTypeName = targetExpenseTypeForDelete.name;
    const deactivateMenuItem = "Deactivate";
    const modalHeading = "Deactivate expense type?";
    const modalBody =
      "Are you sure you want to deactivate this expense type? This expense type will be removed from the list of expense types shown on the expense form.";

    const openModal = async () => {
      const flyouts = await findAllByRole("img", { name: /actions menu/i });
      fireEvent.click(flyouts[0]);

      expect(getByText(deactivateMenuItem)).toBeInTheDocument();

      fireEvent.click(getByText(deactivateMenuItem));

      expect(getByText(modalHeading)).toBeInTheDocument();
      expect(getByText(modalBody)).toBeInTheDocument();
    };

    expect(await findByText(targetExpenseTypeName)).toBeInTheDocument();

    openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await wait();

    expect(await findByText(targetExpenseTypeName)).toBeInTheDocument();
    expect(getByText("Error")).toBeInTheDocument();
    expect(
      getByText(
        "We have encountered an issue deactivating this expense type, please contact Center Support at support@getcenter.com",
      ),
    ).toBeInTheDocument();
  });

  it("should load create expense type page", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { findByTestId } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} history={history} />,
    );
    const link = await findByTestId("create-new-expense-type-btn");
    fireEvent.click(link);
    expect(history.push).toHaveBeenCalledWith(EXPENSE_TYPES_CREATE);
  });

  it("should search by `string contains` criteria", async () => {
    const { findAllByTestId, findByPlaceholderText } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} />,
    );
    const search = await findByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "r" } });
    await wait(async () => {
      const links = await findAllByTestId("expense-type-link");
      expect(links.length).toBe(2);
    });
  });

  it("should highlight search word in the expense type name", async () => {
    const { findAllByText, findByPlaceholderText } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} />,
    );
    const search = await findByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "ir" } });
    expect((await findAllByText("ir")).length).toBe(2);
  });

  it("should show deactivated expense types", async () => {
    const { findAllByRole, getAllByTestId, findByTestId, container } = render(
      <TestComponent mocks={getExpenseTypesSuccessMock} />,
    );
    const toggle = await findByTestId("toggle-showing-expense-type");
    const spin = container.querySelectorAll(".ant-spin-nested-loading");
    let flyouts = await findAllByRole("img", { name: /actions menu/i });
    let links = getAllByTestId("expense-type-link");
    expect(flyouts.length).toEqual(expenseTypesMock.length);
    expect(links.length).toEqual(expenseTypesMock.length);
    expect(toggle).not.toBeChecked();

    // Show deactivated expense type
    fireEvent.click(toggle);
    expect(spin[0]).toBeVisible();

    flyouts = await findAllByRole("img", { name: /actions menu/i });
    links = getAllByTestId("expense-type-link");
    expect(toggle).toBeChecked();
    expect(flyouts.length).toEqual(expenseTypesMock.length);
    expect(links.length).toEqual(allExpenseTypesMock.length);
  });

  it("should show import CSV modal", async () => {
    const { findByRole, getByText, getByTestId, queryByText } = render(<TestComponent />);
    const importBtn = await findByRole("button", {
      name: "Import CSV",
    });
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    const uploadTitle = getByText("Drop CSV file to upload");
    expect(uploadTitle).toBeInTheDocument();
    const chooseFileBtn = getByTestId("csv-load-choose-btn");
    expect(chooseFileBtn).toBeInTheDocument();
    const cancelBtn = getByTestId("cancel-csv-dialog-btn");
    fireEvent.click(cancelBtn);
    const modalTitle = queryByText("Import Expense Types");
    expect(modalTitle).not.toBeInTheDocument();
  });
});
