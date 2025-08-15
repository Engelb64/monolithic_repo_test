import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import moment from "moment-timezone";

import { ApprovalRuleType as RuleType } from "@core/rule-builder";
import { Notifier } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_EXPENSE_FIELDS } from "../../../common/useConditionBuilderContext";
import { GET_USERS_FOR_DROPDOWN } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import CustomApprovalRulesCreatePage, { CREATE_POLICY_RULE } from "../index";

const mockCache = new InMemoryCache();

const createRuleDescription =
  "When Amount is greater than $120.00 set Pointy-Haired Boss to be an approver.";

const authUserMock = {
  organization: { ID: "123", currencyCode: "USD" },
};

const expenseFieldsMock = [
  {
    ID: "amount-field",
    property: "amount",
    name: "Amount",
    description: "amount",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.inputCurrency,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    values: null,
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "cc-field",
    property: "costCenterID",
    name: "Cost Center",
    description: "Cost Center",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.dropdown,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    values: null,
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "et-field",
    property: "expenseTypeID",
    name: "Expense Type",
    description: "Expense Type",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.dropdown,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    values: null,
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "user-field",
    property: "userID",
    name: "User",
    description: "User",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.dropdown,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    values: null,
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "xtra-field",
    property: "xtra",
    name: "Xtra",
    description: "Xtra",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.inputText,
    canBeUsedOn: [],
    values: null,
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "simple-list",
    property: "custom.simpleList",
    name: "Simple list",
    description: "Simple list",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.dropdown,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    values: [
      {
        ID: "value_1",
        name: "value 1",
        __typename: "ExpenseFieldValue",
      },
      {
        ID: "value_2",
        name: "value 2",
        __typename: "ExpenseFieldValue",
      },
    ],
    defaultValue: null,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const [amount, cc, et, user, xtra, simpleList] = expenseFieldsMock;

const getPageContextSuccessMock = [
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

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  fullName: "Buckaroo Banzai",
  emailAddress: "Buckaroo@example.com",
  __typename: "SimpleUser",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  fullName: "Carmen Electra",
  emailAddress: "Carmen@example.com",
  __typename: "SimpleUser",
};

const austin = {
  ID: "1969",
  fullName: "Austin D. Powers",
  emailAddress: "Austin@example.com",
  __typename: "SimpleUser",
};

const support = {
  ID: "5ce46eed6b24680e065a0be2",
  fullName: "Center Support",
  emailAddress: "Center@example.com",
  __typename: "SimpleUser",
};

const carson = {
  ID: "5d6857a9f8f41f0e059dd49d",
  fullName: "Carson Robinson",
  emailAddress: "Carson@example.com",
  __typename: "SimpleUser",
};

const phb = {
  ID: "phb321",
  fullName: "Pointy-Haired Boss",
  emailAddress: "Pointy@example.com",
  __typename: "SimpleUser",
};

const phil = {
  ID: "phil123",
  fullName: "Phil Boss",
  emailAddress: "Phil@example.com",
  __typename: "SimpleUser",
};

const userItems = [buckaroo, carmen, austin, support, carson];

const approverUsers = [phb, phil];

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

const getUsersSuccessMock = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      variables: {
        limit: 25,
        archived: false,
      },
    },
    result: {
      data: { simpleUsers: usersMock },
    },
  },
];

const approversMocks = {
  items: approverUsers,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: "79",
    pages: 1,
    totalItems: approverUsers.length,
    __typename: "Pagination",
  },
  __typename: "SimpleUsers",
};

const getApproversSuccessMock = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      variables: {
        limit: 25,
        archived: false,
        usertype: "employee",
      },
    },
    result: {
      data: { simpleUsers: approversMocks },
    },
  },
];

const createPolicyRule = {
  description: createRuleDescription,
  effectiveDateTime: moment().startOf("day").format(),
  endDateTime: null,
  evaluation: {
    actions: [
      {
        approvers: [
          {
            ID: phb.ID,
            fullName: phb.fullName,
          },
        ],
        operator: "setApprover",
      },
    ],
    conditions: [
      {
        operator: "gt",
        property: "amount",
        value: 12000,
        isExclusion: false,
      },
    ],
    if: "all",
  },
  status: "active",
  type: RuleType.Custom,
};

