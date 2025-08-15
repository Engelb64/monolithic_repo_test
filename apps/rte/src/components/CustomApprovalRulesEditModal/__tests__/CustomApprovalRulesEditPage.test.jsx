import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { cloneDeep } from "lodash";
import moment from "moment-timezone";

import { ApprovalRuleType as RuleType } from "@core/rule-builder";
import { Notifier } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import {
  GET_CONDITION_BUILDER_CONTEXT,
  GET_POLICY_RULE,
  GET_USERS_FOR_DROPDOWN,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import CustomApprovalRulesEditPage, { GET_APPROVAL_RULE, UPDATE_POLICY_RULE } from "../index";

const mockCache = new InMemoryCache();

const testID = "test-id";

const createRuleDescription =
  "When Amount is greater than $120.00 set Pointy-Haired Boss to be an approver.";

const autoApproveDescription =
  "When Amount is greater than $120.00 will be automatically approved.";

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
    ID: "notes-field",
    property: "notes",
    name: "Notes",
    description: "Notes",
    isUserDefined: true,
    isDeleted: false,
    status: "active",
    uiType: FIELD_UI_TYPES.inputText,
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

const [amount, cc, et, user, notes, xtra, simpleList] = expenseFieldsMock;

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  fullName: "Buckaroo Banzai",
  emailAddress: "buckaroo@example.com",
  __typename: "SimpleUser",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  fullName: "Carmen Electra",
  emailAddress: "carmen@example.com",
  __typename: "SimpleUser",
};

const austin = {
  ID: "1969",
  fullName: "Austin D. Powers",
  emailAddress: "austin@example.com",
  __typename: "SimpleUser",
};

const support = {
  ID: "5ce46eed6b24680e065a0be2",
  fullName: "Center Support",
  emailAddress: "center@example.com",
  __typename: "SimpleUser",
};

const carson = {
  ID: "5d6857a9f8f41f0e059dd49d",
  fullName: "Carson Robinson",
  emailAddress: "carson@example.com",
  __typename: "SimpleUser",
};

const phb = {
  ID: "phb321",
  fullName: "Pointy-Haired Boss",
  emailAddress: "point@example.com",
  __typename: "SimpleUser",
};

const phil = {
  ID: "phil123",
  fullName: "Phil Boss",
  emailAddress: "phil@example.com",
  __typename: "SimpleUser",
};

const userItems = [buckaroo, carmen, austin, support, carson];

const approverUsers = [phb, phil, austin];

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

const effectiveDateTime = moment().startOf("day").format();

const effectiveDateMock = moment().startOf("day").format("MM/DD/YYYY");

const existingPolicyRule = {
  ID: testID,
  createdDateTime: "2020-06-19T15:57:01.888Z",
  creator: "5c79d4196309a82ea0e01adf",
  description: createRuleDescription,
  effectiveDateTime,
  endDateTime: null,
  evaluation: `{"conditions":[{"property":"amount","isExclusion":false,"value":12000,"operator":"gt"},{"property":"status","value":"approved","operator":"neq"},{"property":"status","value":"rejected","operator":"neq"},{"property":"status","value":"readyToPost","operator":"neq"}],"actions":[{"approver":{"fullName":"${phb.fullName}","ID":"${phb.ID}"},"operator":"setApproverToSpecificUser"}],"if":"all"}`,
  isDeleted: false,
  orgID: "450ff2a2-c89e-4418-ba97-744f54cb649a",
  status: "active",
  type: "expenses.approval.setApprover.custom",
  uiRepresenation: null,
  updatedDateTime: null,
  __typename: "PolicyRule",
};

const autoApprovedPolicyRule = {
  ...existingPolicyRule,
  description: autoApproveDescription,
  evaluation: `{"conditions":[{"property":"amount","isExclusion":false,"value":12000,"operator":"gt"},{"property":"status","value":"approved","operator":"neq"},{"property":"status","value":"rejected","operator":"neq"},{"property":"status","value":"readyToPost","operator":"neq"}],"actions":[{"operator":"autoApprove"}],"if":"all"}`,
  type: "expenses.approval.autoApprove",
};

