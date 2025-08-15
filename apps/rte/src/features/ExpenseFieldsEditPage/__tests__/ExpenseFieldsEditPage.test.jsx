import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { notification } from "antd";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExpenseFieldsEditPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import {
  DEACTIVATE_LIST_ITEMS,
  REACTIVATE_LIST_ITEMS,
  UPDATE_EXPENSE_FIELD_VALUE_NAMES,
} from "../../../common/useFieldListValues";
import { ADD_VISIBILITY_RULE } from "../../../components/VisibilityRules/Components/Modals/VisibilityRuleCreateModal";
import { UPDATE_VISIBILITY_RULE } from "../../../components/VisibilityRules/Components/Modals/VisibilityRuleEditModal";
import { REPLACE_VISIBILITY_RULE } from "../../../components/VisibilityRules/Components/Modals/VisibilityRuleReplaceModal";
import { UPDATE_EXPENSE_FIELD } from "../../../services/graphql/mutations";
import {
  FIELD_LIST_VALUES_PAGE_LIMIT,
  GET_CONDITION_BUILDER_CONTEXT,
  GET_EXPENSE_FIELD,
  GET_EXPENSE_FIELD_VALUES,
  GET_EXPENSE_FIELDS,
  GET_FIELD_LIST_VALUES,
  GET_USERS_FOR_DROPDOWN,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import * as Routes from "../../../utils/routes";

const KEY_CODES = {
  ENTER: { keyCode: 13, code: "Enter", key: "Enter" },
};

const mockCache = new InMemoryCache();
mockCache.readQuery = jest.fn(() => ({
  expenseField: {},
  expenseFields: [],
  expenseFieldValues: {},
}));
mockCache.writeQuery = jest.fn();

window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};

const authUserMock = {
  roles: [RoleCode.FM],
  toggles: [],
  organization: { ID: "123", currencyCode: "USD" },
};

const expenseFieldMock = {
  ID: "cdcc9445-1dd9-42ae-a4ca-fdc9e66d2435",
  createdDateTime: "2020-11-02T23:12:05.495Z",
  updatedDateTime: "2020-11-02T23:12:05.495Z",
  creatorID: "5df95f74f3f8c70eb8d41b3b",
  description: "Expense Field",
  name: "Expense Field",
  isDeleted: false,
  isUserDefined: true,
  mappingRuleID: null,
  property: "customFields.expenseField",
  uiType: "input-dropdown-list-search",
  values: [
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2001",
      description: null,
      name: "field of expense",
      ruleIDs: [],
      __typename: "ExpenseFieldValue",
    },
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2002",
      description: null,
      name: "army of darkness",
      ruleIDs: [],
      __typename: "ExpenseFieldValue",
    },
  ],
  defaultValue: "test",
  calculatedProperties: null,
  canBeUsedOn: [],
  visibilityRules: [],
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  rulesExceedsPayloadSize: null,
  __typename: "ExpenseField",
};

const expenseFieldsMock = [
  {
    ID: "81eb83f5-6028-4eec-9738-c6652672496c",
    createdDateTime: "2020-11-02T22:18:40.041Z",
    updatedDateTime: "2020-11-02T23:12:05.495Z",
    creatorID: "5df95f74f3f8c70eb8d41b3b",
    description: "Big Friendly Giant",
    name: "The BFG",
    isDeleted: false,
    isUserDefined: true,
    mappingRuleID: null,
    property: "customFields.theBFG",
    uiType: "input-dropdown-list-search",
    rulesExceedsPayloadSize: null,
    values: [
      {
        ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2003",
        description: null,
        name: "BFG",
        ruleIDs: [],
        isDeleted: false,
        externalID: null,
        __typename: "ExpenseFieldValue",
      },
      {
        ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2009",
        description: null,
        name: "Value 2",
        ruleIDs: ["ruleID1"],
        isDeleted: false,
        externalID: null,
        __typename: "ExpenseFieldValue",
      },
      {
        ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2012",
        description: null,
        name: "Value 3",
        ruleIDs: [],
        isDeleted: true,
        externalID: null,
        __typename: "ExpenseFieldValue",
      },
      {
        ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2018",
        description: null,
        name: "Value 4",
        ruleIDs: [],
        isDeleted: true,
        externalID: null,
        __typename: "ExpenseFieldValue",
      },
    ],
    defaultValue: "test",
    calculatedProperties: null,
    canBeUsedOn: [],
    visibilityRules: [
      {
        ID: "ruleID1",
        conditions: ['{"operator":"lte","property":"amount","value": 1234}'],
        if: "any",
        __typename: "VisibilityRule",
      },
    ],
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    connectorDimension: null,
    __typename: "ExpenseField",
  },
];

const amount = {
  ID: "amount-field",
  defaultValue: null,
  name: "Amount",
  description: "Amount",
  property: "amount",
  uiType: FIELD_UI_TYPES.inputCurrency,
  canBeUsedOn: ["approvalRule", "visibilityRule"],
  values: null,
  isDeleted: false,
  isUserDefined: false,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  __typename: "ExpenseField",
};

const cc = {
  ID: "cc-field",
  defaultValue: null,
  name: "Cost Center",
  description: "Cost Center",
  property: "costCenterID",
  uiType: FIELD_UI_TYPES.dropdown,
  canBeUsedOn: ["approvalRule", "visibilityRule"],
  values: null,
  isDeleted: false,
  isUserDefined: false,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  __typename: "ExpenseField",
};

const et = {
  ID: "et-field",
  defaultValue: null,
  name: "Expense Type",
  description: "Expense Type",
  property: "expenseTypeID",
  uiType: FIELD_UI_TYPES.dropdown,
  canBeUsedOn: ["approvalRule", "visibilityRule"],
  values: null,
  isDeleted: false,
  isUserDefined: false,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  __typename: "ExpenseField",
};