const input = {
  ...createPolicyRule,
  // Stringified AWSJSON means evaluation array items are very particular to get it to match mock query
  evaluation: {
    if: "all",
    actions: [
      '{"operator":"setApprover","approvers":[{"ID":"phb321","fullName":"Pointy-Haired Boss"}]}',
    ],
    conditions: ['{"operator":"gt","property":"amount","value":12000,"isExclusion":false}'],
  },
};

const getCreateRuleSuccessMock = [
  {
    request: {
      query: CREATE_POLICY_RULE,
      variables: { input },
    },
    result: {
      data: {
        createPolicyRule: {
          ...createPolicyRule,
          ID: "awesomeNewRule",
          __typename: "PolicyRule",
        },
      },
    },
  },
];

const getCreateRuleErrorMock = [
  {
    request: {
      query: CREATE_POLICY_RULE,
      variables: { input },
    },
    error: new Error("Error creating policy rule"),
  },
];

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers} addTypename>
    <AuthUserContext.Provider value={authUser}>
      <CustomApprovalRulesCreatePage {...rest} history={createMemoryHistory()} />
      <Notifier />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("CustomApprovalRulesCreateModal component", () => {
  afterEach(() => {
    mockCache.reset();
  });

  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={getPageContextSuccessMock} />);
    expect(await findByText("New approval rule")).toBeInTheDocument();
  });

  it("should render rule builder elements", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={getPageContextSuccessMock} />);
    // TODO: reenable when effective date is supported
    // expect(getByText('Date effective')).toBeInTheDocument();
    const conditionHeading = await findByTestId("condition-heading");
    expect(conditionHeading).toHaveTextContent("If an expense meets");
    expect(within(conditionHeading).getByText("all")).toBeInTheDocument();
    expect(conditionHeading).toHaveTextContent("of these conditions");
    expect(getByText("require approval from the following")).toBeInTheDocument();
    expect(getByText("Rule description")).toBeInTheDocument();
  });

  it("should add second condition", async () => {
    const { getByText } = render(<TestComponent mocks={getPageContextSuccessMock} />);
    await wait();
    const addConditionBtn = getByText("Add condition");
    expect(addConditionBtn).toBeInTheDocument();
    // Inits with amount
    expect(getByText(amount.name)).toBeInTheDocument();
    expect(getByText("Greater Than (>)")).toBeInTheDocument();
    fireEvent.click(addConditionBtn);
    // Adds CC
    expect(getByText(cc.name)).toBeInTheDocument();
    expect(getByText("is")).toBeInTheDocument();
  });

  it("should edit and validate amount value", async () => {
    const { getByText, getByDisplayValue } = render(
      <TestComponent mocks={getPageContextSuccessMock} />,
    );
    await wait();
    const addConditionBtn = getByText("Add condition");
    expect(addConditionBtn).toBeInTheDocument();
    fireEvent.click(addConditionBtn);
    const amountInput = getByDisplayValue("$");
    fireEvent.change(amountInput, { target: { value: "$23.9" } });
    expect(amountInput.value).toBe("$23.9");
    fireEvent.blur(amountInput);
    expect(amountInput.value).toBe("$23.90");
    fireEvent.change(amountInput, { target: { value: "" } });
    fireEvent.blur(amountInput);
    expect(amountInput.value).toBe("$");
    expect(getByText(`${amount.name} value is required.`)).toBeInTheDocument();
  });

  it("should show generated description as the condition is edited", async () => {
    const { getByText, findByText, getByDisplayValue } = render(
      <TestComponent mocks={getPageContextSuccessMock} />,
    );

    // Create a rule and check for the description.
    expect(
      await findByText(`When ${amount.name} is greater than … set … to be an approver.`),
    ).toBeInTheDocument();

    // Update operator and check description
    const operatorBtn = await findByText("Greater Than (>)");
    fireEvent.click(operatorBtn);

    const equals = await findByText("is");
    fireEvent.click(equals);

    expect(
      await findByText(`When ${amount.name} is equal to … set … to be an approver.`),
    ).toBeInTheDocument();

    // Input an amount and check description
    const amountValue = getByDisplayValue("$");
    fireEvent.change(amountValue, { target: { value: "120" } });

    expect(
      await findByText(`When ${amount.name} is equal to $120.00 set … to be an approver.`),
    ).toBeInTheDocument();

    // Add a condition and check description
    const addConditionBtn = getByText("Add condition");
    fireEvent.click(addConditionBtn);

    expect(
      await findByText(
        `When ${amount.name} is equal to $120.00 and ${cc.name} is equal to … set … to be an approver.`,
      ),
    ).toBeInTheDocument();

    const operatorsDropdown = getByText("all");
    fireEvent.click(operatorsDropdown);
    await wait();
    fireEvent.click(getByText("any"));

    expect(
      await findByText(
        `When ${amount.name} is equal to $120.00 or ${cc.name} is equal to … set … to be an approver.`,
      ),
    ).toBeInTheDocument();
  });

  it("should change field property to user and render user list", async () => {
    const { findByText, getByText, getByTitle, queryAllByTitle } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getUsersSuccessMock]} />,
    );
    const fieldDropdown = await findByText(amount.name);
    expect(fieldDropdown).toBeInTheDocument();
    fireEvent.click(fieldDropdown);
    expect(getByTitle(et.name)).toBeInTheDocument();
    expect(getByTitle(user.name)).toBeInTheDocument();
    expect(getByTitle(cc.name)).toBeInTheDocument();
    expect(queryAllByTitle(xtra.name).length).toBe(0);
    const selectUserOption = getByTitle(user.name);
    fireEvent.click(selectUserOption);
    expect(getByText("is")).toBeInTheDocument();
    const usersDropdown = getByText(`${user.name} selection …`);
    fireEvent.click(usersDropdown);
    expect(await findByText(austin.fullName)).toBeInTheDocument();
    expect(getByText(carmen.fullName)).toBeInTheDocument();
    expect(getByText(buckaroo.fullName)).toBeInTheDocument();
  });

  it("should remove condition", async () => {
    const { findByText, queryAllByTestId } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getUsersSuccessMock]} />,
    );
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
    const fieldDropdown = await findByText(et.name);
    expect(fieldDropdown).toBeInTheDocument();
    removeItemBtns = queryAllByTestId("remove-condition-btn");
    expect(removeItemBtns.length).toBe(0);
  });

  it("should render approver list in actions", async () => {
    const { findByText } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock]} />,
    );
    const approversDropdown = await findByText("Approver selection …");
    fireEvent.click(approversDropdown);
    expect(await findByText(phb.fullName)).toBeInTheDocument();
    expect(await findByText(phil.fullName)).toBeInTheDocument();
  });

  it("should have Default Approver as first option in approver list", async () => {
    const { findByText, findByRole } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock]} />,
    );
    const approversDropdown = await findByText("Approver selection …");
    fireEvent.click(approversDropdown);
    expect(await findByText("Default approver")).toBeInTheDocument();
    const approverList = await findByRole("listbox");
    const { getAllByRole } = within(approverList);
    const apps = getAllByRole("option");
    expect(apps[0]).toHaveTextContent("Default approver");
  });

  it("should create policy rule successfully", async () => {
    const handleSave = jest.fn();
    const { findByText, findByDisplayValue, getByTestId, findByRole } = render(
      <TestComponent
        mocks={[
          ...getPageContextSuccessMock,
          ...getApproversSuccessMock,
          ...getCreateRuleSuccessMock,
        ]}
        onSaveComplete={handleSave}
      />,
    );
    // Set condition
    const amountValue = await findByDisplayValue("$");
    fireEvent.change(amountValue, { target: { value: "120" } });
    // Set approver
    const approversDropdown = await findByText("Approver selection …");
    fireEvent.click(approversDropdown);
    const approverList = await findByRole("listbox");
    const selectApprover = await within(approverList).findByTitle(phb.fullName);
    fireEvent.click(selectApprover);
    expect(await findByText(createRuleDescription)).toBeInTheDocument();
    // Save
    const saveBtn = getByTestId("save-custom-approval-rule-btn");
    fireEvent.submit(saveBtn);
    const notifier = await findByText("Approval rule created successfully.");
    expect(notifier).toBeInTheDocument();
    await waitFor(() => {
      expect(handleSave).toHaveBeenCalled();
    });
  });

  it("should display an error message when failing to create policy rule", async () => {
    const { logError } = API;
    API.logError = () => {};
    try {
      const { findByText, findByDisplayValue, getByTestId, findByRole } = render(
        <TestComponent
          mocks={[
            ...getPageContextSuccessMock,
            ...getApproversSuccessMock,
            ...getCreateRuleErrorMock,
          ]}
        />,
      );
      // Set condition
      const amountValue = await findByDisplayValue("$");
      fireEvent.change(amountValue, { target: { value: "120" } });
      // Set approver
      const approversDropdown = await findByText("Approver selection …");
      fireEvent.click(approversDropdown);
      const approverList = await findByRole("listbox");
      const selectApprover = await within(approverList).findByTitle(phb.fullName);
      fireEvent.click(selectApprover);
      expect(await findByText(createRuleDescription)).toBeInTheDocument();
      // Save
      const saveBtn = getByTestId("save-custom-approval-rule-btn");
      fireEvent.submit(saveBtn);
      const notifier = await findByText("Failed to save approval rule. Please try again.");
      expect(notifier).toBeInTheDocument();
    } finally {
      API.logError = logError;
    }
  });

  it("should render all fields", async () => {
    const { findByText, getByTitle, queryByText, getAllByRole } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...getUsersSuccessMock]}
        authUser={{
          organization: { ID: "123", currencyCode: "USD" },
        }}
      />,
    );
    const fieldDropdown = await findByText(amount.name);
    expect(fieldDropdown).toBeInTheDocument();
    fireEvent.click(fieldDropdown);
    expect(getAllByRole("option")).toHaveLength(5);
    expect(getByTitle(et.name)).toBeInTheDocument();
    expect(getByTitle(user.name)).toBeInTheDocument();
    expect(getByTitle(cc.name)).toBeInTheDocument();
    expect(queryByText(xtra.name)).not.toBeInTheDocument();
    expect(getByTitle(simpleList.name)).toBeInTheDocument();
  });

  it("should render values when custom field is selected", async () => {
    const { findByText, findByTitle } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...getUsersSuccessMock]}
        authUser={{
          organization: { ID: "123", currencyCode: "USD" },
        }}
      />,
    );
    const fieldDropdown = await findByText(amount.name);
    expect(fieldDropdown).toBeInTheDocument();
    fireEvent.click(fieldDropdown);
    fireEvent.click(await findByTitle(simpleList.name));
    const customFieldDropdown = await findByText(`${simpleList.name} selection …`);
    fireEvent.click(customFieldDropdown);
    expect(await findByText(simpleList.values[0].name)).toBeInTheDocument();
    expect(await findByText(simpleList.values[1].name)).toBeInTheDocument();
  });

  it("should allow to select auto approve option and render correct description", async () => {
    const { findByText, findByTestId, findByRole } = render(
      <TestComponent mocks={getPageContextSuccessMock} />,
    );
    const actionListDropdown = await findByTestId("rule-action-dropdown");
    fireEvent.click(actionListDropdown);
    const actionList = await findByRole("listbox");
    const selectAction = await within(actionList).findByTitle("automatically approve the expense");
    expect(selectAction).toBeInTheDocument();
    fireEvent.click(selectAction);

    expect(
      await findByText(`When ${amount.name} is greater than … will be automatically approved.`),
    ).toBeInTheDocument();
  });
});
