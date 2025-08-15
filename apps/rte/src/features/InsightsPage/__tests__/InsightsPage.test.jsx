import { MockedProvider } from "@apollo/react-testing";
import { render, wait, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import InsightsPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { constructFilterQuery } from "../../../common/core-refactor/utils";
import { MonthToDate } from "../../../components/DateRangeBar";
import { GET_CUSTOM_FIELDS, GET_EXPENSE_FIELDS, SPEND_BY } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import { INSIGHTS } from "../../../utils/routes";

const queryFilter = {
  postedDateTime: {
    operator: "range",
    value: [MonthToDate.start.format(), MonthToDate.end.format()],
  },
};

const customFieldsMock = [
  {
    description: "Department/Customer Code",
    property: "customFields.modumetalList",
    __typename: "ExpensePolicyFormField",
  },
];

const expenseFieldsMock = [
  {
    ID: "1",
    isDeleted: false,
    isUserDefined: true,
    canBeUsedOn: ["insights"],
    uiType: FIELD_UI_TYPES.dropdown,
    name: "Main Department",
    description: null,
    defaultValue: null,
    values: null,
    property: "customFields.modumetalList",
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "2",
    isDeleted: false,
    isUserDefined: true,
    canBeUsedOn: [],
    uiType: FIELD_UI_TYPES.dropdown,
    name: "Main Customer Code",
    description: null,
    defaultValue: null,
    values: null,
    property: "customFields.modumetalList",
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "2",
    isDeleted: true,
    isUserDefined: true,
    canBeUsedOn: ["insights"],
    uiType: FIELD_UI_TYPES.dropdown,
    name: "Department/Customer Code",
    description: null,
    defaultValue: null,
    values: null,
    property: "customFields.modumetalList",
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const spendByCostCenterMock = [
  {
    ID: "1",
    key: "1",
    label: "Cost Center 1",
    amount: 20,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByExpenseTypeMock = [
  {
    ID: "1",
    key: "1",
    label: "Expense Type 1",
    amount: 30,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByMerchantMock = [
  {
    ID: "1",
    key: "1",
    label: "Merchant 1",
    amount: 40,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByEmployeeMock = [
  {
    ID: "1",
    key: "1",
    label: "Employee 1",
    amount: 50,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
];

const spendByModumetalListMock = [
  {
    ID: "1",
    key: "1",
    label: "Modumetal 1",
    amount: 10,
    expenseCount: 1,
    avatarURI: null,
    __typename: "SpendData",
  },
  {
    ID: "2",
    key: "2",
    label: "Modumetal 2",
    amount: 60,
    expenseCount: 2,
    avatarURI: null,
    __typename: "SpendData",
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

const getDefaultMock = [
  {
    request: {
      query: SPEND_BY,
      variables: {
        filter: constructFilterQuery(queryFilter),
        path: "costcenter",
        pivotType: "costcenter",
      },
    },
    result: {
      data: {
        spendBy: spendByCostCenterMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        filter: constructFilterQuery(queryFilter),
        path: "expensetype",
        pivotType: "expensetype",
      },
    },
    result: {
      data: {
        spendBy: spendByExpenseTypeMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        filter: constructFilterQuery(queryFilter),
        path: "merchant",
        pivotType: "merchant",
      },
    },
    result: {
      data: {
        spendBy: spendByMerchantMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        filter: constructFilterQuery(queryFilter),
        path: "employee",
        pivotType: "employee",
      },
    },
    result: {
      data: {
        spendBy: spendByEmployeeMock,
      },
    },
  },
  {
    request: {
      query: SPEND_BY,
      variables: {
        filter: constructFilterQuery(queryFilter),
        path: "customFields.modumetalList",
        pivotType: "customFields.modumetalList",
      },
    },
    result: {
      data: {
        spendBy: spendByModumetalListMock,
      },
    },
  },
];

const authUser = {
  roles: [RoleCode.FM],
  organization: {
    currencyCode: "USD",
  },
  toggles: [],
};

const TestComponent = ({ history, mocks, ...rest }) => (
  <Router history={history}>
    <MockedProvider mocks={mocks} resolvers={localResolvers.resolvers} addTypename>
      <AuthUserContext.Provider value={authUser}>
        <InsightsPage match={{ params: {} }} {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </Router>
);

describe("InsightsPage component", () => {
  it("should render Insights homepage without crashing", () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { getByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    expect(getByText("Insights")).toBeInTheDocument();
  });

  it("should render standard tiles", async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { getByText, getAllByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    await waitFor(() => {
      expect(getByText("Spend by Cost Center")).toBeInTheDocument();
      expect(getAllByText("Cost Center 1").length).toEqual(2);
      expect(getByText("Spend by Expense Type")).toBeInTheDocument();
      expect(getAllByText("Expense Type 1").length).toEqual(2);
      expect(getByText("Spend by Merchant")).toBeInTheDocument();
      expect(getByText("Merchant 1")).toBeInTheDocument();
      expect(getByText("Spend by Employee")).toBeInTheDocument();
      expect(getByText("Employee 1")).toBeInTheDocument();
    });
  });

  it("should render custom fields tile", async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { findByText, getByTitle, getAllByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    expect(await findByText("Spend by Custom Field")).toBeInTheDocument();
    expect(await findByText("$0.60")).toBeInTheDocument();
    expect(getByTitle("Department/Customer Code")).toBeInTheDocument();
    await waitFor(() => {
      expect(getAllByText("Modumetal 1").length).toEqual(2);
    });
    expect(getAllByText("Modumetal 2").length).toEqual(2);
  });

  it("should not render custom fields tile", async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { queryByText } = render(<TestComponent history={history} mocks={getDefaultMock} />);
    await wait();
    expect(queryByText("Spend by Custom Field")).not.toBeInTheDocument();
  });

  it("should render custom fields tile with expense fields", async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { findByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    expect(await findByText("Spend by Custom Field")).toBeInTheDocument();
    expect(await findByText("Main Department")).toBeInTheDocument();
  });

  it("custom fields should containt deleted expense fields", async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { getByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    await wait();
    expect(getByText("Department/Customer Code")).toBeInTheDocument();
  });

  it(`custom fields should not containt non-'insights' expense fields`, async () => {
    const history = createMemoryHistory();
    history.push(INSIGHTS);
    const { queryByText } = render(
      <TestComponent
        history={history}
        mocks={[...getDefaultMock, ...getCustomFieldsSuccessMock]}
      />,
    );
    await wait();
    expect(queryByText("Main Customer Code")).not.toBeInTheDocument();
  });
});