const user = {
  ID: "user-field",
  defaultValue: null,
  name: "User",
  description: "User",
  property: "userID",
  uiType: FIELD_UI_TYPES.dropdown,
  canBeUsedOn: ["approvalRule", "visibilityRule"],
  values: null,
  isDeleted: false,
  isUserDefined: false,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const xtraField = {
  ID: "xtra-field",
  defaultValue: null,
  name: "Xtra",
  description: "Xtra",
  property: "xtra",
  uiType: FIELD_UI_TYPES.inputText,
  canBeUsedOn: [],
  values: null,
  isDeleted: false,
  isUserDefined: true,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  __typename: "ExpenseField",
};

const simpleField = {
  ID: "simple-list",
  defaultValue: null,
  name: "Simple list",
  description: "Simple list",
  property: "custom.simpleList",
  uiType: FIELD_UI_TYPES.dropdown,
  canBeUsedOn: ["approvalRule", "visibilityRule"],
  values: [
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2005",
      name: "value 1",
      __typename: "ExpenseFieldValue",
    },
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2006",
      name: "value 2",
      __typename: "ExpenseFieldValue",
    },
  ],
  isDeleted: false,
  isUserDefined: true,
  mappingRuleID: null,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  connectorDimension: null,
  __typename: "ExpenseField",
};

const expenseFieldListMock = [amount, cc, et, user, xtraField, simpleField];

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  fullName: "Carmen Electra",
  emailAddress: "cardmen@example.com",
  __typename: "SimpleUser",
};

const austin = {
  ID: "1969",
  fullName: "Austin D. Powers",
  emailAddress: "austin@example.com",
  __typename: "SimpleUser",
};

const userItems = [carmen, austin];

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
  __typename: "SimpleUsers",
};

const refetchListFieldValuesQueries = [
  {
    request: {
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset: null,
        contains: "",
        showDeleted: false,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: expenseFieldsMock[0].values,
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: expenseFieldsMock[0].values.length,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          visibilityRules: [],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        showHidden: true,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: expenseFieldsMock[0].values,
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: expenseFieldsMock[0].values.length,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const getPageContextMock = {
  request: {
    query: GET_EXPENSE_FIELD,
    variables: { id: expenseFieldsMock[0].ID, injectusers: true, insertlistitems: false },
  },
  result: {
    data: {
      expenseField: expenseFieldsMock[0],
    },
  },
};

const getConditionBuilderSuccessMock = {
  request: {
    query: GET_CONDITION_BUILDER_CONTEXT,
  },
  result: {
    data: {
      expenseFields: expenseFieldListMock,
      costCenters: null,
      expenseTypes: null,
    },
  },
};

const getUsers = {
  request: {
    query: GET_USERS_FOR_DROPDOWN,
    variables: {
      limit: 25,
      archived: false,
    },
  },
  result: {
    data: {
      simpleUsers: {
        items: userItems,
        pagination: {
          next: "https://www.centercard.com/123",
          previousOffset: null,
          offset: "b4",
          pages: 1,
          totalItems: userItems.length,
          __typename: "Pagination",
        },
        __typename: "SimpleUsers",
      },
    },
  },
};

const saveVisibilityRuleSuccess = {
  request: {
    query: ADD_VISIBILITY_RULE,
    variables: {
      fieldID: expenseFieldsMock[0].ID,
      input: {
        if: "all",
        listItems: [expenseFieldsMock[0].values[0].ID],
        conditions: [{ operator: "gt", property: "amount", value: 12000 }].map(JSON.stringify),
      },
      injectusers: true,
    },
  },
  result: {
    data: {
      addVisibilityRule: {
        ID: "123",
        if: "all",
        conditions: ['{"operator":"gt","property":"amount","value":12000}'],
        __typename: "VisibilityRule",
      },
    },
  },
};

const getEditRuleSuccessMock = [
  {
    request: {
      query: UPDATE_VISIBILITY_RULE,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        ruleID: expenseFieldsMock[0].visibilityRules[0].ID,
        input: {
          if: "all",
          conditions: [{ operator: "eq", property: "userID", value: carmen.ID }].map(
            JSON.stringify,
          ),
          listItems: ["eaac1234-1dd9-42ae-a4ca-fdc9e66d2009"],
        },
        injectusers: true,
      },
    },
    result: {
      data: {
        updateVisibilityRule: [
          {
            ID: expenseFieldsMock[0].visibilityRules[0].ID,
            if: "all",
            conditions: [
              `{"operator":"eq","property":"userID","value":{"ID":${carmen.ID},"name":${carmen.fullName}}}`,
            ],
            __typename: "VisibilityRule",
          },
        ],
      },
    },
  },
];

const gqlSuccessMock = [
  {
    ...getPageContextMock,
  },
  {
    ...getUsers,
  },
  {
    ...getConditionBuilderSuccessMock,
  },
  {
    ...saveVisibilityRuleSuccess,
  },
  {
    request: {
      query: UPDATE_EXPENSE_FIELD,
      variables: {
        id: expenseFieldsMock[0].ID,
        input: {
          description: expenseFieldMock.description,
          name: expenseFieldMock.name,
        },
      },
    },
    result: {
      data: {
        updateExpenseField: {
          ...expenseFieldsMock[0],
          description: expenseFieldMock.description,
          name: expenseFieldMock.name,
        },
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD,
      variables: { id: expenseFieldsMock[0].ID, injectusers: true, insertlistitems: false },
    },
    result: {
      data: {
        expenseField: expenseFieldsMock[0],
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
  {
    request: {
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        showDeleted: false,
        includeVisibilityRules: false,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: expenseFieldsMock[0].values,
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: expenseFieldsMock[0].values.length,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          __typename: "ExpenseFieldValueList",
          visibilityRules: [],
        },
      },
    },
  },
];

const deactivateListItemSuccessMock = [
  {
    request: {
      query: DEACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[0].ID],
      },
    },
    result: {
      data: {
        deactivateExpenseFieldValues: [
          {
            ID: expenseFieldsMock[0].values[0].ID,
            isDeleted: true,
            __typename: "ExpenseFieldValueList",
          },
        ],
      },
    },
  },
  ...refetchListFieldValuesQueries,
];

const searchListItemSuccessMock = [
  {
    request: {
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        contains: expenseFieldsMock[0].values[2].name,
        offset: null,
        showDeleted: false,
        includeVisibilityRules: false,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: [expenseFieldsMock[0].values[2]],
          pagination: {
            next: null,
            previousOffset: null,
            offset: null,
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          visibilityRules: [],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const reactivateListItemSuccessMock = [
  {
    request: {
      query: REACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[2].ID],
      },
    },
    result: {
      data: {
        reactivateExpenseFieldValues: [
          {
            ID: expenseFieldsMock[0].values[2].ID,
            isDeleted: false,
            __typename: "ExpenseFieldValueList",
          },
        ],
      },
    },
  },
  ...refetchListFieldValuesQueries,
];

const deactivateBulkListItemsSuccessMock = [
  {
    request: {
      query: DEACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[0].ID, expenseFieldsMock[0].values[1].ID],
      },
    },
    result: {
      data: {
        deactivateExpenseFieldValues: [
          {
            ID: expenseFieldsMock[0].values[0].ID,
            isDeleted: true,
            __typename: "ExpenseFieldValueList",
          },
          {
            ID: expenseFieldsMock[0].values[1].ID,
            isDeleted: true,
            __typename: "ExpenseFieldValueList",
          },
        ],
      },
    },
  },
  ...refetchListFieldValuesQueries,
];

const reactivateBulkListItemsSuccessMock = [
  {
    request: {
      query: REACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[2].ID, expenseFieldsMock[0].values[3].ID],
      },
    },
    result: {
      data: {
        reactivateExpenseFieldValues: [
          {
            ID: expenseFieldsMock[0].values[2].ID,
            isDeleted: false,
            __typename: "ExpenseFieldValueList",
          },
          {
            ID: expenseFieldsMock[0].values[3].ID,
            isDeleted: false,
            __typename: "ExpenseFieldValueList",
          },
        ],
      },
    },
  },
  ...refetchListFieldValuesQueries,
];

