import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExportConfigurationPage, {
  ADD_FIELD_TO_FORM,
  GET_EXPENSE_FIELDS,
  GET_EXPORT_FORMS,
} from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import localResolvers from "../../../services/graphql/resolvers";
import { EXPORT_FIELD_UI_TYPES, FIELD_UI_TYPES } from "../../../utils/constants";
import { SAVE_EXPENSE_FORM, UPDATE_FORM_FIELD_ORDER } from "../../ExpenseFormEditPage";

const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  roles: [RoleCode.FM],
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  toggles: [],
};

const KEY_CODES = {
  SPACEBAR: { keyCode: 32, code: "Space", key: " " },
  ARROW_DOWN: { keyCode: 40, code: "ArrowDown", key: "ArrowDown" },
  ARROW_UP: { keyCode: 38, code: "ArrowUp", key: "ArrowUp" },
};

const COST_CENTER_FIELD = {
  ID: "3a0673e1-3039-471c-91c3-07a246065302",
  name: "Cost Center",
  description: null,
  property: "costCenterID",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["expenseDetails", "export"],
  defaultValue: null,
  values: null,
  uiType: FIELD_UI_TYPES.dropdown,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const APPROVERS_FIELD = {
  ID: "approversID",
  name: "Approvers",
  description: null,
  property: "approvers",
  isUserDefined: false,
  isDeleted: false,
  canBeUsedOn: ["export"],
  defaultValue: null,
  values: null,
  uiType: FIELD_UI_TYPES.dropdown,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "ExpenseField",
};

const exportFormMock = {
  ID: "1582c2a2-9552-4530-b6e5-30f7c1fae6323",
  name: "Export Form",
  description: null,
  isDeleted: false,
  isUserDefined: false,
  createdDateTime: "2020-05-06T14:52:00.000Z",
  fields: [
    {
      isEnabled: true,
      referenceID: null,
      decorations: null,
      ID: COST_CENTER_FIELD.ID,
      __typename: "ExpenseFormField",
    },
    {
      isEnabled: true,
      decorations: null,
      referenceID: null,
      ID: "1582c2a2-9552-4530-b6e5-30f7c1fae68b2",
      __typename: "ExpenseFormField",
    },
    {
      isEnabled: true,
      decorations: null,
      referenceID: null,
      ID: "1582c2a2-9552-4530-b6e5-30f7c1fae68b3",
      __typename: "ExpenseFormField",
    },
    {
      isEnabled: true,
      decorations: null,
      referenceID: null,
      ID: "1582c2a2-9552-4530-b6e5-30f7c1fae68b4",
      __typename: "ExpenseFormField",
    },
  ],
  __typename: "ExportForm",
};

const getExpenseFieldsSuccessMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  result: {
    data: {
      expenseFields: [COST_CENTER_FIELD, APPROVERS_FIELD],
    },
  },
};

const mockReorderResponse = {
  request: {
    query: UPDATE_FORM_FIELD_ORDER,
    variables: {
      id: "3a0673e1-3039-471c-91c3-07a24606530e",
      fieldIDs: [
        exportFormMock.fields[1].ID,
        exportFormMock.fields[0].ID,
        exportFormMock.fields[2].ID,
        exportFormMock.fields[3].ID,
      ],
      createdDateTime: exportFormMock.createdDateTime,
    },
  },
  result: {
    data: {
      updateFormFieldOrder: {
        ...exportFormMock,
        fields: [
          exportFormMock.fields[1],
          exportFormMock.fields[0],
          exportFormMock.fields[2],
          exportFormMock.fields[3],
        ],
      },
    },
  },
};

const getExportFormsSuccessMock = {
  request: {
    query: GET_EXPORT_FORMS,
  },
  result: {
    data: {
      exportForms: [exportFormMock],
    },
  },
};

