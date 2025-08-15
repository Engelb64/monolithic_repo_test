import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExpenseFormEditPage, {
  ADD_FIELD_TO_FORM,
  DELETE_DRAFT_VERSION,
  GET_PAGE_CONTEXT,
  REMOVE_FIELD_FROM_FORM,
  SAVE_EXPENSE_FORM,
  UPDATE_FORM_FIELD_ORDER,
} from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import { UPDATE_DEFAULT_STATE } from "../../../components/EditDefaultFieldRuleModal";
import { EXPENSE_FIELD_FRAGMENT } from "../../../services/graphql/fragments";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";
import { EXPENSE_FORMS } from "../../../utils/routes";

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  firstName: "Buckaroo",
  lastName: "Banzai",
  fullName: "Buckaroo Banzai",
  __typename: "User",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  firstName: "Carmen",
  lastName: "Electra",
  fullName: "Carmen Electra",
  __typename: "User",
};

const userItems = [buckaroo, carmen];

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

const expenseTypesMock = [
  {
    ID: "cc738657-bdb7-4d5f-9e22-45c8a1bbd779",
    externalID: null,
    name: "Advertising Services",
    isDeleted: false,
    glCode: null,
    __typename: "ExpenseType",
  },
  {
    ID: "dc738657-bdb7-4d5f-9e22-45c8a1bbd779",
    externalID: "4",
    name: "Hardware",
    isDeleted: false,
    glCode: {
      ID: "123415",
      externalID: "4",
      code: "0",
      name: "Hardware",
      isDeleted: false,
      __typename: "GeneralLedgerAccount",
    },
    __typename: "ExpenseType",
  },
];

const KEY_CODES = {
  SPACEBAR: { keyCode: 32, code: "Space", key: " " },
  ARROW_DOWN: { keyCode: 40, code: "ArrowDown", key: "ArrowDown" },
  ARROW_UP: { keyCode: 38, code: "ArrowUp", key: "ArrowUp" },
};

