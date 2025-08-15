import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { ApprovalRuleType as RuleType } from "@core/rule-builder";
import { Notifier } from "@core/ui-legacy";

import CustomApprovalRulesPage, { GET_PAGE_CONTEXT } from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { DELETE_POLICY_RULE } from "../../../services/graphql/mutations";
import { GET_CONDITION_BUILDER_CONTEXT } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import { UPDATE_POLICY_RULE_ORDER } from "../CustomApprovalRulesList";

const KEY_CODES = {
  SPACEBAR: { keyCode: 32, code: "Space", key: " " },
  ARROW_DOWN: { keyCode: 40, code: "ArrowDown", key: "ArrowDown" },
  ARROW_UP: { keyCode: 38, code: "ArrowUp", key: "ArrowUp" },
};

const authUserMock = {
  organization: { ID: "123", currencyCode: "USD" },
  roles: [RoleCode.FM],
};

const autoApproveRulesMock = [
  {
    creator: "5c79d4196309a82ea0e01ada",
    events: [],
    status: "active",
    orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
    effectiveDateTime: "2020-09-09T01:58:41.455Z",
    isDeleted: false,
    description: "When Amount is less than $3.00 will be automatically approved.",
    ID: "daab522a-75aa-4a19-baa1-ad03db9c7a08",
    evaluation: {
      conditions: [
        {
          property: "amount",
          value: "300",
          operator: "lt",
        },
      ],
      if: "all",
      actions: [
        {
          operator: "autoApprove",
        },
      ],
    },
    createdDateTime: "2020-09-09T01:58:41.454Z",
    endDateTime: null,
    type: "expenses.approval.autoApprove",
    __typename: "PolicyRule",
  },
];

const policyRulesMock = [
  {
    creator: "5c79d4196309a82ea0e01adf",
    events: [],
    status: "active",
    orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
    effectiveDateTime: "2020-03-19T01:58:41.455Z",
    isDeleted: false,
    description:
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    ID: "ddab522a-75aa-4a19-baa1-ad03db9c7a08",
    evaluation: {
      conditions: [
        {
          property: "expenseTypeID",
          value: "5db9a-3e01b1d540ee-2b4467-73fds",
          operator: "eq",
        },
      ],
      if: "all",
      actions: [
        {
          approver: {
            firstName: "Test",
            lastName: "Approver",
            ID: "5bb259c23e040e3b7ad37be5",
          },
          operator: "setApproverToSpecificUser",
        },
      ],
    },
    createdDateTime: "2020-03-19T01:58:41.454Z",
    endDateTime: null,
    type: "expenses.approval.setApprover.custom",
    __typename: "PolicyRule",
  },
  {
    creator: "5c79d4196309a82ea0e01adf",
    events: [],
    status: "active",
    orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
    effectiveDateTime: "2020-05-10T21:23:19.201Z",
    isDeleted: false,
    description: "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    ID: "420aa872-af90-4084-b34a-9e430b04c1a7",
    evaluation: {
      conditions: [
        {
          property: "userID",
          value: {
            name: "Test ApproverTwo",
            ID: "5c79df28a702b82ea30c628f",
          },
          operator: "eq",
        },
      ],
      if: "all",
      actions: [
        {
          approver: {
            firstName: "Test",
            lastName: "Approver",
            ID: "5e501c5a7853a9107537cc96",
          },
          operator: "setApproverToSpecificUser",
        },
      ],
    },
    createdDateTime: "2020-05-10T21:23:19.201Z",
    endDateTime: null,
    type: "expenses.approval.setApprover.custom",
    __typename: "PolicyRule",
  },
  {
    creator: "5c79d4196309a82ea0e01adf",
    events: [],
    status: "active",
    orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
    effectiveDateTime: "2020-05-10T21:27:49.123Z",
    isDeleted: false,
    description: "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    ID: "39018d93-8f8a-4f47-b56d-aaf983012717",
    evaluation: {
      conditions: [
        {
          property: "userID",
          value: {
            name: "Test ApproverTwo",
            ID: "5c79df28a702b82ea30c628f",
          },
          operator: "eq",
        },
      ],
      if: "all",
      actions: [
        {
          approver: {
            fullName: "TEST Approver",
            ID: "5e501c5a7853a9107537cc96",
          },
          operator: "setApproverToSpecificUser",
        },
      ],
    },
    createdDateTime: "2020-05-10T21:27:49.123Z",
    endDateTime: null,
    type: "expenses.approval.setApprover.custom",
    __typename: "PolicyRule",
  },
];