const getPageContextSuccessMock = [
  {
    request: {
      query: GET_CONDITION_BUILDER_CONTEXT,
    },
    result: {
      data: {
        expenseFields: expenseFieldsMock,
        costCenters: null,
        expenseTypes: null,
      },
    },
  },
  {
    request: {
      query: GET_APPROVAL_RULE,
      variables: {
        ID: testID,
        injectusers: true,
      },
    },
    result: {
      data: {
        policyRule: existingPolicyRule,
      },
    },
  },
];

const getPolicyRule = [
  {
    request: {
      query: GET_POLICY_RULE,
      variables: {
        ID: testID,
      },
    },
    result: {
      data: {
        policyRule: existingPolicyRule,
      },
    },
  },
];

const editPolicyRule = {
  status: "active",
  effectiveDateTime,
  endDateTime: null,
  description: `When Amount is greater than $125.00 set ${phb.fullName} to be an approver.`,
  evaluation: {
    if: "all",
    actions: [
      `{"operator":"setApprover","approvers":[{"ID":"${phb.ID}","fullName":"${phb.fullName}"}]}`,
    ],
    conditions: ['{"operator":"gt","property":"amount","value":12500,"isExclusion":false}'],
  },
  type: RuleType.Custom,
};

const editPolicyRuleMultipleApprovers = {
  description: `When Amount is greater than $99.00 set ${phb.fullName} then ${austin.fullName} to be an approver.`,
  effectiveDateTime,
  endDateTime: null,
  evaluation: {
    actions: [
      {
        operator: "setApprover",
        approvers: [
          {
            ID: phb.ID,
            fullName: phb.fullName,
          },
          { ID: austin.ID, fullName: austin.fullName },
        ],
      },
    ],
    conditions: [{ operator: "gt", property: "amount", value: 9900, isExclusion: false }],
    if: "all",
  },
  status: "active",
  type: RuleType.Custom,
};

const inputMultipleApprover = {
  ...editPolicyRuleMultipleApprovers,
  // Stringified AWSJSON means evaluation array items are very particular to get it to match mock query
  evaluation: {
    if: "all",
    actions: [
      `{"operator":"setApprover","approvers":[{"ID":"${phb.ID}","fullName":"${phb.fullName}"},{"ID":"${austin.ID}","fullName":"${austin.fullName}"}]}`,
    ],
    conditions: ['{"operator":"gt","property":"amount","value":9900,"isExclusion":false}'],
  },
};

const getEditRuleSuccessMock = [
  {
    request: {
      query: UPDATE_POLICY_RULE,
      variables: {
        id: testID,
        input: editPolicyRule,
      },
    },
    result: {
      data: {
        updatePolicyRule: {
          ID: testID,
          __typename: "PolicyRuleUpdate",
        },
      },
    },
  },
];

const getEditRuleMultipleApproversSuccessMock = [
  {
    request: {
      query: UPDATE_POLICY_RULE,
      variables: {
        id: testID,
        input: inputMultipleApprover,
      },
    },
    result: {
      data: {
        updatePolicyRule: {
          ID: testID,
          __typename: "PolicyRuleUpdate",
        },
      },
    },
  },
];

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers} addTypename>
    <AuthUserContext.Provider value={authUser}>
      <CustomApprovalRulesEditPage {...rest} id={testID} />
      <Notifier />
    </AuthUserContext.Provider>
  </MockedProvider>
);