const AMOUNT_FIELD = {
  ID: "3a0673e1-3039-471c-91c3-07a246065300",
  name: "Amount",
  description: null,
  property: "amount",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["expenseDetails"],
  defaultValue: null,
  values: null,
  uiType: FIELD_UI_TYPES.inputCurrency,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const COST_CENTER_FIELD = {
  ID: "3a0673e1-3039-471c-91c3-07a246065302",
  name: "Cost Center",
  description: null,
  property: "costCenterID",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["expenseDetails", "exportForm"],
  defaultValue: null,
  values: null,
  uiType: FIELD_UI_TYPES.dropdown,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const DISTANCE_UNIT_FIELD = {
  ID: "3a0673e1-3039-471c-91c3-07a24606530f",
  name: "Distance Unit",
  description: null,
  property: "customFields.distanceUnits",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["expenseDetails"],
  defaultValue: "mi",
  values: [
    {
      ID: "value_1",
      name: "mi",
      __typename: "ExpenseFieldValue",
    },
  ],
  uiType: FIELD_UI_TYPES.dropdown,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const REIMBURSEMENT_RATE_FIELD = {
  ID: "3a0673e1-3039-471c-91c3-07a24606530d",
  name: "Reimbursement Rate",
  description: null,
  property: "reimbursementRate",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["expenseDetails"],
  defaultValue: 57.5,
  values: null,
  uiType: FIELD_UI_TYPES.inputText,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const fieldsMock = [
  {
    ID: "3a0673e1-3039-471c-91c3-07a246065305",
    name: "Merchant",
    description: null,
    property: "merchant",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.inputText,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "3a0673e1-3039-471c-91c3-07a246065306",
    name: "Personal",
    description: null,
    property: "isPersonal",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.inputText,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  AMOUNT_FIELD,
  COST_CENTER_FIELD,
  REIMBURSEMENT_RATE_FIELD,
  DISTANCE_UNIT_FIELD,
  {
    ID: "4a0673e1-3039-471c-91c3-07a246065302",
    name: "Cost Center",
    description: null,
    property: "costCenterName",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["exportForm"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.inputText,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "32143e1-3039-471c-91c3-07a246065302",
    name: "Payment type",
    description: null,
    property: "paymentType",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["approvalRule", "visibilityRule"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdownSearch,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "3a0673e1-3039-471c-91c3-07a246065303",
    name: "Distance",
    description: null,
    property: "customFields.distance",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["expenseDetails"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.inputText,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
  {
    ID: "3a0673e1-3039-471c-91c3-07a246065301",
    name: "Expense Type",
    description: null,
    property: "expenseTypeID",
    isUserDefined: false,
    isDeleted: false,
    canBeUsedOn: ["expenseDetails", "exportForm"],
    defaultValue: null,
    values: null,
    uiType: FIELD_UI_TYPES.dropdown,
    useMultiSetMap: false,
    connectorID: null,
    connectorTypeCode: null,
    __typename: "ExpenseField",
  },
];

const generalExpenseFormMock = {
  ID: "3a0673e1-3039-471c-91c3-07a24606530e",
  name: "General expense form",
  description: "",
  lockedFields: ["3a0673e1-3039-471c-91c3-07a246065301", "3a0673e1-3039-471c-91c3-07a246065306"],
  formSelectionConditions: null,
  fields: [
    {
      ID: "3a0673e1-3039-471c-91c3-07a246065305",
      referenceID: null,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [],
      decorations: null,
      __typename: "ExpenseFormField",
    },
    {
      ID: "3a0673e1-3039-471c-91c3-07a246065301",
      referenceID: null,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [],
      decorations: null,
      __typename: "ExpenseFormField",
    },
    {
      ID: COST_CENTER_FIELD.ID,
      referenceID: null,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [],
      decorations: null,
      __typename: "ExpenseFormField",
    },
    {
      ID: "3a0673e1-3039-471c-91c3-07a246065303",
      referenceID: null,
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [
        JSON.stringify({
          ID: "1",
          conditions: [
            {
              property: "isMileage",
              value: true,
              operator: "eq",
            },
          ],
          if: "all",
          actions: [
            {
              property: "isRequired",
              value: true,
              operator: "set",
            },
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
          ],
        }),
      ],
      decorations: null,
      connectorID: null,
      connectorTypeCode: null,
      __typename: "ExpenseFormField",
    },
  ],
  createdDateTime: new Date().toISOString(),
  __typename: "ExpenseForm",
};

const mileageExpenseFormMock = {
  ...generalExpenseFormMock,
  formSelectionConditions: [
    JSON.stringify({
      conditions: [{ property: "paymentType", value: "Mileage", operator: "eq" }],
      if: "all",
    }),
  ],
  fields: [
    ...generalExpenseFormMock.fields,
    {
      ID: "3a0673e1-3039-471c-91c3-07a24606530d",
      referenceID: null,
      isRequired: true,
      isVisible: false,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [],
      decorations: JSON.stringify({
        defaultValue: 57.5,
      }),
      connectorID: null,
      connectorTypeCode: null,
      __typename: "ExpenseFormField",
    },
    {
      ID: "3a0673e1-3039-471c-91c3-07a24606530f",
      referenceID: null,
      isRequired: true,
      isVisible: false,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: false,
      rules: [],
      decorations: null,
      connectorID: null,
      connectorTypeCode: null,
      __typename: "ExpenseFormField",
    },
  ],
};

const costCentersMock = [
  {
    ID: "0361d09b-87eb-42c2-87ca-5bbad74881e3",
    name: "Carets",
    externalID: null,
    parentID: null,
    spenders: [],
    __typename: "CostCenter",
  },
  {
    ID: "0289c6aa-0d66-4bdf-97f7-ed75d81dba1b",
    name: "The Even More Best Child",
    externalID: null,
    parentID: "0361d09b-87eb-42c2-87ca-5bbad74881e3",
    spenders: ["5d6857a9f8f41f0e059dd49d"],
    __typename: "CostCenter",
  },
];

const sectionsMock = [
  {
    ID: "3a0673e1-3039-471c-91c3-07a246065434",
    name: "Mileage Details",
    fields: [
      {
        ID: "3a0673e1-3039-471c-91c3-07a246065303",
        decorations: null,
        isEnabled: true,
        isRequired: false,
        isVisible: false,
        isRuleManagementAllowedWhenLocked: false,
        name: "Distance",
        referenceID: null,
        property: "fields.mileage.distance",
        __typename: "SectionField",
      },
      {
        ID: "3a0673e1-3039-471c-91c3-07a24606530f",
        decorations: null,
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        isRuleManagementAllowedWhenLocked: false,
        name: "Distance units",
        referenceID: null,
        property: "fields.mileage.distanceUnits",
        __typename: "SectionField",
      },
      {
        ID: "3a0673e1-3039-471c-91c3-07a24606530d",
        decorations: null,
        isEnabled: false,
        isRequired: true,
        isVisible: false,
        isRuleManagementAllowedWhenLocked: false,
        name: "Reimbursement Rate",
        property: "fields.mileage.reimbursementRate",
        referenceID: null,
        __typename: "SectionField",
      },
    ],
    createdDateTime: new Date().toISOString(),
    __typename: "Section",
  },
];

const getPageCtxSuccessMock = (form = generalExpenseFormMock) => [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: {
        formId: "3a0673e1-3039-471c-91c3-07a24606530e",
        injectusers: true,
      },
    },
    result: {
      data: {
        expenseFields: fieldsMock,
        expenseForm: form,
        costCenters: costCentersMock,
        expenseTypes: expenseTypesMock,
        sections: sectionsMock,
      },
    },
  },
];

const getPageCtxErrorMock = [
  {
    request: {
      query: GET_PAGE_CONTEXT,
      variables: {
        formId: "3a0673e1-3039-471c-91c3-07a24606530e",
        injectusers: true,
      },
    },
    error: new Error("aw shucks"),
  },
];

const ADD_AMOUNT_FIELD_MOCK = {
  request: {
    query: ADD_FIELD_TO_FORM,
    variables: {
      id: generalExpenseFormMock.ID,
      referenceID: AMOUNT_FIELD.ID,
      createdDateTime: generalExpenseFormMock.createdDateTime,
    },
  },
  result: {
    data: {
      addFieldToForm: {
        ID: generalExpenseFormMock.ID,
        createdDateTime: generalExpenseFormMock.createdDateTime,
        fields: [
          ...generalExpenseFormMock.fields,
          {
            ID: AMOUNT_FIELD.ID,
            referenceID: AMOUNT_FIELD.ID,
            isRequired: false,
            isVisible: true,
            isEnabled: true,
            isRuleManagementAllowedWhenLocked: false,
            rules: [],
            decorations: null,
            __typename: "ExpenseFormField",
          },
        ],
        __typename: "ExpenseForm",
      },
    },
  },
};

const REMOVE_AMOUNT_FIELD_MOCK = {
  request: {
    query: REMOVE_FIELD_FROM_FORM,
    variables: {
      id: generalExpenseFormMock.ID,
      fieldID: AMOUNT_FIELD.ID,
      createdDateTime: generalExpenseFormMock.createdDateTime,
    },
  },
  result: {
    data: {
      deleteFieldFromForm: {
        ID: generalExpenseFormMock.ID,
        createdDateTime: generalExpenseFormMock.createdDateTime,
        fields: [...generalExpenseFormMock.fields],
        __typename: "ExpenseForm",
      },
    },
  },
};

const REMOVE_COST_CENTER_FIELD_MOCK = {
  request: {
    query: REMOVE_FIELD_FROM_FORM,
    variables: {
      id: generalExpenseFormMock.ID,
      fieldID: COST_CENTER_FIELD.ID,
      createdDateTime: generalExpenseFormMock.createdDateTime,
    },
  },
  result: {
    data: {
      deleteFieldFromForm: {
        ID: generalExpenseFormMock.ID,
        createdDateTime: generalExpenseFormMock.createdDateTime,
        fields: [
          ...generalExpenseFormMock.fields.filter((item) => item.ID !== COST_CENTER_FIELD.ID),
        ],
        __typename: "ExpenseForm",
      },
    },
  },
};

const UPDATE_DEFAULT_FIELD_STATE = {
  request: {
    query: UPDATE_DEFAULT_STATE,
    variables: {
      id: generalExpenseFormMock.ID,
      createdDateTime: generalExpenseFormMock.createdDateTime,
      input: {
        ID: AMOUNT_FIELD.ID,
        isRequired: false,
        isVisible: false,
      },
    },
  },
  result: {
    data: {
      updateFormFieldState: {
        ID: generalExpenseFormMock.ID,
        createdDateTime: generalExpenseFormMock.createdDateTime,
        fields: [
          ...generalExpenseFormMock.fields,
          {
            ID: AMOUNT_FIELD.ID,
            isRequired: false,
            isVisible: false,
            isEnabled: true,
            isRuleManagementAllowedWhenLocked: false,
            rules: [],
            __typename: "ExpenseFormField",
          },
        ],
        __typename: "ExpenseForm",
      },
    },
  },
};

const match = {
  params: { id: generalExpenseFormMock.ID },
};

const authUserMock = { roles: [RoleCode.FM], toggles: [] };
const erpMock = {};

const TestComponent = ({ erpContext = erpMock, authUser = authUserMock, mocks, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
      cache={mockCache}
    >
      <AuthUserContext.Provider value={authUser}>
        <ERPConnectorsContext.Provider value={erpContext}>
          <ExpenseFormEditPage match={match} {...rest} />
        </ERPConnectorsContext.Provider>
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("ExpenseFormEditPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();

    mockCache.writeData({ data: localResolvers.data });

    const fragment = EXPENSE_FIELD_FRAGMENT;
    fieldsMock.forEach((fieldMock) =>
      mockCache.writeFragment({
        id: `ExpenseField:${fieldMock.ID}`,
        fragment,
        data: {
          ...fieldMock,
          status: "active",
        },
      }),
    );
  });

  it("should render without crashing", async () => {
    const { getByText } = render(<TestComponent mocks={getPageCtxSuccessMock()} />);
    await waitFor(() => {
      expect(getByText(/Expense forms/)).toBeInTheDocument();
    });
  });

  it("should render error", async () => {
    const { getByAltText } = render(<TestComponent mocks={getPageCtxErrorMock} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should navigate back", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { findAllByRole } = render(
      <TestComponent mocks={getPageCtxSuccessMock()} history={history} />,
    );
    const buttons = await findAllByRole("button", { name: /Expense forms/ });
    fireEvent.click(buttons[0]);

    await wait();
    expect(history.push).toHaveBeenCalledWith(EXPENSE_FORMS);
  });

  it("should render editable fields for Mileage form fields changing", async () => {
    const { getByLabelText, getAllByLabelText } = render(
      <TestComponent mocks={getPageCtxSuccessMock(mileageExpenseFormMock)} />,
    );
    await wait();
    const distanceUnitsDropdown = getByLabelText("Distance measured in");
    expect(distanceUnitsDropdown).toBeInTheDocument();

    const reimbursableRateTextfield = getAllByLabelText("Reimbursement Rate")[0];
    expect(reimbursableRateTextfield).toBeInTheDocument();
  });

  it("should pre-populate Mileage form fields", async () => {
    const { getByLabelText, getAllByLabelText } = render(
      <TestComponent mocks={getPageCtxSuccessMock(mileageExpenseFormMock)} />,
    );
    await wait();

    const distanceUnitsValue = DISTANCE_UNIT_FIELD.defaultValue;
    const distanceUnitsDropdown = getByLabelText("Distance measured in");
    expect(distanceUnitsDropdown).toHaveTextContent(distanceUnitsValue);

    const reimbursableRateTextfield = getAllByLabelText("Reimbursement Rate")[0];
    expect(reimbursableRateTextfield.value).toBe("$0.575");
  });

  it("should validate Mileage form fields", async () => {
    const { getAllByLabelText, getByText } = render(
      <TestComponent mocks={getPageCtxSuccessMock(mileageExpenseFormMock)} />,
    );
    await wait();
    const reimbursableRateTextfield = getAllByLabelText("Reimbursement Rate")[0];

    fireEvent.change(reimbursableRateTextfield, { target: { value: "" } });
    await wait();
    expect(getByText(/Please input Reimbursement Rate/)).toBeInTheDocument();

    fireEvent.change(reimbursableRateTextfield, { target: { value: "-12" } });
    await wait();
    expect(getByText(/Should be a positive number/)).toBeInTheDocument();

    fireEvent.change(reimbursableRateTextfield, {
      target: { value: "not a number text" },
    });
    await wait();
    expect(getByText(/Should be a positive number/)).toBeInTheDocument();
  });

  it("should render field list successfully", async () => {
    const { getAllByTestId, getByLabelText } = render(
      <TestComponent mocks={getPageCtxSuccessMock()} />,
    );
    await wait();
    const draggableItems = getAllByTestId("draggable-item");
    expect(getAllByTestId("toggle-showing-field").length).toBe(8);
    expect(getByLabelText("Merchant")).toBeChecked();
    expect(getByLabelText("Personal")).not.toBeChecked();
    expect(getByLabelText("Amount")).not.toBeChecked();
    expect(getByLabelText("Cost Center")).toBeChecked();
    expect(getByLabelText("Expense Type")).toBeChecked();
    expect(getByLabelText("Distance")).toBeChecked();

    expect(draggableItems.length).toBe(4);

    expect(within(draggableItems[0]).getByText("Merchant")).toBeInTheDocument();
    expect(within(draggableItems[1]).getByText("Expense Type")).toBeInTheDocument();
    expect(within(draggableItems[2]).getByText("Cost Center")).toBeInTheDocument();
    expect(within(draggableItems[3]).getByText("Distance")).toBeInTheDocument();
  });

  it("should disable locked field in toolbox", async () => {
    const { getByLabelText } = render(<TestComponent mocks={getPageCtxSuccessMock()} />);
    await wait();
    expect(getByLabelText("Expense Type")).toBeDisabled();
    expect(getByLabelText("Personal")).toBeDisabled();
  });

  it("should allow to select/deselect fields", async () => {
    const { getByLabelText, queryAllByTestId } = render(
      <TestComponent
        mocks={[
          ...getPageCtxSuccessMock(),
          ADD_AMOUNT_FIELD_MOCK,
          REMOVE_AMOUNT_FIELD_MOCK,
          REMOVE_COST_CENTER_FIELD_MOCK,
        ]}
      />,
    );

    await wait();
    const amountCheckbox = getByLabelText("Amount");
    const costCenterCheckbox = getByLabelText("Cost Center");

    // Select
    fireEvent.click(amountCheckbox);
    await wait();
    expect(amountCheckbox).toBeChecked();

    let draggableItems = queryAllByTestId("draggable-item");
    let nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(1);
    expect(within(draggableItems[1]).getByText("Expense Type")).toBeInTheDocument();
    expect(within(draggableItems[2]).getByText("Cost Center")).toBeInTheDocument();
    expect(within(draggableItems[3]).getByText("Distance")).toBeInTheDocument();
    expect(within(nonDraggableItems[0]).getByText("Amount")).toBeInTheDocument();

    // Deselect
    fireEvent.click(amountCheckbox);
    await wait();
    fireEvent.click(costCenterCheckbox);
    await wait();
    draggableItems = queryAllByTestId("draggable-item");
    nonDraggableItems = queryAllByTestId("non-draggable-item");

    expect(draggableItems.length).toBe(3);
    expect(nonDraggableItems.length).toBe(0);
    expect(within(draggableItems[1]).getByText("Expense Type")).toBeInTheDocument();
    expect(within(draggableItems[2]).getByText("Distance")).toBeInTheDocument();
  });

  it("should allow to change order of fields", async () => {
    const mockReorderResponse = {
      request: {
        query: UPDATE_FORM_FIELD_ORDER,
        variables: {
          id: "3a0673e1-3039-471c-91c3-07a24606530e",
          fieldIDs: [
            generalExpenseFormMock.fields[1].ID,
            generalExpenseFormMock.fields[0].ID,
            generalExpenseFormMock.fields[2].ID,
            generalExpenseFormMock.fields[3].ID,
          ],
          createdDateTime: generalExpenseFormMock.createdDateTime,
        },
      },
      result: {
        data: {
          updateFormFieldOrder: {
            ...generalExpenseFormMock,
            fields: [
              generalExpenseFormMock.fields[1],
              generalExpenseFormMock.fields[0],
              generalExpenseFormMock.fields[2],
              generalExpenseFormMock.fields[3],
            ],
          },
        },
      },
    };
    const { getAllByTestId } = render(
      <TestComponent mocks={[...getPageCtxSuccessMock(), mockReorderResponse]} />,
    );

    await wait();
    let draggableItems = getAllByTestId("draggable-item");

    const firstItem = within(draggableItems[0]).getAllByRole("button")[0];

    firstItem.focus();
    expect(firstItem).toHaveFocus();

    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);
    fireEvent.keyDown(firstItem, KEY_CODES.ARROW_DOWN);
    fireEvent.keyDown(firstItem, KEY_CODES.SPACEBAR);

    draggableItems = getAllByTestId("draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(within(draggableItems[2]).getByText("Cost Center")).toBeInTheDocument();
    expect(within(draggableItems[0]).getByText("Expense Type")).toBeInTheDocument();
    expect(within(draggableItems[3]).getByText("Distance")).toBeInTheDocument();
  });

  it("should allow to open modal with help information", async () => {
    const { getByText, getByTestId, queryByText } = render(
      <TestComponent mocks={getPageCtxSuccessMock()} />,
    );

    await wait();

    expect(getByText("How do reimbursable expenses work?")).toBeInTheDocument();
    expect(getByText("How do field rules work?")).toBeInTheDocument();
    const aboutReimbursableLink = getByTestId("open-modal-about-reimbursable-btn");
    const aboutRulesLink = getByTestId("open-modal-about-rules-btn");

    fireEvent.click(aboutReimbursableLink);
    await wait();
    expect(getByText(/How reimbursable expenses work/)).toBeInTheDocument();
    fireEvent.click(getByTestId("close-about-reimbursable-btn"));
    expect(queryByText(/How reimbursable expenses work/)).not.toBeInTheDocument();

    fireEvent.click(aboutRulesLink);
    await wait();
    expect(getByText(/How to set and use field rules/)).toBeInTheDocument();
    fireEvent.click(getByTestId("close-about-rule-btn"));
    expect(queryByText(/How to set and use field rules/)).not.toBeInTheDocument();
  });

  it("should save expense form successfully", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const SAVE_EXPENSE_FORM_MOCK = {
      request: {
        query: SAVE_EXPENSE_FORM,
        variables: {
          id: generalExpenseFormMock.ID,
          createdDateTime: generalExpenseFormMock.createdDateTime,
        },
      },
      result: {
        data: {
          publishDraftForm: generalExpenseFormMock,
        },
      },
    };
    const { getByTestId, getByText } = render(
      <TestComponent
        mocks={[...getPageCtxSuccessMock(), SAVE_EXPENSE_FORM_MOCK]}
        history={history}
      />,
    );
    await wait();
    const saveBtn = getByTestId("save-expense-form");
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(getByText(/Expense form updated successfully/)).toBeInTheDocument();
      expect(history.push).toHaveBeenCalledWith(EXPENSE_FORMS);
    });
  });

  it("should notify the user on expense form save failure", async () => {
    const SAVE_EXPENSE_FORM_MOCK = {
      request: {
        query: SAVE_EXPENSE_FORM,
        variables: {
          id: generalExpenseFormMock.ID,
          createdDateTime: generalExpenseFormMock.createdDateTime,
        },
      },
      error: {
        message: "GraphQL Error.",
      },
    };
    const { getByTestId, getByText } = render(
      <TestComponent mocks={[...getPageCtxSuccessMock(), SAVE_EXPENSE_FORM_MOCK]} />,
    );
    await wait();
    const saveBtn = getByTestId("save-expense-form");
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(getByText(/Failed to save expense form. Please try again/)).toBeInTheDocument();
    });
  });

  it("should allow to discard changes", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const DELETE_DRAFT_FORM_MOCK = {
      request: {
        query: DELETE_DRAFT_VERSION,
        variables: {
          id: generalExpenseFormMock.ID,
          createdDateTime: generalExpenseFormMock.createdDateTime,
        },
      },
      result: {
        data: {
          deleteDraftForm: {
            ID: generalExpenseFormMock.ID,
            __typename: "ExpenseForm",
          },
        },
      },
    };
    const { getByText, getByTestId, getByLabelText, queryAllByTestId } = render(
      <TestComponent
        mocks={[...getPageCtxSuccessMock(), DELETE_DRAFT_FORM_MOCK, ADD_AMOUNT_FIELD_MOCK]}
        history={history}
      />,
    );
    await wait();
    const discardChangesBtn = getByTestId("discard-changes");
    const amountCheckbox = getByLabelText("Amount");
    let draggableItems = queryAllByTestId("draggable-item");
    let nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(0);

    // Select
    fireEvent.click(amountCheckbox);
    await wait();
    expect(amountCheckbox).toBeChecked();

    draggableItems = queryAllByTestId("draggable-item");
    nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(1);
    fireEvent.click(discardChangesBtn);

    await wait();

    expect(getByText("Unsaved changes")).toBeInTheDocument();
    const confirmDiscardChangesBtn = getByTestId("confirm-discard-changes-btn");
    fireEvent.click(confirmDiscardChangesBtn);
    await wait();

    expect(history.push).toHaveBeenCalledWith(EXPENSE_FORMS);
  });

  it("should allow to continue editing after click on cancel button", async () => {
    const { getByText, getByTestId, getByLabelText, queryAllByTestId } = render(
      <TestComponent mocks={[...getPageCtxSuccessMock(), ADD_AMOUNT_FIELD_MOCK]} />,
    );
    await wait();
    const discardChangesBtn = getByTestId("discard-changes");
    const amountCheckbox = getByLabelText("Amount");
    let draggableItems = queryAllByTestId("draggable-item");
    let nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(0);

    // Select
    fireEvent.click(amountCheckbox);
    await wait();
    expect(amountCheckbox).toBeChecked();

    draggableItems = queryAllByTestId("draggable-item");
    nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(1);
    fireEvent.click(discardChangesBtn);

    await wait();

    expect(getByText("Unsaved changes")).toBeInTheDocument();
    const continueEditingFormBtn = getByTestId("continue-editing-form");
    fireEvent.click(continueEditingFormBtn);
    await wait();

    draggableItems = queryAllByTestId("draggable-item");
    nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(1);
  });

  it("should allow to set default state for field", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { getByText, getByLabelText, queryAllByTestId, getByTestId, findByRole } = render(
      <TestComponent
        mocks={[...getPageCtxSuccessMock(), ADD_AMOUNT_FIELD_MOCK, UPDATE_DEFAULT_FIELD_STATE]}
        history={history}
      />,
    );
    await wait();
    const amountCheckbox = getByLabelText("Amount");
    let draggableItems = queryAllByTestId("draggable-item");
    let nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(0);

    // Select
    fireEvent.click(amountCheckbox);
    await wait();
    expect(amountCheckbox).toBeChecked();

    draggableItems = queryAllByTestId("draggable-item");
    nonDraggableItems = queryAllByTestId("non-draggable-item");
    expect(draggableItems.length).toBe(4);
    expect(nonDraggableItems.length).toBe(1);

    fireEvent.click(getByText("By default Amount is visible and optional."));

    await wait();

    expect(getByText(/Edit default Amount field rule/)).toBeInTheDocument();

    const amountFieldLabel = getByTestId("state-values");
    fireEvent.click(amountFieldLabel);
    const listValues = await findByRole("listbox");
    const selectValue = listValues.querySelector(`[title="hidden"]`);
    fireEvent.click(selectValue);

    fireEvent.click(getByTestId("update-default-state-button"));

    await wait();

    expect(getByText("By default Amount is hidden.")).toBeInTheDocument();
  });
});