const policyRuleOrderMock = {
  ruleIDs: [
    "ddab522a-75aa-4a19-baa1-ad03db9c7a08",
    "420aa872-af90-4084-b34a-9e430b04c1a7",
    "39018d93-8f8a-4f47-b56d-aaf983012717",
  ],
  __typename: "RuleOrder",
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

const getRulesSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        autoApprovalRules: [],
        customApprovalRules: policyRulesMock,
        customApprovalRulesOrder: policyRuleOrderMock,
        expenseFields: expenseFieldsMock,
      },
    },
  },
];

const getApprovalRulesSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        autoApprovalRules: autoApproveRulesMock,
        customApprovalRules: policyRulesMock,
        customApprovalRulesOrder: policyRuleOrderMock,
        expenseFields: expenseFieldsMock,
      },
    },
  },
];

const getEmptyRulesSuccessMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    result: {
      data: {
        autoApprovalRules: [],
        customApprovalRules: [],
        customApprovalRulesOrder: {
          ruleIDs: [],
          __typename: "RuleOrder",
        },
        expenseFields: [],
      },
    },
  },
];

const getRulesErrorMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
    },
    error: new Error("aw shucks"),
  },
];

const userItems = [
  {
    fullName: "TEST Approver",
    ID: "5e501c5a7853a9107537cc96",
    __typename: "User",
  },
  {
    fullName: "Test Approver",
    ID: "5bb259c23e040e3b7ad37be5",
    __typename: "User",
  },
  {
    fullName: "Test ApproverOne",
    ID: "5db9a3e01b1d540ee2b44677",
    __typename: "User",
  },
  {
    fullName: "Test ApproverTwo",
    ID: "5c79df28a702b82ea30c628f",
    __typename: "User",
  },
];

const usersMock = {
  items: userItems,
  __typename: "Users",
};

const context = {
  users: usersMock,
  expenseTypes: [
    {
      ID: "5db9a-3e01b1d540ee-2b4467-73fds",
      name: "Test Expense Type",
      __typename: "ExpenseType",
    },
  ],
  costCenters: [],
  expenseFields: expenseFieldsMock,
};

const getRulesMock = [
  {
    request: {
      query: GET_CONDITION_BUILDER_CONTEXT,
    },
    result: {
      data: context,
    },
  },
];

const contextWithoutUsers = {
  expenseTypes: [
    {
      ID: "5db9a-3e01b1d540ee-2b4467-73fds",
      name: "Test Expense Type",
      __typename: "ExpenseType",
    },
  ],
  costCenters: [],
  expenseFields: expenseFieldsMock,
};