describe("CustomApprovalRulesEditModal component", () => {
  afterEach(() => {
    mockCache.reset();
  });

  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={getPageContextSuccessMock} />);
    expect(await findByText("Edit approval rule")).toBeInTheDocument();
  });

  // TODO: reenable when effective date is supported
  // eslint-disable-next-line jest/no-disabled-tests
  it.skip("should populate Date effective", async () => {
    const { findByLabelText } = render(<TestComponent mocks={getPageContextSuccessMock} />);
    const effectiveDate = await findByLabelText("Date effective");
    const dateInput = effectiveDate.querySelector("input");
    expect(dateInput.value).toBe(effectiveDateMock);
  });

  it("should populate rules", async () => {
    const { getByDisplayValue, getByText } = render(
      <TestComponent mocks={getPageContextSuccessMock} />,
    );
    await wait();
    const amountField = getByText(amount.name);
    const operator = getByText("Greater Than (>)");
    const value = getByDisplayValue("$120.00");
    expect(operator).toBeInTheDocument();
    expect(amountField).toBeInTheDocument();
    expect(value).toBeInTheDocument();
  });

  it("should populate description", async () => {
    const { findByText } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock]} />,
    );
    const description = await findByText(createRuleDescription);
    expect(description).toBeInTheDocument();
  });

  it("should populate actions", async () => {
    const { findByText } = render(
      <TestComponent mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock]} />,
    );
    const actionDD = await findByText("require approval from the following");
    expect(actionDD).toBeInTheDocument();
  });

  // TODO: add tests for valueLabel look up

  describe("editing rules", () => {
    // re-validate some of create tests
    it("should render rule builder elements", async () => {
      const { getByText, findByTestId } = render(
        <TestComponent mocks={getPageContextSuccessMock} />,
      );
      // TODO: reenable when effective date is supported
      // expect(getByText('Date effective')).toBeInTheDocument();
      const conditionHeading = await findByTestId("condition-heading");
      expect(conditionHeading).toHaveTextContent("If an expense meets");
      expect(await within(conditionHeading).findByText("all")).toBeInTheDocument();
      expect(conditionHeading).toHaveTextContent("of these conditions");
      expect(getByText("require approval from the following")).toBeInTheDocument();
      expect(getByText("Rule description")).toBeInTheDocument();
    });

    it("should add conditions", async () => {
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
      const { findByText, getByDisplayValue } = render(
        <TestComponent mocks={getPageContextSuccessMock} />,
      );
      const addConditionBtn = await findByText("Add condition");
      expect(addConditionBtn).toBeInTheDocument();
      fireEvent.click(addConditionBtn);
      const amountInput = getByDisplayValue("$120.00");
      fireEvent.change(amountInput, { target: { value: "$23.9" } });
      expect(amountInput.value).toBe("$23.9");
      fireEvent.blur(amountInput);
      expect(amountInput.value).toBe("$23.90");
      fireEvent.change(amountInput, { target: { value: "" } });
      fireEvent.blur(amountInput);
      expect(amountInput.value).toBe("$");
      expect(await findByText(`${amount.name} value is required.`)).toBeInTheDocument();
    });

    it("should change field property to user and render user list", async () => {
      const { findByText, getByText, getByTitle } = render(
        <TestComponent mocks={[...getPageContextSuccessMock, ...getUsersSuccessMock]} />,
      );
      const fieldDropdown = await findByText(amount.name);
      expect(fieldDropdown).toBeInTheDocument();
      fireEvent.click(fieldDropdown);
      const selectUserOption = getByTitle(user.name);
      fireEvent.click(selectUserOption);
      expect(getByText("is")).toBeInTheDocument();
      const usersDropdown = getByText(`${user.name} selection …`);
      fireEvent.click(usersDropdown);
      expect(await findByText(austin.fullName)).toBeInTheDocument();
      expect(getByText(carmen.fullName)).toBeInTheDocument();
      expect(getByText(buckaroo.fullName)).toBeInTheDocument();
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
      expect(getAllByRole("option")).toHaveLength(6);
      expect(getByTitle(et.name)).toBeInTheDocument();
      expect(getByTitle(user.name)).toBeInTheDocument();
      expect(getByTitle(cc.name)).toBeInTheDocument();
      expect(getByTitle(notes.name)).toBeInTheDocument();
      expect(queryByText(xtra.name)).not.toBeInTheDocument();
      expect(getByTitle(simpleList.name)).toBeInTheDocument();
    });

    it("should render values when custom field is selected", async () => {
      const { findByText, getByTitle } = render(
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
      fireEvent.click(getByTitle(simpleList.name));
      const customFieldDropdown = await findByText(`${simpleList.name} selection …`);
      fireEvent.click(customFieldDropdown);
      expect(await findByText(simpleList.values[0].name)).toBeInTheDocument();
      expect(await findByText(simpleList.values[1].name)).toBeInTheDocument();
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
      removeItemBtns = queryAllByTestId("remove-condition-btn");
      expect(removeItemBtns.length).toBe(0);
      const fieldDropdown = await findByText(et.name);
      expect(fieldDropdown).toBeInTheDocument();
    });

    it("should render approver list in actions", async () => {
      const { findByText } = render(
        <TestComponent mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock]} />,
      );
      const approversDropdown = await findByText("Approver selection …");
      fireEvent.click(approversDropdown);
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

    it("should add approvers", async () => {
      const {
        findByText,
        findByDisplayValue,
        findByTestId,
        queryAllByText,
        findByRole,
        findAllByRole,
      } = render(
        <TestComponent
          mocks={[
            ...getPageContextSuccessMock,
            ...getApproversSuccessMock,
            ...getEditRuleMultipleApproversSuccessMock,
            ...getPolicyRule,
          ]}
        />,
      );
      // Set condition
      const amountValue = await findByDisplayValue("$120.00");
      fireEvent.change(amountValue, { target: { value: "99" } });
      // Set approver
      const approversDropdown = await findByText("Approver selection …");
      fireEvent.click(approversDropdown);
      const approverList = await findByRole("listbox");
      const selectApprover = await within(approverList).findByText(phb.fullName);
      fireEvent.click(selectApprover);
      expect(
        await findByText(
          `When Amount is greater than $99.00 set ${phb.fullName} to be an approver.`,
        ),
      ).toBeInTheDocument();
      // Approver button is enabled — add one approver
      const addApproverBtn = await findByText("Add approver");
      fireEvent.click(addApproverBtn);
      expect(
        await findByText(
          `When Amount is greater than $99.00 set ${phb.fullName} then … to be an approver.`,
        ),
      ).toBeInTheDocument();
      // Add second approver
      const [, secondApproversDropdown] = queryAllByText("Approver selection …");
      fireEvent.click(secondApproversDropdown);
      const [, secondApproverList] = await findAllByRole("listbox");
      let selectSecondApprover = await within(secondApproverList).findByText(phil.fullName);
      fireEvent.click(selectSecondApprover);

      expect(
        await findByText(
          `When Amount is greater than $99.00 set ${phb.fullName} then ${phil.fullName} to be an approver.`,
        ),
      ).toBeInTheDocument();

      selectSecondApprover = await within(secondApproverList).findByText(austin.fullName);
      fireEvent.click(selectSecondApprover);

      // Save
      const saveBtn = await findByTestId("save-custom-approval-rule-btn");
      fireEvent.submit(saveBtn);
      expect(await findByText(`Approval rule edited successfully.`)).toBeInTheDocument();
    });

    it("should allow saving of rules", async () => {
      const handleSave = jest.fn();
      const { findByText, findByDisplayValue, findByTestId } = render(
        <TestComponent
          mocks={[
            ...getPageContextSuccessMock,
            ...getApproversSuccessMock,
            ...getEditRuleSuccessMock,
            ...getPolicyRule,
          ]}
          onSaveComplete={handleSave}
        />,
      );
      const amountValue = await findByDisplayValue("$120.00");
      fireEvent.change(amountValue, { target: { value: "125" } });
      expect(await findByText(editPolicyRule.description)).toBeInTheDocument();
      const saveBtn = await findByTestId("save-custom-approval-rule-btn");
      fireEvent.submit(saveBtn);
      const notifier = await findByText("Approval rule edited successfully.");
      expect(notifier).toBeInTheDocument();
      expect(handleSave).toHaveBeenCalled();
    });

    it("should not allow change action if auto approve has been already saved", async () => {
      const pageContext = cloneDeep(getPageContextSuccessMock);
      pageContext[1].result.data.policyRule = autoApprovedPolicyRule;
      const { findByText, getByTestId } = render(<TestComponent mocks={pageContext} />);
      const description = await findByText(autoApproveDescription);
      expect(description).toBeInTheDocument();
      const actionListDropdown = getByTestId("rule-action-dropdown");
      expect(actionListDropdown.querySelector("input")).toBeDisabled();
    });
  });

  describe("deleting rule", () => {
    it("should call onRemoveRule method", async () => {
      const handleDelete = jest.fn();
      const { findByText } = render(
        <TestComponent
          mocks={[...getPageContextSuccessMock, ...getApproversSuccessMock, ...getPolicyRule]}
          onRemoveRule={handleDelete}
        />,
      );
      const deleteBtn = await findByText("Delete rule");
      fireEvent.click(deleteBtn);
      await waitFor(() => {
        expect(handleDelete).toHaveBeenCalled();
        expect(handleDelete.mock.calls[0][0]).toBe(testID);
      });
    });
  });
});