const deactivateBulkListItemsFailureMock = [
  {
    request: {
      query: DEACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[0].ID, expenseFieldsMock[0].values[1].ID],
      },
    },
    error: {
      message: "GraphQL Error.",
    },
  },
  ...refetchListFieldValuesQueries,
];

const reactivateBulkListItemsFailureMock = [
  {
    request: {
      query: REACTIVATE_LIST_ITEMS,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        listItemIDs: [expenseFieldsMock[0].values[2].ID, expenseFieldsMock[0].values[3].ID],
      },
    },
    error: {
      message: "GraphQL Error.",
    },
  },
  ...refetchListFieldValuesQueries,
];

const renameListItemSuccess = [
  {
    request: {
      query: UPDATE_EXPENSE_FIELD_VALUE_NAMES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        input: {
          listItems: [
            {
              ID: expenseFieldsMock[0].values[0].ID,
              name: `${expenseFieldsMock[0].values[0].name} Renamed`,
            },
          ],
        },
      },
    },
    result: {
      data: {
        updateExpenseFieldValueNames: {
          appliedChanges: [
            {
              ID: expenseFieldsMock[0].values[0].ID,
              name: `${expenseFieldsMock[0].values[0].name} Renamed`,
              __typename: "ExpenseFieldValue",
            },
          ],
          notAppliedChanges: [],
          __typename: "ExpenseFieldValueNames",
        },
      },
    },
  },
  {
    request: {
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset: null,
        contains: "",
        showDeleted: false,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: expenseFieldsMock[0].values.map((item) => {
            if (item.ID === expenseFieldsMock[0].values[0].ID) {
              return {
                ...item,
                name: `${expenseFieldsMock[0].values[0].name} Renamed`,
              };
            }
            return item;
          }),
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: expenseFieldsMock[0].values.length,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          visibilityRules: [],
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: {
        fieldID: expenseFieldsMock[0].ID,
        showHidden: true,
      },
    },
    result: {
      data: {
        expenseFieldValues: {
          items: expenseFieldsMock[0].values.map((item) => {
            if (item.ID === expenseFieldsMock[0].values[0].ID) {
              return {
                ...item,
                name: `${expenseFieldsMock[0].values[0].name} Renamed`,
              };
            }
            return item;
          }),
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: expenseFieldsMock[0].values.length,
            __typename: "Pagination",
          },
          totalCount: null,
          deactivateItemsCount: null,
          __typename: "ExpenseFieldValueList",
        },
      },
    },
  },
];

const saveBulkVisibilityRuleSuccess = {
  request: {
    query: ADD_VISIBILITY_RULE,
    variables: {
      fieldID: expenseFieldsMock[0].ID,
      input: {
        if: "all",
        listItems: [expenseFieldsMock[0].values[0].ID, expenseFieldsMock[0].values[2].ID],
        conditions: [{ operator: "gt", property: "amount", value: 12000 }].map(JSON.stringify),
      },
      injectusers: true,
    },
  },
  result: {
    data: {
      addVisibilityRule: {
        ID: "123",
        if: "all",
        conditions: ['{"operator":"gt","property":"amount","value":12000}'],
        __typename: "VisibilityRule",
      },
    },
  },
};