const getRulesMockWithoutUsers = [
  {
    request: {
      query: GET_CONDITION_BUILDER_CONTEXT,
    },
    result: {
      data: contextWithoutUsers,
    },
  },
];

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
      cache={mockCache}
    >
      <AuthUserContext.Provider value={authUser}>
        <CustomApprovalRulesPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("CustomApprovalRulesPage component", () => {
  it("should render without crashing", async () => {
    const { getByText } = render(<TestComponent mocks={getEmptyRulesSuccessMock} />);
    await wait();
    expect(getByText("Approval Rules")).toBeInTheDocument();
  });

  it("should render error", async () => {
    const { getByAltText } = render(<TestComponent mocks={getRulesErrorMock} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", async () => {
    const { getByText } = render(<TestComponent mocks={getEmptyRulesSuccessMock} />);
    await wait();
    expect(getByText("No custom approval rules yet")).toBeInTheDocument();
  });

  it("should render rule in table", async () => {
    const { findByText, getAllByText } = render(
      <TestComponent mocks={[...getRulesSuccessMock, ...getRulesMock]} />,
    );
    expect(await findByText(policyRulesMock[0].description)).toBeInTheDocument();
    expect(await findByText("Mar")).toBeInTheDocument();
    expect(getAllByText("Active")[0]).toBeInTheDocument();
  });

  it("should allow rules to be dragged", async () => {
    const firstNewRuleOrder = [
      "420aa872-af90-4084-b34a-9e430b04c1a7",
      "ddab522a-75aa-4a19-baa1-ad03db9c7a08",
      "39018d93-8f8a-4f47-b56d-aaf983012717",
    ];

    const secondNewRuleOrder = [
      "39018d93-8f8a-4f47-b56d-aaf983012717",
      "420aa872-af90-4084-b34a-9e430b04c1a7",
      "ddab522a-75aa-4a19-baa1-ad03db9c7a08",
    ];

    const newPolicyRuleOrderMock = {
      ruleIDs: firstNewRuleOrder,
      __typename: "RuleOrder",
    };

    const firstOrderSuccessMock = {
      request: {
        query: UPDATE_POLICY_RULE_ORDER,
        variables: {
          type: RuleType.Custom,
          ruleIDs: firstNewRuleOrder,
        },
      },
      result: {
        data: {
          updatePolicyRuleOrder: newPolicyRuleOrderMock,
        },
      },
    };

    const secondOrderSuccessMock = {
      request: {
        query: UPDATE_POLICY_RULE_ORDER,
        variables: {
          type: RuleType.Custom,
          ruleIDs: secondNewRuleOrder,
        },
      },
      result: {
        data: {
          updatePolicyRuleOrder: newPolicyRuleOrderMock,
        },
      },
    };

    const { queryAllByText, getAllByTestId } = render(
      <TestComponent
        mocks={[
          ...getRulesSuccessMock,
          ...getRulesMock,
          firstOrderSuccessMock,
          secondOrderSuccessMock,
        ]}
      />,
    );

    await wait();

    let rules = queryAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );

    let handles = getAllByTestId(/drag-handle-[0-2]/);

    const firstItem = handles[0];

    firstItem.focus();
    expect(firstItem).toHaveFocus();

    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);
    fireEvent.keyDown(firstItem, KEY_CODES.ARROW_DOWN);
    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);

    rules = queryAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );

    // wait for debounced update function
    await new Promise((resolve) => setTimeout(resolve, 500));

    rules = queryAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );

    handles = getAllByTestId(/drag-handle-[0-2]/);

    const thirdItem = handles[2];

    thirdItem.focus();
    expect(thirdItem).toHaveFocus();

    fireEvent.keyDown(thirdItem, KEY_CODES.SPACEBAR);
    fireEvent.keyDown(thirdItem, KEY_CODES.ARROW_UP);
    fireEvent.keyDown(thirdItem, KEY_CODES.ARROW_UP);
    fireEvent.keyDown(thirdItem, KEY_CODES.SPACEBAR);

    rules = queryAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );

    // wait for debounced update function
    await new Promise((resolve) => setTimeout(resolve, 500));

    rules = queryAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
  });

  it("should show a modal on error", async () => {
    const newRuleOrder = [
      "420aa872-af90-4084-b34a-9e430b04c1a7",
      "ddab522a-75aa-4a19-baa1-ad03db9c7a08",
      "39018d93-8f8a-4f47-b56d-aaf983012717",
    ];

    const refechRulesOnFailureMock = {
      request: {
        query: GET_PAGE_CONTEXT,
      },
      result: {
        data: {
          autoApprovalRules: [],
          customApprovalRulesOrder: policyRuleOrderMock,
          customApprovalRules: policyRulesMock,
          expenseFields: expenseFieldsMock,
        },
      },
    };

    const setNewRuleOrderFailureMock = {
      request: {
        query: UPDATE_POLICY_RULE_ORDER,
        variables: {
          type: RuleType.Custom,
          ruleIDs: newRuleOrder,
        },
      },
      error: {
        message: "GraphQL returned an error",
      },
    };

    const { findAllByText, findByText, getAllByTestId } = render(
      <TestComponent
        mocks={[
          ...getRulesSuccessMock,
          ...getRulesMock,
          setNewRuleOrderFailureMock,
          refechRulesOnFailureMock,
        ]}
      />,
    );

    let rules = await findAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );

    const handles = getAllByTestId(/drag-handle-[0-2]/);

    const firstItem = handles[0];

    firstItem.focus();
    expect(firstItem).toHaveFocus();

    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);
    fireEvent.keyDown(firstItem, KEY_CODES.ARROW_DOWN);
    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);

    await findByText("Failed to update the rule order. Please try again.");

    await wait();
    rules = await findAllByText(/^When .+/);

    expect(rules[0]).toHaveTextContent(
      "When Expense Type is equal to Test Expense Type set Test Approver to be an approver.",
    );
    expect(rules[1]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set Test Approver to be an approver.",
    );
    expect(rules[2]).toHaveTextContent(
      "When User is equal to Test ApproverTwo set TEST Approver to be an approver.",
    );
  });

  it("should delete a rule", async () => {
    const targetID = policyRulesMock[0].ID;
    const deleteRuleSuccessMock = {
      request: {
        query: DELETE_POLICY_RULE,
        variables: { id: targetID },
      },
      result: {
        data: {
          deletePolicyRule: {
            ID: targetID,
            __typename: "PolicyRule",
          },
        },
      },
    };

    const { getByText, getByRole, queryByRole, findByText, queryByText } = render(
      <TestComponent mocks={[...getRulesSuccessMock, ...getRulesMock, deleteRuleSuccessMock]} />,
    );

    const modalHeading = "Delete rule?";
    const modalBody =
      "Deleting a rule may change how expenses are routed for approval. Are you sure you want to delete this rule?";
    const altTextPreamble = "Actions menu for rule";
    const targetDescription = policyRulesMock[0].description;
    const altText = `${altTextPreamble} ${targetID}`;

    const openModal = () => {
      // Find action from table
      const targetActions = getByRole("img", { name: altText });

      expect(targetActions).toBeInTheDocument();

      fireEvent.click(targetActions);

      const deleteButton = getByText("Delete");

      expect(deleteButton).toBeInTheDocument();

      // Open modal
      fireEvent.click(deleteButton);

      expect(getByText(modalHeading)).toBeInTheDocument();
      expect(getByText(modalBody)).toBeInTheDocument();
    };

    const checkClosedModal = () => {
      expect(queryByText(modalHeading)).not.toBeInTheDocument();
      expect(queryByText(modalBody)).not.toBeInTheDocument();
    };
    expect(await findByText(targetDescription)).toBeInTheDocument();

    checkClosedModal();
    openModal();

    // Cancel button
    const cancelButton = getByText("Cancel");

    fireEvent.click(cancelButton);

    checkClosedModal();
    openModal();

    // Delete button
    const deleteButton = getByText("Delete rule");

    fireEvent.click(deleteButton);

    expect(await findByText("Rule deleted")).toBeInTheDocument();
    expect(getByText("Rule was deleted successfully")).toBeInTheDocument();

    checkClosedModal();
    expect(queryByText(targetDescription)).not.toBeInTheDocument();
    expect(queryByRole("img", { name: altText })).not.toBeInTheDocument();

    // expect other items to still exist
    policyRulesMock
      .filter((rule) => rule.description !== targetDescription)
      .forEach((rule) => {
        expect(getByText(rule.description)).toBeInTheDocument();
        expect(getByRole("img", { name: `${altTextPreamble} ${rule.ID}` })).toBeInTheDocument();
      });
  });

  it("should notify the user on rule delete failure", async () => {
    const targetID = policyRulesMock[0].ID;
    const deleteRuleFailureMock = {
      request: {
        query: DELETE_POLICY_RULE,
        variables: { id: targetID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText, getByRole } = render(
      <TestComponent
        mocks={[...getRulesSuccessMock, ...getRulesMockWithoutUsers, deleteRuleFailureMock]}
      />,
    );

    await wait();

    const targetDescription = policyRulesMock[0].description;
    const modalHeading = "Delete rule?";
    const modalBody =
      "Deleting a rule may change how expenses are routed for approval. Are you sure you want to delete this rule?";
    const altTextPreamble = "Actions menu for rule";
    const altText = `${altTextPreamble} ${targetID}`;
    const openModal = () => {
      // Find action from table
      const targetActions = getByRole("img", { name: altText });

      expect(targetActions).toBeInTheDocument();

      fireEvent.click(targetActions);

      const deleteButton = getByText("Delete");

      expect(deleteButton).toBeInTheDocument();

      // Open modal
      fireEvent.click(deleteButton);

      expect(getByText(modalHeading)).toBeInTheDocument();
      expect(getByText(modalBody)).toBeInTheDocument();
    };

    openModal();

    const deleteButton = getByText("Delete rule");
    fireEvent.click(deleteButton);

    await wait();

    expect(getByText(targetDescription)).toBeInTheDocument();
    expect(getByText("Delete rule")).toBeInTheDocument();
    expect(getByText("Rule could not be deleted")).toBeInTheDocument();
  });

  it("should render auto approval rules", async () => {
    const { getByText, getAllByText } = render(
      <TestComponent mocks={[...getApprovalRulesSuccessMock, ...getRulesMock]} />,
    );
    await wait();
    expect(getByText("Auto-approvals")).toBeInTheDocument();
    expect(getByText("Custom approvals routing")).toBeInTheDocument();
    expect(getByText(autoApproveRulesMock[0].description)).toBeInTheDocument();
    expect(getAllByText("Active")[0]).toBeInTheDocument();
    expect(getByText("Sep")).toBeInTheDocument();
  });
});