const getExpenseFieldsErrorMock = {
  request: {
    query: GET_EXPENSE_FIELDS,
  },
  error: new Error("Error"),
};

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
      cache={mockCache}
    >
      <AuthUserContext.Provider value={authUser}>
        <ExportConfigurationPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("ExportConfigurationPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
  });

  it("should render without crashing", async () => {
    const { getByText } = render(
      <TestComponent mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMock]} />,
    );
    await waitFor(() => {
      expect(getByText(/Export Configuration/)).toBeInTheDocument();
    });
  });

  it("should render error", async () => {
    const { getByAltText } = render(<TestComponent mocks={[getExpenseFieldsErrorMock]} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should render form fields", async () => {
    const { getByText } = render(
      <TestComponent mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMock]} />,
    );
    await wait();
    const expenseField = getByText(COST_CENTER_FIELD.name);
    expect(expenseField).toBeInTheDocument();
  });

  it("should save expense form successfully", async () => {
    const SAVE_EXPENSE_FORM_MOCK = {
      request: {
        query: SAVE_EXPENSE_FORM,
        variables: {
          id: exportFormMock.ID,
          createdDateTime: exportFormMock.createdDateTime,
        },
      },
      result: {
        data: {
          publishDraftForm: exportFormMock,
        },
      },
    };
    const { getByTestId, getAllByTestId } = render(
      <TestComponent
        mocks={[
          SAVE_EXPENSE_FORM_MOCK,
          getExpenseFieldsSuccessMock,
          getExportFormsSuccessMock,
          mockReorderResponse,
        ]}
      />,
    );
    await wait();
    const saveBtn = getByTestId("save-export-configuration");
    fireEvent.click(saveBtn);

    await wait();

    const draggableItems = getAllByTestId("draggable-item");
    expect(draggableItems.length).toBe(4);
  });

  it("should allow to change order of fields", async () => {
    const { getAllByTestId } = render(
      <TestComponent
        mocks={[mockReorderResponse, getExpenseFieldsSuccessMock, getExportFormsSuccessMock]}
      />,
    );

    await wait();
    let draggableItems = getAllByTestId("draggable-item");

    const firstItem = draggableItems[0];

    firstItem.click();

    fireEvent.keyDown(firstItem, KEY_CODES.ARROW_DOWN);

    draggableItems = getAllByTestId("draggable-item");
    expect(draggableItems.length).toBe(4);
  });

  it("should render empty form field", async () => {
    const getExportFormsSuccessMockWithEmptyField = {
      request: {
        query: GET_EXPORT_FORMS,
      },
      result: {
        data: {
          exportForms: [
            {
              ...exportFormMock,
              fields: [
                ...exportFormMock.fields,
                {
                  isEnabled: true,
                  decorations: {
                    uiType: EXPORT_FIELD_UI_TYPES.emptyField,
                  },
                  referenceID: null,
                  ID: "123456",
                  __typename: "ExpenseFormField",
                },
              ],
            },
          ],
        },
      },
    };

    const { getByText } = render(
      <TestComponent
        mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMockWithEmptyField]}
      />,
    );
    await wait();
    const duplicateDescription = getByText(`empty`.toUpperCase());
    expect(duplicateDescription).toBeInTheDocument();
  });

  it("should add concatenated form field", async () => {
    const fields = [
      ...exportFormMock.fields,
      {
        isEnabled: true,
        decorations: {
          uiType: EXPORT_FIELD_UI_TYPES.concatenated,
          name: "ConcatenatedField",
          fieldIDs: [COST_CENTER_FIELD.ID],
          delimiter: "-",
        },
        referenceID: null,
        ID: "concatenated_field",
        __typename: "ExpenseFormField",
      },
    ];
    const getExportFormsSuccessMockWithConcatenatedField = {
      request: {
        query: GET_EXPORT_FORMS,
      },
      result: {
        data: {
          exportForms: [
            {
              ...exportFormMock,
              fields,
            },
          ],
        },
      },
    };
    const getAddFieldToFormSuccessMock = {
      request: {
        query: ADD_FIELD_TO_FORM,
        variables: {
          decorations: {
            name: "ConcatenatedField",
            uiType: EXPORT_FIELD_UI_TYPES.concatenated,
            delimiter: "-",
            fieldIDs: [COST_CENTER_FIELD.ID],
          },
        },
      },
      result: {
        data: {
          ID: exportFormMock.ID,
          createdDateTime: exportFormMock.createdDateTime,
          fields,
        },
      },
    };

    const { getAllByText, getByPlaceholderText, getByText } = render(
      <TestComponent
        mocks={[
          getExpenseFieldsSuccessMock,
          getAddFieldToFormSuccessMock,
          getExportFormsSuccessMockWithConcatenatedField,
        ]}
      />,
    );
    await wait();
    const addNewColumnBtn = getByText("Add new column");
    expect(addNewColumnBtn).toBeInTheDocument();
    fireEvent.click(addNewColumnBtn);

    const columnType = getAllByText("Column type");
    expect(columnType.length).toBe(2);
    fireEvent.click(columnType[1]);

    const concatenatedOption = getByText("Concatenated");
    expect(concatenatedOption).toBeInTheDocument();
    fireEvent.click(concatenatedOption);

    const columnHeadingInput = getByPlaceholderText("Column heading");
    expect(columnHeadingInput).toBeInTheDocument();
    fireEvent.change(columnHeadingInput, {
      target: { value: "ConcatenatedField" },
    });

    const expenseProperties = getAllByText("Expense field/properties");
    expect(expenseProperties.length).toBe(2);
    fireEvent.click(expenseProperties[1]);

    const delimiterInput = getByPlaceholderText("Set delimiter ex: ' - ' or '/'");
    expect(delimiterInput).toBeInTheDocument();
    fireEvent.change(delimiterInput, {
      target: { value: "-" },
    });

    const createColumnBtn = getByText("Create column");
    expect(createColumnBtn).toBeInTheDocument();
    fireEvent.click(createColumnBtn);

    const ConcatenatedField = getByText("ConcatenatedField");
    expect(ConcatenatedField).toBeInTheDocument();
  });

  it("should render edit concatenated form field modal", async () => {
    const getExportFormsSuccessMockWithConcatenatedField = {
      request: {
        query: GET_EXPORT_FORMS,
      },
      result: {
        data: {
          exportForms: [
            {
              ...exportFormMock,
              fields: [
                {
                  isEnabled: true,
                  decorations: {
                    uiType: EXPORT_FIELD_UI_TYPES.concatenated,
                    name: "ConcatenatedField",
                    fieldIDs: [COST_CENTER_FIELD.ID],
                    delimiter: "-",
                  },
                  referenceID: null,
                  ID: "concatenated_field",
                  __typename: "ExpenseFormField",
                },
              ],
            },
          ],
        },
      },
    };

    const { getByText, getByRole } = render(
      <TestComponent
        mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMockWithConcatenatedField]}
      />,
    );
    await wait();
    const moreActionsButton = getByRole("img", { name: "icon: more" });
    expect(moreActionsButton).toBeInTheDocument();
    fireEvent.click(moreActionsButton);

    const editOption = getByText("Edit column");
    expect(editOption).toBeInTheDocument();
    fireEvent.click(editOption);

    const modal = within(getByRole("dialog"));

    const concatenatedOption = modal.getByText("Concatenated");
    expect(concatenatedOption).toBeInTheDocument();

    const columnHeadingInput = modal.getByPlaceholderText("Column heading");
    expect(columnHeadingInput).toBeInTheDocument();
    fireEvent.change(columnHeadingInput, {
      target: { value: "ConcatenatedFieldEdit" },
    });

    const expenseProperties = modal.getByText("Cost Center");
    expect(expenseProperties).toBeInTheDocument();

    const delimiterInput = modal.getByPlaceholderText("Set delimiter ex: ' - ' or '/'");
    expect(delimiterInput).toBeInTheDocument();
    fireEvent.change(delimiterInput, {
      target: { value: "+" },
    });

    const saveChangesBtn = modal.getByText("Save changes");
    expect(saveChangesBtn).toBeInTheDocument();
    fireEvent.click(saveChangesBtn);
  });

  it("should render approvers field in add form field modal", async () => {
    const { getByText, getAllByText, getByPlaceholderText, getByLabelText } = render(
      <TestComponent mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMock]} />,
    );
    await wait();
    const addNewColumnBtn = getByText("Add new column");
    expect(addNewColumnBtn).toBeInTheDocument();
    fireEvent.click(addNewColumnBtn);

    const columnType = getAllByText("Column type");
    expect(columnType.length).toBe(2);
    fireEvent.click(columnType[1]);

    const approversOption = getByText("Approvers");
    expect(approversOption).toBeInTheDocument();
    fireEvent.click(approversOption);

    const columnHeading = getByPlaceholderText("Column heading");
    expect(columnHeading).toBeInTheDocument();
    expect(columnHeading.value).toBe("Approver");

    const numberOfApproversInput = getByPlaceholderText("# of approvers");
    expect(numberOfApproversInput).toBeInTheDocument();
    fireEvent.change(numberOfApproversInput, {
      target: { value: 1 },
    });

    const aprroverActionCheckbox = getByLabelText("Approval action");
    expect(aprroverActionCheckbox).toBeInTheDocument();
    fireEvent.click(aprroverActionCheckbox);

    const approverDateCheckbox = getByLabelText("Approval date");
    expect(approverDateCheckbox).toBeInTheDocument();
    fireEvent.click(approverDateCheckbox);

    const separateColumnsOption = getByLabelText("Separate columns");
    expect(separateColumnsOption).toBeInTheDocument();
    fireEvent.click(separateColumnsOption);

    const concatenatedOption = getByLabelText("Concatenated");
    expect(concatenatedOption).toBeInTheDocument();
    fireEvent.click(concatenatedOption);

    const createColumnBtn = getByText("Create column");
    expect(createColumnBtn).toBeInTheDocument();
    fireEvent.click(createColumnBtn);
  });

  it("should add custom form field", async () => {
    const fields = [
      ...exportFormMock.fields,
      {
        isEnabled: true,
        referenceID: null,
        decorations: {
          name: "CustomField",
          property: "amount",
          parentOnly: true,
        },
        ID: "custom_field_id",
        __typename: "ExpenseFormField",
      },
    ];
    const getExportFormsSuccessMockWithCustomField = {
      request: {
        query: GET_EXPORT_FORMS,
      },
      result: {
        data: {
          exportForms: [
            {
              ...exportFormMock,
              fields,
            },
          ],
        },
      },
    };
    const getAddFieldToFormSuccessMock = {
      request: {
        query: ADD_FIELD_TO_FORM,
        variables: {
          decorations: {
            name: "CustomField",
            property: "amount",
            parentOnly: true,
          },
        },
      },
      result: {
        data: {
          ID: exportFormMock.ID,
          createdDateTime: exportFormMock.createdDateTime,
          fields,
        },
      },
    };

    const { getByText, getByRole, getByPlaceholderText, getAllByText, findByRole } = render(
      <TestComponent
        mocks={[
          getExpenseFieldsSuccessMock,
          getAddFieldToFormSuccessMock,
          getExportFormsSuccessMockWithCustomField,
        ]}
      />,
    );
    await wait();
    const addNewColumnBtn = getByText("Add new column");
    expect(addNewColumnBtn).toBeInTheDocument();
    fireEvent.click(addNewColumnBtn);

    const columnType = getAllByText("Column type");
    expect(columnType.length).toBe(2);
    fireEvent.click(columnType[1]);

    const customOption = getByText("Custom");
    expect(customOption).toBeInTheDocument();
    fireEvent.click(customOption);

    const parentOnlyCheckbox = getByRole("checkbox");
    expect(parentOnlyCheckbox).toBeInTheDocument();
    fireEvent.click(parentOnlyCheckbox);
    expect(parentOnlyCheckbox).toBeInTheDocument();

    const infoIcon = getByRole("img", { name: "icon: question-circle" });
    expect(infoIcon).toBeInTheDocument();
    fireEvent.mouseEnter(infoIcon);

    const parentOnlyTooltip = await findByRole("tooltip");
    expect(parentOnlyTooltip).toBeInTheDocument();
    const tooltipText = within(parentOnlyTooltip).getByText(
      "For split expenses, if 'parent expenses only' is unchecked then the ID value for each individual split is exported. If checked, then only the ID value of the parent expense is exported.",
    );
    expect(tooltipText).toBeVisible();

    const columnHeadingInput = getByPlaceholderText("Column heading");
    expect(columnHeadingInput).toBeInTheDocument();
    fireEvent.change(columnHeadingInput, {
      target: { value: "CustomField" },
    });

    const mappingPropertyInput = getByPlaceholderText("Mapping field/property");
    expect(mappingPropertyInput).toBeInTheDocument();
    fireEvent.change(mappingPropertyInput, {
      target: { value: "amount" },
    });

    const createColumnBtn = getByText("Create column");
    expect(createColumnBtn).toBeInTheDocument();
    fireEvent.click(createColumnBtn);

    const CustomField = getByText("CustomField");
    expect(CustomField).toBeInTheDocument();
  });

  it("should render edit custom form field modal", async () => {
    const getExportFormsSuccessMockWithCustomField = {
      request: {
        query: GET_EXPORT_FORMS,
      },
      result: {
        data: {
          exportForms: [
            {
              ...exportFormMock,
              fields: [
                {
                  isEnabled: true,
                  referenceID: null,
                  decorations: {
                    name: "CustomField",
                    property: "amount",
                    parentOnly: true,
                  },
                  ID: "custom_field_id",
                  __typename: "ExpenseFormField",
                },
              ],
            },
          ],
        },
      },
    };

    const { getByText, getByRole, findByRole } = render(
      <TestComponent
        mocks={[getExpenseFieldsSuccessMock, getExportFormsSuccessMockWithCustomField]}
      />,
    );
    await wait();
    const moreActionsButton = getByRole("img", { name: "icon: more" });
    expect(moreActionsButton).toBeInTheDocument();
    fireEvent.click(moreActionsButton);

    const editOption = getByText("Edit column");
    expect(editOption).toBeInTheDocument();
    fireEvent.click(editOption);

    const modal = within(getByRole("dialog"));

    const customOption = modal.getByText("Custom");
    expect(customOption).toBeInTheDocument();
    fireEvent.click(customOption);

    const parentOnlyCheckbox = modal.getByRole("checkbox");
    expect(parentOnlyCheckbox).toBeInTheDocument();
    expect(parentOnlyCheckbox).toBeInTheDocument();

    const infoIcon = modal.getByRole("img", { name: "icon: question-circle" });
    expect(infoIcon).toBeInTheDocument();
    fireEvent.mouseEnter(infoIcon);

    const parentOnlyTooltip = await findByRole("tooltip");
    expect(parentOnlyTooltip).toBeInTheDocument();
    const tooltipText = within(parentOnlyTooltip).getByText(
      "For split expenses, if 'parent expenses only' is unchecked then the ID value for each individual split is exported. If checked, then only the ID value of the parent expense is exported.",
    );
    expect(tooltipText).toBeVisible();

    const columnHeadingInput = modal.getByPlaceholderText("Column heading");
    expect(columnHeadingInput).toBeInTheDocument();
    expect(columnHeadingInput).toHaveValue("CustomField");
    fireEvent.change(columnHeadingInput, {
      target: { value: "CustomFieldEdit" },
    });

    const mappingPropertyInput = modal.getByPlaceholderText("Mapping field/property");
    expect(mappingPropertyInput).toBeInTheDocument();
    expect(mappingPropertyInput).toHaveValue("amount");

    fireEvent.change(mappingPropertyInput, {
      target: { value: "ID" },
    });

    const saveChangesBtn = modal.getByText("Save changes");
    expect(saveChangesBtn).toBeInTheDocument();
    fireEvent.click(saveChangesBtn);
  });
});