const replaceBulkVisibilityRuleSuccess = {
  request: {
    query: REPLACE_VISIBILITY_RULE,
    variables: {
      fieldID: expenseFieldsMock[0].ID,
      input: {
        if: "all",
        listItems: [expenseFieldsMock[0].values[0].ID, expenseFieldsMock[0].values[1].ID],
        conditions: [{ operator: "gt", property: "amount", value: 12000 }].map(JSON.stringify),
      },
      injectusers: true,
    },
  },
  result: {
    data: {
      replaceVisibilityRule: {
        ID: "123",
        if: "all",
        conditions: ['{"operator":"gt","property":"amount","value":12000}'],
        __typename: "VisibilityRule",
      },
    },
  },
};

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <ERPConnectorsContext.Provider value={{}}>
          <ExpenseFieldsEditPage match={{ params: { id: expenseFieldsMock[0].ID } }} {...rest} />
        </ERPConnectorsContext.Provider>
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("ExpenseFieldsEditPage component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });

  afterEach(() => {
    Notifier.remove();
    jest.clearAllMocks();
  });

  const submitButtonId = "edit-expense-field-btn";
  const cancelButtonId = "edit-expense-field-cancel-btn";

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
    expect(await findByText(expenseFieldsMock[0].name)).toBeInTheDocument();
  });

  it("should redirect to previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    const breadcrumb = await findByText("Expense Fields");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
  });

  it("should redirect to previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByTestId } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    const cancel = await findByTestId(cancelButtonId);
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
  });

  it("should display a form and show uneditable inputs as disabled fields", async () => {
    const { findByLabelText, getByRole, queryByRole, getByTestId } = render(
      <TestComponent mocks={gqlSuccessMock} />,
    );
    const fieldName = await findByLabelText("Field name");
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe(expenseFieldsMock[0].name);

    const fieldType = getByRole("combobox");
    expect(fieldType).toBeInTheDocument();
    const { getByText: getTextInFieldType } = within(fieldType);
    expect(getTextInFieldType("List")).toBeInTheDocument();

    fireEvent.click(fieldType);
    expect(queryByRole("listbox")).not.toBeInTheDocument();

    expect(await findByLabelText("Description (optional)")).toBeInTheDocument();
    expect(getByTestId(submitButtonId)).toBeInTheDocument();
    expect(getByTestId(cancelButtonId)).toBeInTheDocument();
  });

  it("should update an Expense Field successfully", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");

    const { findByLabelText, findByTestId, findByText } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );

    const fieldName = await findByLabelText("Field name");
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe(expenseFieldsMock[0].name);
    fireEvent.change(fieldName, {
      target: { value: expenseFieldMock.name },
    });
    expect(fieldName).toBeInTheDocument();
    expect(fieldName.value).toBe("Expense Field");

    const description = await findByLabelText("Description (optional)");
    expect(description).toBeInTheDocument();
    expect(description.value).toBe(expenseFieldsMock[0].description);
    fireEvent.change(description, {
      target: { value: expenseFieldMock.description },
    });
    expect(description).toBeInTheDocument();
    expect(description.value).toBe("Expense Field");

    const saveBtn = await findByTestId(submitButtonId);
    fireEvent.submit(saveBtn);

    expect(await findByText(/successfully/i)).toBeInTheDocument();
    expect(history.replace).toHaveBeenCalledWith(Routes.EXPENSE_FIELDS);
  });

  describe("add visibility rule", () => {
    it("should show Add visibility rule dialog", async () => {
      const history = createMemoryHistory();
      jest.spyOn(history, "replace");

      const { getByTestId, findByText, findByRole, queryByRole } = render(
        <TestComponent mocks={gqlSuccessMock} history={history} />,
      );

      const listItem = await findByText("BFG");
      expect(listItem).toBeInTheDocument();

      const actionBtns = getByTestId(`invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`);
      expect(actionBtns).toBeInTheDocument();
      fireEvent.click(actionBtns);

      const addVisibilityRuleBtn = await findByText(/Add visibility rule/i);
      expect(addVisibilityRuleBtn).toBeInTheDocument();
      fireEvent.click(addVisibilityRuleBtn);
      const addVisibilityRuleDialog = await findByRole("dialog");
      expect(addVisibilityRuleDialog).toBeInTheDocument();
      expect(within(addVisibilityRuleDialog).getByText("Add visibility rule")).toBeInTheDocument();
      // Inits with amount
      expect(await findByText(amount.name)).toBeInTheDocument();
      expect(await findByText("Greater Than (>)")).toBeInTheDocument();
      expect(await findByText("all")).toBeInTheDocument();
      expect(
        within(addVisibilityRuleDialog).getByText("Then make the BFG visible in the The BFG menu."),
      ).toBeInTheDocument();
      expect(within(addVisibilityRuleDialog).getByText("Rule description")).toBeInTheDocument();
      expect(
        within(addVisibilityRuleDialog).getByText(
          "Make BFG visible when Amount is greater than ….",
        ),
      ).toBeInTheDocument();
      expect(within(addVisibilityRuleDialog).getByText("Save")).toBeInTheDocument();
      expect(within(addVisibilityRuleDialog).getByText("Cancel")).toBeInTheDocument();

      fireEvent.click(within(addVisibilityRuleDialog).getByText("Cancel"));
      await wait();

      expect(queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("should edit and validate amount value", async () => {
      const { findByText, findByTestId, findByDisplayValue } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(actionBtns);
      const addVisibilityRuleBtn = await findByText(/Add visibility rule/i);
      fireEvent.click(addVisibilityRuleBtn);

      const addConditionBtn = await findByText("Add condition");
      expect(addConditionBtn).toBeInTheDocument();
      fireEvent.click(addConditionBtn);
      const amountInput = await findByDisplayValue("$");
      fireEvent.change(amountInput, { target: { value: "$23.9" } });
      expect(amountInput.value).toBe("$23.9");
      fireEvent.blur(amountInput);
      expect(amountInput.value).toBe("$23.90");
      fireEvent.change(amountInput, { target: { value: "" } });
      fireEvent.blur(amountInput);
      expect(amountInput.value).toBe("$");
      expect(await findByText(`${amount.name} value is required.`)).toBeInTheDocument();
    });

    it("should show generated description as the condition is edited", async () => {
      const { findByTestId, findByText, getByDisplayValue, findByRole } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(actionBtns);
      const addVisibilityRuleBtn = await findByText(/Add visibility rule/i);
      fireEvent.click(addVisibilityRuleBtn);
      const addVisibilityRuleDialog = await findByRole("dialog");

      // Create a rule and check for the description.
      expect(
        await within(addVisibilityRuleDialog).findByText(
          "Make BFG visible when Amount is greater than ….",
        ),
      ).toBeInTheDocument();

      // Update operator and check description
      const operatorBtn = await findByText("Greater Than (>)");
      fireEvent.click(operatorBtn);

      const equals = await findByText("is");
      fireEvent.click(equals);

      expect(
        await within(addVisibilityRuleDialog).findByText(
          `Make BFG visible when ${amount.name} is equal to ….`,
        ),
      ).toBeInTheDocument();

      // Input an amount and check description
      const amountValue = getByDisplayValue("$");
      fireEvent.change(amountValue, { target: { value: "120" } });

      expect(
        await within(addVisibilityRuleDialog).findByText(
          `Make BFG visible when ${amount.name} is equal to $120.00.`,
        ),
      ).toBeInTheDocument();

      // Add a condition and check description
      const addConditionBtn = await findByText("Add condition");
      fireEvent.click(addConditionBtn);

      expect(
        await within(addVisibilityRuleDialog).findByText(
          `Make BFG visible when ${amount.name} is equal to $120.00 and ${cc.name} is equal to ….`,
        ),
      ).toBeInTheDocument();

      const operatorsDropdown = await findByText("all");
      fireEvent.click(operatorsDropdown);
      fireEvent.click(await findByText("any"));

      expect(
        await within(addVisibilityRuleDialog).findByText(
          `Make BFG visible when ${amount.name} is equal to $120.00 or ${cc.name} is equal to ….`,
        ),
      ).toBeInTheDocument();
    });

    it("should remove condition", async () => {
      const { findByTestId, findByText, queryAllByTestId } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(actionBtns);
      const addVisibilityRuleBtn = await findByText(/Add visibility rule/i);
      fireEvent.click(addVisibilityRuleBtn);

      const addConditionBtn = await findByText("Add condition");
      expect(addConditionBtn).toBeInTheDocument();
      fireEvent.click(addConditionBtn);
      fireEvent.click(addConditionBtn);
      let removeItemBtns = queryAllByTestId("remove-condition-btn");
      expect(removeItemBtns.length).toBe(3);
      const [removeFirstItemBtn, removeSecondItemBtn] = removeItemBtns;
      fireEvent.click(removeFirstItemBtn);
      removeItemBtns = queryAllByTestId("remove-condition-btn");
      expect(removeItemBtns.length).toBe(2);
      fireEvent.click(removeSecondItemBtn);
      removeItemBtns = queryAllByTestId("remove-condition-btn");
      expect(removeItemBtns.length).toBe(0);
      const fieldDropdown = await findByText(et.name);
      expect(fieldDropdown).toBeInTheDocument();
    });

    it("should save visibility rule successfully", async () => {
      const { findByTestId, findByText, getByDisplayValue, findByRole } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      // Open dialog
      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(actionBtns);
      const addVisibilityRuleBtn = await findByText(/Add visibility rule/i);
      fireEvent.click(addVisibilityRuleBtn);
      const addVisibilityRuleDialog = await findByRole("dialog");

      // Create a rule and check for the description.
      const amountValue = getByDisplayValue("$");
      fireEvent.change(amountValue, { target: { value: "120" } });

      expect(
        await within(addVisibilityRuleDialog).findByText(
          `Make BFG visible when ${amount.name} is greater than $120.00.`,
        ),
      ).toBeInTheDocument();

      fireEvent.click(await findByTestId("save-rule-btn"));
      expect(await findByText(`New visibility rule`)).toBeInTheDocument();
      expect(await findByText(`Visibility rule created successfully.`)).toBeInTheDocument();
    });
  });

  describe("edit visibility rule", () => {
    it("should collapse/expand visibility rules", async () => {
      const history = createMemoryHistory();
      jest.spyOn(history, "replace");

      const { findByTestId, findByText, queryByText } = render(
        <TestComponent mocks={gqlSuccessMock} history={history} />,
      );

      const listItem = await findByTestId(`show-rules-${expenseFieldsMock[0].values[1].ID}`);
      expect(listItem).toBeInTheDocument();
      expect(queryByText("Collapse rules")).not.toBeInTheDocument();
      expect(queryByText("Visibility rules")).not.toBeInTheDocument();
      expect(
        queryByText("Make visible when Amount is less than or equal to $12.34."),
      ).not.toBeInTheDocument();

      fireEvent.click(listItem);
      expect(await findByText("Visibility rules")).toBeVisible();
      expect(await findByText("Collapse rules")).toBeVisible();
      expect(
        await findByText("Make visible when Amount is less than or equal to $12.34."),
      ).toBeVisible();

      fireEvent.click(await findByText("Collapse rules"));
      expect(await findByText("Collapse rules")).not.toBeVisible();
      expect(await findByText("Visibility rules")).not.toBeVisible();
      expect(
        await findByText("Make visible when Amount is less than or equal to $12.34."),
      ).not.toBeVisible();
    });

    it("should show Edit visibility rule dialog", async () => {
      const history = createMemoryHistory();
      jest.spyOn(history, "replace");

      const { findByTestId, getByText, findByText, findByRole, queryByRole } = render(
        <TestComponent mocks={gqlSuccessMock} history={history} />,
      );

      const listItem = await findByTestId(`show-rules-${expenseFieldsMock[0].values[1].ID}`);
      expect(listItem).toBeInTheDocument();
      fireEvent.click(listItem);

      const rule1 = await findByText("Make visible when Amount is less than or equal to $12.34.");
      expect(rule1).toBeInTheDocument();
      fireEvent.click(rule1);

      const editVisibilityRuleDialog = await findByRole("dialog");
      expect(editVisibilityRuleDialog).toBeInTheDocument();
      expect(
        within(editVisibilityRuleDialog).getByText("Edit visibility rule"),
      ).toBeInTheDocument();
      // Inits with amount
      expect(getByText(amount.name)).toBeInTheDocument();
      expect(getByText("Less Than or Equals (≤)")).toBeInTheDocument();
      expect(getByText("any")).toBeInTheDocument();
      expect(
        within(editVisibilityRuleDialog).getByText(
          "Then make the Value 2 visible in the The BFG menu.",
        ),
      ).toBeInTheDocument();
      expect(within(editVisibilityRuleDialog).getByText("Rule description")).toBeInTheDocument();
      expect(
        within(editVisibilityRuleDialog).getByText(
          "Make Value 2 visible when Amount is less than or equal to $12.34.",
        ),
      ).toBeInTheDocument();
      expect(within(editVisibilityRuleDialog).getByText("Save")).toBeInTheDocument();
      expect(within(editVisibilityRuleDialog).getByText("Cancel")).toBeInTheDocument();

      fireEvent.click(within(editVisibilityRuleDialog).getByText("Cancel"));
      await wait();

      expect(queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("should update existing rule", async () => {
      const history = createMemoryHistory();
      jest.spyOn(history, "replace");

      const { findByTestId, getByText, getByTitle, queryAllByTitle, findByText, findByRole } =
        render(<TestComponent mocks={gqlSuccessMock} history={history} />);

      const listItem = await findByTestId(`show-rules-${expenseFieldsMock[0].values[1].ID}`);
      fireEvent.click(listItem);

      const rule1 = await findByText("Make visible when Amount is less than or equal to $12.34.");
      fireEvent.click(rule1);

      const editVisibilityRuleDialog = await findByRole("dialog");
      const operatorsDropdown = getByText("any");
      fireEvent.click(operatorsDropdown);
      fireEvent.click(await findByText("all"));

      const fieldDropdown = getByText(amount.name);
      expect(fieldDropdown).toBeInTheDocument();
      fireEvent.click(fieldDropdown);
      expect(getByTitle(et.name)).toBeInTheDocument();
      expect(getByTitle(user.name)).toBeInTheDocument();
      expect(getByTitle(cc.name)).toBeInTheDocument();
      expect(queryAllByTitle(xtraField.name).length).toBe(0);
      expect(getByTitle(simpleField.name)).toBeInTheDocument();

      const selectUserOption = getByTitle(user.name);
      fireEvent.click(selectUserOption);
      expect(getByText("is")).toBeInTheDocument();
      const usersDropdown = getByText(`${user.name} selection …`);
      fireEvent.click(usersDropdown);
      expect(
        await within(editVisibilityRuleDialog).findByText(
          `Make Value 2 visible when User is equal to ….`,
        ),
      ).toBeInTheDocument();

      expect(getByTitle(austin.fullName)).toBeInTheDocument();
      expect(getByTitle(carmen.fullName)).toBeInTheDocument();
      fireEvent.click(getByTitle(carmen.fullName));

      expect(
        await within(editVisibilityRuleDialog).findByText(
          `Make Value 2 visible when User is equal to ${carmen.fullName}.`,
        ),
      ).toBeInTheDocument();
    });

    it("should save updated visibility rule successfully", async () => {
      const history = createMemoryHistory();
      jest.spyOn(history, "replace");

      const { findByTestId, findByText, findByTitle, queryByRole } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...getEditRuleSuccessMock]} history={history} />,
      );

      const listItem = await findByTestId(`show-rules-${expenseFieldsMock[0].values[1].ID}`);
      fireEvent.click(listItem);

      const rule1 = await findByText("Make visible when Amount is less than or equal to $12.34.");
      fireEvent.click(rule1);

      const operatorsDropdown = await findByText("any");
      fireEvent.click(operatorsDropdown);
      fireEvent.click(await findByText("all"));

      const fieldDropdown = await findByText(amount.name);
      expect(fieldDropdown).toBeInTheDocument();
      fireEvent.click(fieldDropdown);
      const selectUserOption = await findByTitle(user.name);
      fireEvent.click(selectUserOption);
      const usersDropdown = await findByText(`${user.name} selection …`);
      fireEvent.click(usersDropdown);
      fireEvent.click(await findByTitle(carmen.fullName));
      fireEvent.click(await findByTestId("save-rule-btn"));

      expect(await findByText(`Update visibility rule`)).toBeInTheDocument();
      expect(await findByText(`Visibility rule was updated successfully.`)).toBeInTheDocument();
      expect(queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("should select/deselect list items", () => {
    it("should show selected items number", async () => {
      const { findByRole, findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
      const tableEl = await findByRole("table");

      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      expect(checkboxes.length).toEqual(5);
      fireEvent.click(checkboxes[0]);
      expect(
        await findByText(`${expenseFieldsMock[0].values.length} items selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[1]);
      expect(
        await findByText(`${expenseFieldsMock[0].values.length - 1} items selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[2]);
      expect(
        await findByText(`${expenseFieldsMock[0].values.length - 2} items selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[3]);
      expect(
        await findByText(`${expenseFieldsMock[0].values.length - 3} item selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[3]);
      expect(
        await findByText(`${expenseFieldsMock[0].values.length - 2} items selected`),
      ).toBeInTheDocument();
    });

    it("should toggle state of Reactivate List item and Deactivate List Item buttons", async () => {
      const { findByRole, getByTestId, queryByText } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );
      const tableEl = await findByRole("table");
      expect(queryByText("Deactivate list item")).not.toBeInTheDocument();
      expect(queryByText("Reactivate list item")).not.toBeInTheDocument();

      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]); // Select all
      expect(getByTestId("deactivate-list-item")).toBeEnabled();
      expect(getByTestId("reactivate-list-item")).toBeEnabled();

      fireEvent.click(checkboxes[1]); // Deselect first
      expect(getByTestId("deactivate-list-item")).toBeEnabled();
      expect(getByTestId("reactivate-list-item")).toBeEnabled();

      fireEvent.click(checkboxes[2]); // Deselect second
      // All active list items are deselected
      expect(getByTestId("deactivate-list-item")).toBeDisabled();
      expect(getByTestId("reactivate-list-item")).toBeEnabled();

      fireEvent.click(checkboxes[2]); // Select second
      expect(getByTestId("deactivate-list-item")).toBeEnabled();
      expect(getByTestId("reactivate-list-item")).toBeEnabled();

      fireEvent.click(checkboxes[3]); // Deselect third
      expect(getByTestId("deactivate-list-item")).toBeEnabled();
      expect(getByTestId("reactivate-list-item")).toBeEnabled();

      fireEvent.click(checkboxes[4]); // Deselect fourth
      // All deactivated list items are deselected
      expect(getByTestId("deactivate-list-item")).toBeEnabled();
      expect(getByTestId("reactivate-list-item")).toBeDisabled();

      fireEvent.click(checkboxes[0]); // Select all
      fireEvent.click(checkboxes[0]); // Deselect all
      expect(queryByText("Deactivate list item")).not.toBeInTheDocument();
      expect(queryByText("Reactivate list item")).not.toBeInTheDocument();
    });
  });

  describe("deactivate a list item", () => {
    it("should show confirmation dialog before deactivating a list item", async () => {
      const { findByTestId, findByText, getByRole } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      expect(actionBtns).toBeInTheDocument();
      fireEvent.click(actionBtns);
      const deactivateListItemBtn = await findByTestId(
        `deactivate-${expenseFieldsMock[0].values[0].ID}`,
      );
      expect(deactivateListItemBtn).toBeInTheDocument();
      fireEvent.click(deactivateListItemBtn);
      expect(
        await findByText(`Deactivate ${expenseFieldsMock[0].values[0].name} list item`),
      ).toBeInTheDocument();
      expect(
        await findByText(
          `Are you sure you want to deactivate ${expenseFieldsMock[0].values[0].name} list item? You will not be able to reference this list item in any expense forms or rules.`,
        ),
      ).toBeInTheDocument();
      const dialog = getByRole("dialog");
      const cancelBtn = within(dialog).getByText("Cancel");
      expect(cancelBtn).toBeInTheDocument();
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      expect(confirmDeactivateBtn).toBeInTheDocument();
    });

    it("should cancel deactivate a list item", async () => {
      const { findByTestId, queryByText, findByRole } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const actionBtns = await findByTestId(
        `invoke-actions-btn-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(actionBtns);
      const deactivateListItemBtn = await findByTestId(
        `deactivate-${expenseFieldsMock[0].values[0].ID}`,
      );
      fireEvent.click(deactivateListItemBtn);
      const dialog = await findByRole("dialog");
      const cancelBtn = within(dialog).getByText("Cancel");
      fireEvent.click(cancelBtn);
      await wait();
      expect(
        queryByText(`Deactivate ${expenseFieldsMock[0].values[0].name} list item`),
      ).not.toBeInTheDocument();
      expect(
        queryByText(
          `Are you sure you want to deactivate ${expenseFieldsMock[0].values[0].name} list item? You will not able to reference this list item in any expense forms or rules.`,
        ),
      ).not.toBeInTheDocument();
    });

    it("should deactivate a list item successfully", async () => {
      const { findByRole, findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...deactivateListItemSuccessMock]} />,
      );
      const testedListItem = expenseFieldsMock[0].values[0];

      const actionBtns = await findByTestId(`invoke-actions-btn-${testedListItem.ID}`);
      fireEvent.click(actionBtns);
      const deactivateListItemBtn = await findByTestId(`deactivate-${testedListItem.ID}`);
      fireEvent.click(deactivateListItemBtn);
      const dialog = await findByRole("dialog");
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      fireEvent.click(confirmDeactivateBtn);
      expect(await findByText(`${testedListItem.name} list item deactivated`)).toBeInTheDocument();
      expect(
        await findByText(`${testedListItem.name} list item has been deactivated successfully.`),
      ).toBeInTheDocument();
    });

    it("should notify the user on list item deactivate failure", async () => {
      const deactivateListItemFailureMock = {
        request: {
          query: DEACTIVATE_LIST_ITEMS,
          variables: {
            fieldID: expenseFieldsMock[0].ID,
            listItemIDs: [expenseFieldsMock[0].values[0].ID],
          },
        },
        error: {
          message: "GraphQL Error.",
        },
      };
      const { findByText, findByTestId, findByRole } = render(
        <TestComponent mocks={[...gqlSuccessMock, deactivateListItemFailureMock]} />,
      );
      const testedListItem = expenseFieldsMock[0].values[0];

      const actionBtns = await findByTestId(`invoke-actions-btn-${testedListItem.ID}`);
      fireEvent.click(actionBtns);
      const deactivateListItemBtn = await findByTestId(`deactivate-${testedListItem.ID}`);
      fireEvent.click(deactivateListItemBtn);
      const dialog = await findByRole("dialog");
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      fireEvent.click(confirmDeactivateBtn);
      expect(
        await findByText(
          `We have encountered an issue deactivating selected list item, please contact Center Support at support@getcenter.com.`,
        ),
      ).toBeInTheDocument();
    });
  });

  describe("reactivate a list item", () => {
    it("should reactivate a list item successfully", async () => {
      const { findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...reactivateListItemSuccessMock]} />,
      );
      const testedListItem = expenseFieldsMock[0].values[2];

      const actionBtns = await findByTestId(`invoke-actions-btn-${testedListItem.ID}`);
      fireEvent.click(actionBtns);
      const reactivateListItemBtn = await findByTestId(`reactivate-${testedListItem.ID}`);
      fireEvent.click(reactivateListItemBtn);
      expect(await findByText(`${testedListItem.name} list item reactivated`)).toBeInTheDocument();
      expect(
        await findByText(`${testedListItem.name} list item has been reactivated successfully.`),
      ).toBeInTheDocument();
    });

    it("should notify the user on list item reactivate failure", async () => {
      const reactivateListItemFailureMock = {
        request: {
          query: REACTIVATE_LIST_ITEMS,
          variables: {
            fieldID: expenseFieldsMock[0].ID,
            listItemIDs: [expenseFieldsMock[0].values[2].ID],
          },
        },
        error: {
          message: "GraphQL Error.",
        },
      };
      const { findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, reactivateListItemFailureMock]} />,
      );
      const testedListItem = expenseFieldsMock[0].values[2];

      const actionBtns = await findByTestId(`invoke-actions-btn-${testedListItem.ID}`);
      fireEvent.click(actionBtns);
      const reactivateListItemBtn = await findByTestId(`reactivate-${testedListItem.ID}`);
      fireEvent.click(reactivateListItemBtn);
      expect(
        await findByText(
          `We have encountered an issue reactivating selected list item, please contact Center Support at support@getcenter.com.`,
        ),
      ).toBeInTheDocument();
    });
  });

  describe("bulk Deactivate list items", () => {
    it("should show confirmation dialog before deactivating list items", async () => {
      const { findByRole, getByTestId, getByText, getByRole } = render(
        <TestComponent mocks={gqlSuccessMock} />,
      );

      const tableEl = await findByRole("table");

      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const deactivateListItemsBtn = getByTestId("deactivate-list-item");
      fireEvent.click(deactivateListItemsBtn);

      expect(getByText(`Deactivate 2 list items`)).toBeInTheDocument();
      expect(
        getByText(
          `Are you sure you want to deactivate 2 list items? You will not be able to reference this list items in any expense forms or rules.`,
        ),
      ).toBeInTheDocument();
      const dialog = getByRole("dialog");
      const cancelBtn = within(dialog).getByText("Cancel");
      expect(cancelBtn).toBeInTheDocument();
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      expect(confirmDeactivateBtn).toBeInTheDocument();
    });

    it("should deactivate bulk list items successfully", async () => {
      const { findByRole, findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...deactivateBulkListItemsSuccessMock]} />,
      );

      const tableEl = await findByRole("table");

      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const deactivateListItemsBtn = await findByTestId("deactivate-list-item");
      fireEvent.click(deactivateListItemsBtn);
      const dialog = await findByRole("dialog");
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      fireEvent.click(confirmDeactivateBtn);
      expect(await findByText(`Selected list items deactivated`)).toBeInTheDocument();
      expect(
        await findByText(`Selected list items have been deactivated successfully.`),
      ).toBeInTheDocument();
    });

    it("should notify the user on bulk list items deactivate failure", async () => {
      const { findByRole, findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...deactivateBulkListItemsFailureMock]} />,
      );

      const tableEl = await findByRole("table");
      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const deactivateListItemsBtn = await findByTestId("deactivate-list-item");
      fireEvent.click(deactivateListItemsBtn);
      const dialog = await findByRole("dialog");
      const confirmDeactivateBtn = within(dialog).getByText("Deactivate");
      fireEvent.click(confirmDeactivateBtn);
      expect(
        await findByText(
          `We have encountered an issue deactivating selected list items, please contact Center Support at support@getcenter.com.`,
        ),
      ).toBeInTheDocument();
    });
  });

  describe("bulk Reactivate list items", () => {
    it("should reactivate list items successfully", async () => {
      const { findByRole, findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...reactivateBulkListItemsSuccessMock]} />,
      );

      const tableEl = await findByRole("table");
      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const reactivateListItemsBtn = await findByTestId("reactivate-list-item");
      fireEvent.click(reactivateListItemsBtn);
      expect(await findByText(`Selected list items reactivated`)).toBeInTheDocument();
      expect(
        await findByText(`Selected list items have been reactivated successfully.`),
      ).toBeInTheDocument();
    });

    it("should notify the user on bulk list items reactivate failure", async () => {
      const { findByRole, findByTestId, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...reactivateBulkListItemsFailureMock]} />,
      );
      const tableEl = await findByRole("table");
      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const reactivateListItemsBtn = await findByTestId("reactivate-list-item");
      fireEvent.click(reactivateListItemsBtn);
      expect(
        await findByText(
          `We have encountered an issue reactivating selected list items, please contact Center Support at support@getcenter.com.`,
        ),
      ).toBeInTheDocument();
    });
  });

  describe("rename list item", () => {
    beforeEach(() => {
      mockCache.reset();
      mockCache.writeData({ data: localResolvers.data });
    });

    afterEach(() => {
      jest.clearAllMocks();
    });

    it("should rename list items successfully", async () => {
      const { queryByText, findByText, findByPlaceholderText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...renameListItemSuccess]} />,
      );

      const testItem = await findByText(expenseFieldsMock[0].values[0].name);
      expect(testItem).toBeInTheDocument();

      // rename item
      fireEvent.click(testItem);
      const textField = await findByPlaceholderText(expenseFieldsMock[0].values[0].name);
      expect(textField).toBeInTheDocument();

      const newFieldName = `${expenseFieldsMock[0].values[0].name} Renamed`;

      fireEvent.change(textField, {
        target: { value: newFieldName },
      });
      await waitFor(() => {
        expect(textField.value).toBe(newFieldName);
      });

      fireEvent.keyDown(textField, KEY_CODES.ENTER);

      await waitFor(() => {
        expect(queryByText(newFieldName)).toBeInTheDocument();
        expect(queryByText(expenseFieldsMock[0].values[0].name)).not.toBeInTheDocument();
      });
    });
  });

  describe("bulk add visibility rules", () => {
    beforeEach(() => {
      notification.destroy();
    });

    it("should add rules to selected list items successfully", async () => {
      const { findByTestId, findByRole, findByText, getByDisplayValue, getByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, saveBulkVisibilityRuleSuccess]} />,
      );

      const tableEl = await findByRole("table");
      const checkboxes = await within(tableEl).findAllByRole("checkbox");

      fireEvent.click(checkboxes[1]);
      fireEvent.click(checkboxes[3]);
      const addRulesToListItemsBtn = await findByTestId("add-bulk-visibility-rules");
      fireEvent.click(addRulesToListItemsBtn);
      const addVisibilityRuleDialog = await findByRole("dialog");

      // Create a rule and check for the description.
      expect(getByText("BFG, Value 3")).toBeInTheDocument();
      expect(getByText("Add visibility rule - 2 items selected")).toBeInTheDocument();
      const amountValue = getByDisplayValue("$");
      fireEvent.change(amountValue, { target: { value: "120" } });

      expect(
        within(addVisibilityRuleDialog).getByText(
          `Make selected items visible when ${amount.name} is greater than $120.00.`,
        ),
      ).toBeInTheDocument();

      fireEvent.click(await findByTestId("save-rule-btn"));

      expect(await findByText(`New visibility rule`)).toBeInTheDocument();
      expect(await findByText(`Visibility rule created successfully.`)).toBeInTheDocument();
    });
  });

  describe("search list items", () => {
    it("should search list items successfully", async () => {
      const { findByText, getByPlaceholderText, findAllByTestId, queryByText } = render(
        <TestComponent mocks={[...gqlSuccessMock, ...searchListItemSuccessMock]} />,
      );
      // check label
      expect(await findByText("List Items")).toBeInTheDocument();
      // check items
      expect(await findByText(expenseFieldsMock[0].values[2].name)).toBeInTheDocument();
      expect(await findByText(expenseFieldsMock[0].values[1].name)).toBeInTheDocument();
      // check search input
      expect(getByPlaceholderText("Search")).toBeInTheDocument();
      // search
      const searchField = getByPlaceholderText("Search");
      fireEvent.change(searchField, {
        target: { value: expenseFieldsMock[0].values[2].name },
      });
      await waitFor(() => {
        expect(searchField.value).toBe(expenseFieldsMock[0].values[2].name);
      });
      await wait(async () => {
        const searchResultItems = await findAllByTestId("field-value-list-item");
        expect(await findByText(expenseFieldsMock[0].values[2].name)).toBeInTheDocument();
        expect(searchResultItems.length).toBe(1);
        // check items
        expect(queryByText(expenseFieldsMock[0].values[1].name)).not.toBeInTheDocument();
      });
    });
  });

  describe("bulk replace visibility rules", () => {
    it("should replace rules to selected list items successfully", async () => {
      const { findByTestId, findByRole, findByText, getByDisplayValue, getByTestId } = render(
        <TestComponent mocks={[...gqlSuccessMock, replaceBulkVisibilityRuleSuccess]} />,
      );

      expect(
        await findByTestId(`show-rules-${expenseFieldsMock[0].values[1].ID}`),
      ).toBeInTheDocument();

      const tableEl = await findByRole("table");
      const checkboxes = await within(tableEl).findAllByRole("checkbox");
      fireEvent.click(checkboxes[1]);
      fireEvent.click(checkboxes[2]);
      const replaceRulesToListItemsBtn = getByTestId("replace-bulk-visibility-rules");
      fireEvent.click(replaceRulesToListItemsBtn);
      const replaceVisibilityRuleDialog = await findByRole("dialog");

      expect(await findByText("BFG, Value 2")).toBeInTheDocument();
      expect(await findByText("Replace visibility rules - 2 items selected")).toBeInTheDocument();
      const amountValue = getByDisplayValue("$");
      fireEvent.change(amountValue, { target: { value: "120" } });

      expect(
        await within(replaceVisibilityRuleDialog).findByText(
          `Make selected items visible when ${amount.name} is greater than $120.00.`,
        ),
      ).toBeInTheDocument();

      fireEvent.click(getByTestId("save-rule-btn"));
      expect(await findByText(`Visibility rules replaced successfully.`)).toBeInTheDocument();
      expect(await findByText(`Replace visibility rules`)).toBeInTheDocument();
    });
  });
});
