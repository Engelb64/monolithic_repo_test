import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import PropTypes from "prop-types";
import { BrowserRouter as Router } from "react-router-dom";

import { Notifier } from "@core/ui-legacy";

import ExpenseFieldsMappingConfigurationPage, { EXPENSE_FIELD_CONTEXT } from "..";
import { GET_RULE_CONTEXT } from "../../../common/useFieldMappingRule";
import {
  DELETE_MAPPING_RULE_ITEMS,
  GET_RULE_ITEMS,
} from "../../../common/useFieldMappingRuleItems";
import { GET_EXPENSE_FIELD_VALUES, PAGE_SIZE_OPTIONS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { FIELD_UI_TYPES } from "../../../utils/constants";

const mockCache = new InMemoryCache();

const expenseFieldsMock = {
  ID: "cdcc9445-1dd9-42ae-a4ca-fdc9e66d2435",
  defaultValue: "test",
  description: "Expense Field",
  isDeleted: false,
  isUserDefined: true,
  mappingRuleID: "9da3bad9-7c41-4678-8f35-f081b4ee01b4",
  name: "Expense Field",
  property: "customFields.expenseField",
  uiType: FIELD_UI_TYPES.dropdown,
  useMultiSetMap: false,
  connectorID: null,
  connectorTypeCode: null,
  visibilityRules: [],
  canBeUsedOn: [
    "export",
    "expenseDetails",
    "approvalRule",
    "visibilityRule",
    "searchCriteria",
    "insights",
  ],
  __typename: "ExpenseField",
};

const expenseFieldValuesMock = {
  items: [
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2001",
      description: null,
      name: "field of expense",
      ruleIDs: [],
      externalID: null,
      __typename: "ExpenseFieldValue",
    },
    {
      ID: "eaac1234-1dd9-42ae-a4ca-fdc9e66d2002",
      description: null,
      name: "army of darkness",
      ruleIDs: [],
      externalID: null,
      __typename: "ExpenseFieldValue",
    },
  ],
  pagination: null,
  __typename: "ExpenseFieldValueList",
};

const policyRuleMock = {
  ID: "b463600e-504e-46f0-bb54-1f8a26197b3a",
  evaluation: {
    conditions: [{ property: "status", value: "pendingSettlement", operator: "neq" }],
    if: "all",
    actions: [
      {
        andSetValuesFrom: ["customFields.113Nda_6971a24a-4331-4da2-a439-665063b3ee26"],
        operator: "multiSetElastic",
        defaultValue: {
          ID: "a17e7c06-cac4-4f99-99ab-b46b772b32c9",
          name: "3S test name",
        },
        setValueToField: "customFields.112Nda_e2d9a367-d992-4884-af80-14b89075dd73",
      },
    ],
  },
  isDeleted: false,
  status: "active",
  type: "expenses.mapping.mappingConfiguration",
  __typename: "PolicyRule",
};

const policyRuleItemsMock = {
  items: [
    {
      conditions: "{}",
      set: "{}",
      ID: "e5477c5f-8eb2-483c-a9bb-27dbaa98315e",
      validationErrors: null,
      __typename: "PolicyRuleItem",
    },
    {
      conditions: "{}",
      set: "{}",
      ID: "e5477c5f-8eb2-483c-a9bb-27dbaa98316f",
      validationErrors: null,
      __typename: "PolicyRuleItem",
    },
  ],
  pagination: {
    next: "",
    previousOffset: null,
    offset: null,
    pages: 1,
    totalItems: 2,
    __typename: "Pagination",
  },
  __typename: "PolicyRuleItemsList",
};

const gqlSuccessMock = ({
  useMultiSetMap = false,
  policyRuleItemsCustom = policyRuleItemsMock,
}) => [
  {
    request: {
      query: EXPENSE_FIELD_CONTEXT,
      variables: { id: expenseFieldsMock.ID },
    },
    result: {
      data: {
        expenseField: {
          ID: expenseFieldsMock.ID,
          name: expenseFieldsMock.name,
          property: expenseFieldsMock.property,
          isUserDefined: expenseFieldsMock.isUserDefined,
          uiType: expenseFieldsMock.uiType,
          useMultiSetMap,
          connectorID: null,
          connectorTypeCode: null,
          mappingRuleID: expenseFieldsMock.mappingRuleID,
          canBeUsedOn: expenseFieldsMock.canBeUsedOn,
          __typename: "ExpenseField",
        },
      },
    },
  },
  {
    request: {
      query: GET_RULE_CONTEXT,
      variables: { ruleID: expenseFieldsMock.mappingRuleID },
    },
    result: {
      data: {
        expenseFields: [
          {
            ID: "86275fe1-4915-488a-ac5c-2a49565fd00f",
            name: "111 NDA",
            property: "customFields.111Nda_86275fe1-4915-488a-ac5c-2a49565fd00f",
            description: null,
            isDeleted: false,
            isUserDefined: true,
            canBeUsedOn: ["export", "approvalRule"],
            uiType: "input-dropdown-list-search",
            defaultValue: "123",
            values: null,
            useMultiSetMap: true,
            connectorID: null,
            connectorTypeCode: null,
            __typename: "ExpenseField",
          },
          {
            ID: "e2d9a367-d992-4884-af80-14b89075dd73",
            name: "112 NDA",
            property: "customFields.112Nda_e2d9a367-d992-4884-af80-14b89075dd73",
            description: "test",
            isDeleted: false,
            isUserDefined: true,
            canBeUsedOn: ["export", "approvalRule"],
            uiType: "input-dropdown-list-search",
            defaultValue: null,
            values: null,
            useMultiSetMap: true,
            connectorID: null,
            connectorTypeCode: null,
            __typename: "ExpenseField",
          },
          {
            ID: "6971a24a-4331-4da2-a439-665063b3ee26",
            name: "113 NDA",
            property: "customFields.113Nda_6971a24a-4331-4da2-a439-665063b3ee26",
            description: "test",
            isDeleted: false,
            isUserDefined: true,
            canBeUsedOn: [
              "export",
              "expenseDetails",
              "approvalRule",
              "visibilityRule",
              "searchCriteria",
              "insights",
              "mappingConfiguration",
            ],
            uiType: "input-dropdown-list-search",
            defaultValue: null,
            values: null,
            useMultiSetMap: false,
            connectorID: null,
            connectorTypeCode: null,
            __typename: "ExpenseField",
          },
        ],
        policyRule: policyRuleMock,
      },
    },
  },
  {
    request: {
      query: GET_RULE_ITEMS,
      variables: {
        ruleID: expenseFieldsMock.mappingRuleID,
        limit: 400,
        offset: null,
      },
    },
    result: {
      data: {
        policyRuleItems: policyRuleItemsCustom,
      },
    },
  },
  {
    request: {
      query: GET_RULE_ITEMS,
      variables: {
        ruleID: expenseFieldsMock.mappingRuleID,
        limit: 200,
        offset: null,
      },
    },
    result: {
      data: {
        policyRuleItems: policyRuleItemsCustom,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_FIELD_VALUES,
      variables: { fieldID: expenseFieldsMock.ID, showHidden: true },
    },
    result: {
      data: {
        expenseFieldValues: expenseFieldValuesMock,
      },
    },
  },
];

const deleteBulkRuleItemsSuccessMock = {
  request: {
    query: DELETE_MAPPING_RULE_ITEMS,
    variables: {
      ruleID: "9da3bad9-7c41-4678-8f35-f081b4ee01b4",
      itemIDs: ["e5477c5f-8eb2-483c-a9bb-27dbaa98315e"],
    },
  },
  result: {
    data: {
      deletePolicyRuleItems: ["e5477c5f-8eb2-483c-a9bb-27dbaa98315e"],
    },
  },
};

const TestComponent = ({ mocks, ...rest }) => {
  window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
  return (
    <Router>
      <MockedProvider
        cache={mockCache}
        mocks={mocks}
        resolvers={localResolvers.resolvers}
        addTypename
      >
        <ExpenseFieldsMappingConfigurationPage
          match={{ params: { id: expenseFieldsMock.ID } }}
          {...rest}
        />
      </MockedProvider>
      <Notifier />
    </Router>
  );
};

TestComponent.propTypes = {
  mocks: PropTypes.array,
};

describe("ExpenseFieldsMappingConfigurationPage component", () => {
  beforeEach(() => {
    mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={[...gqlSuccessMock({})]} />);
    expect(await findByText("Mapping Configuration")).toBeInTheDocument();
  });

  it("should display a form input field for selecting default values", async () => {
    const { findByLabelText } = render(<TestComponent mocks={[...gqlSuccessMock({})]} />);
    expect(await findByLabelText(`Default ${expenseFieldsMock.name}`)).toBeInTheDocument();
  });

  it("should display expense field values as selectable options", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByLabelText, findByRole, findByTestId } = render(
      <TestComponent history={history} mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
    );
    await wait();
    const select = await findByLabelText(`Default ${expenseFieldsMock.name}`);
    expect(select).toBeInTheDocument();
    fireEvent.click(select);

    const dropdown = await findByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    const { getByText } = within(dropdown);
    const { items } = expenseFieldValuesMock;
    expect(getByText(`${items[0].name}`)).toBeInTheDocument();
    expect(getByText(`${items[1].name}`)).toBeInTheDocument();

    fireEvent.click(getByText(`${items[1].name}`));
    const inputField = await findByTestId("defaultValue");
    expect(await within(inputField).findByText("army of darkness")).toBeInTheDocument();
  });

  it("should display the button `Turn off mapping configuration` button if useMultiSetMap is true on the field", async () => {
    const { findByText } = render(
      <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
    );
    const turnOffBtn = await findByText(/Turn off mapping configuration/i);
    expect(turnOffBtn).toBeInTheDocument();
  });

  it("should display a modal when the `Turn off mapping configuration` button is clicked", async () => {
    const { findByText, findByTestId } = render(
      <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
    );
    const turnOffBtn = await findByText(/Turn off/i);
    fireEvent.click(turnOffBtn);
    expect(await findByTestId("mapping-config-turn-off-modal")).toBeEnabled();
  });

  describe("should select/deselect list items", () => {
    it("should show selected items number", async () => {
      const { findAllByRole, findByText } = render(
        <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      expect(checkboxes.length).toEqual(3);
      fireEvent.click(checkboxes[0]);
      expect(
        await findByText(`${policyRuleItemsMock.items.length} items selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[1]);
      expect(
        await findByText(`${policyRuleItemsMock.items.length - 1} item selected`),
      ).toBeInTheDocument();

      fireEvent.click(checkboxes[1]);
      expect(
        await findByText(`${policyRuleItemsMock.items.length} items selected`),
      ).toBeInTheDocument();
    });
  });

  describe("bulk Delete rule items", () => {
    it("should show confirmation dialog before delete rule items", async () => {
      const { findAllByRole, getByText, getByTestId, getByRole } = render(
        <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const deleteRuleItemsBtn = getByTestId("delete-bulk-mapping-rule-items");
      fireEvent.click(deleteRuleItemsBtn);

      expect(
        getByText(
          "Are you sure you want to remove all mapping rule items for selected list values? You cannot undo this action.",
        ),
      ).toBeInTheDocument();
      const dialog = getByRole("dialog");
      const cancelBtn = within(dialog).getByText("Cancel");
      expect(cancelBtn).toBeInTheDocument();
      const confirmDeleteBtn = within(dialog).getByText("Delete rules");
      expect(confirmDeleteBtn).toBeInTheDocument();
    });

    it("should delete bulk rule items successfully", async () => {
      const { findAllByRole, findByText, getByTestId, getByRole } = render(
        <TestComponent
          mocks={[...gqlSuccessMock({ useMultiSetMap: true }), deleteBulkRuleItemsSuccessMock]}
        />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      fireEvent.click(checkboxes[1]);
      const deleteRuleItemsBtn = getByTestId("delete-bulk-mapping-rule-items");
      fireEvent.click(deleteRuleItemsBtn);

      const dialog = getByRole("dialog");
      const confirmDeleteBtn = within(dialog).getByText("Delete rules");
      fireEvent.click(confirmDeleteBtn);
      expect(await findByText("Delete mapping rules")).toBeInTheDocument();
      expect(await findByText("Mapping rules deleted successfully.")).toBeInTheDocument();
    });
  });

  describe("bulk Set Cost Assigment Code rule items", () => {
    it("should show confirmation dialog before set code", async () => {
      const { findAllByRole, getByText, getByTestId, getByRole } = render(
        <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      fireEvent.click(checkboxes[0]);
      const setCostAssigmentRuleItemsBtn = getByTestId("set-mapping-rule-items");
      fireEvent.click(setCostAssigmentRuleItemsBtn);

      expect(
        getByText(`Assign ${expenseFieldsMock.name} to the selected mapping rows.`),
      ).toBeInTheDocument();
      const dialog = getByRole("dialog");
      const cancelBtn = within(dialog).getByText("Cancel");
      expect(cancelBtn).toBeInTheDocument();
      const confirmApplyBtn = within(dialog).getByText("Apply");
      expect(confirmApplyBtn).toBeInTheDocument();
      const select = within(dialog).getByTestId("select-mapping");
      expect(select).toBeInTheDocument();
    });

    it("should show error dialog after set code", async () => {
      const { findAllByRole, findByText, getByTestId, getByRole } = render(
        <TestComponent
          mocks={[...gqlSuccessMock({ useMultiSetMap: true }), deleteBulkRuleItemsSuccessMock]}
        />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      fireEvent.click(checkboxes[1]);
      const setMappingRuleItemsBtn = getByTestId("set-mapping-rule-items");
      fireEvent.click(setMappingRuleItemsBtn);

      const dialog = getByRole("dialog");

      const confirmApplyBtn = await within(dialog).findByText("Apply");
      fireEvent.click(confirmApplyBtn);
      expect(await findByText("Update rule items")).toBeInTheDocument();
      expect(await findByText("Need to select item.")).toBeInTheDocument();
    });

    it("should set bulk code rule items successfully", async () => {
      const { findAllByRole, findByText, getByTestId, getByRole } = render(
        <TestComponent
          mocks={[...gqlSuccessMock({ useMultiSetMap: true }), deleteBulkRuleItemsSuccessMock]}
        />,
      );
      const tableEl = await findAllByRole("table");
      const checkboxes = await within(tableEl[0]).findAllByRole("checkbox");
      fireEvent.click(checkboxes[1]);
      const setMappingRuleItemsBtn = getByTestId("set-mapping-rule-items");
      fireEvent.click(setMappingRuleItemsBtn);

      const dialog = getByRole("dialog");
      await wait();

      const select = within(dialog).getByTestId("select-mapping");
      fireEvent.click(select);
      await wait();

      const options = await findAllByRole("option");
      fireEvent.click(options[0]);

      const confirmApplyBtn = await within(dialog).findByText("Apply");
      fireEvent.click(confirmApplyBtn);

      expect(await findByText("Update rule items")).toBeInTheDocument();
    }, 30000);
  });

  describe("mapping rule table && pagination", () => {
    it("pagination should appear everytime", async () => {
      const { findByTestId, findByRole } = render(
        <TestComponent mocks={[...gqlSuccessMock({ useMultiSetMap: true })]} />,
      );
      // find table wrapper
      const mappingTableWrapper = await findByTestId("mapping-table-wrapper");
      expect(mappingTableWrapper).toBeInTheDocument();
      const mainTable = mappingTableWrapper.querySelector("table");
      const trs = mainTable.querySelectorAll("tbody tr.ant-table-row");
      expect(trs.length).toEqual(policyRuleItemsMock.items.length);

      // find Add btn
      const addBtn = await findByRole("button", {
        name: "icon: plus Add Row",
      });
      expect(addBtn).toBeInTheDocument();
      fireEvent.click(addBtn);
      await wait();
      const trsAfterClickAddBtn = mainTable.querySelectorAll("tbody tr.ant-table-row");
      expect(trsAfterClickAddBtn.length).toEqual(policyRuleItemsMock.items.length + 1);
      // trying to find pagination
      const pagination = mappingTableWrapper.querySelector(".ant-pagination.ant-table-pagination");
      expect(pagination).toBeInTheDocument();
    });

    it("pagination should appear every time", async () => {
      jest.setTimeout(60000);
      // create array with 450 items
      const policyRuleItems = [...Array.from({ length: 450 })].map((_, i) => ({
        conditions: "{}",
        set: "{}",
        ID: i.toString(),
        validationErrors: null,
        __typename: "PolicyRuleItem",
      }));
      const { findByTestId } = render(
        <TestComponent
          mocks={[
            ...gqlSuccessMock({
              useMultiSetMap: true,
              policyRuleItemsCustom: {
                ...policyRuleItemsMock,
                items: policyRuleItems,
                pagination: {
                  ...policyRuleItemsMock.pagination,
                  pages: 2,
                  totalItems: policyRuleItems.length,
                },
              },
            }),
          ]}
        />,
      );
      // find table wrapper
      const mappingTableWrapper = await findByTestId("mapping-table-wrapper");
      expect(mappingTableWrapper).toBeInTheDocument();
      const mainTable = mappingTableWrapper.querySelector("table");
      const trs = mainTable.querySelectorAll("tbody tr.ant-table-row");

      // get user selected pagination limit
      const mappingRuleItemsPagination = localStorage.getItem("mappingRuleItemsPagination");
      const currentLimit = +mappingRuleItemsPagination || +PAGE_SIZE_OPTIONS[2];
      expect(trs.length).toEqual(currentLimit);

      // trying to find pagination
      const paginationBars = mappingTableWrapper.querySelectorAll(
        ".ant-pagination.ant-table-pagination",
      );
      expect(paginationBars.length).toEqual(2);
      const pagination = mappingTableWrapper.querySelector(".ant-pagination.ant-table-pagination");
      expect(pagination).toBeInTheDocument();

      // pagination bar should have block with current page info and total count
      const totalBlock = pagination.querySelector(".ant-pagination-total-text");
      expect(totalBlock).toBeInTheDocument();
      expect(totalBlock.innerHTML).toEqual("1-400 of 450");

      // pagination bar should have navigation buttons
      const prevBtn = pagination.querySelector(".ant-pagination-prev");
      expect(prevBtn).toBeInTheDocument();
      const nextBtn = pagination.querySelector(".ant-pagination-next");
      expect(nextBtn).toBeInTheDocument();

      // pagination bar should have block limit switcher
      const limitSwitcher = pagination.querySelector(".ant-select-selection-selected-value");
      expect(limitSwitcher).toBeInTheDocument();
      expect(limitSwitcher.innerHTML).toEqual(`${currentLimit} / page`);

      // click on limit switcher should open dropdown with options
      fireEvent.click(limitSwitcher);
      const limitDropdown = pagination.querySelector('ul[role="listbox"]');
      expect(limitDropdown).toBeInTheDocument();

      // limit dropdown should have 5 options
      const options = [...limitDropdown.querySelectorAll('li[role="option"]')];
      expect(options.length).toEqual(5);
      options.forEach((option, index) => {
        expect(option.innerHTML).toEqual(`${PAGE_SIZE_OPTIONS[index]} / page`);
      });
    });

    it("pagination should appear with limit more than items total", async () => {
      jest.setTimeout(20000);
      // create array with 250 items
      const policyRuleItems = [...Array.from({ length: 150 })].map((_, i) => ({
        conditions: "{}",
        set: "{}",
        ID: i.toString(),
        validationErrors: null,
        __typename: "PolicyRuleItem",
      }));
      localStorage.removeItem("mappingRuleItemsPagination");
      const { findByTestId } = render(
        <TestComponent
          mocks={[
            ...gqlSuccessMock({
              useMultiSetMap: true,
              policyRuleItemsCustom: {
                ...policyRuleItemsMock,
                items: policyRuleItems,
                pagination: {
                  ...policyRuleItemsMock.pagination,
                  pages: 1,
                  totalItems: policyRuleItems.length,
                },
              },
            }),
          ]}
        />,
      );
      // find table wrapper
      const mappingTableWrapper = await findByTestId("mapping-table-wrapper");
      expect(mappingTableWrapper).toBeInTheDocument();

      // trying to find pagination
      const pagination = mappingTableWrapper.querySelector(".ant-pagination.ant-table-pagination");

      // pagination bar should have block limit switcher
      const limitSwitcher = pagination.querySelector(".ant-select-selection-selected-value");
      fireEvent.click(limitSwitcher);

      // click on limit switcher should open dropdown with options
      const limitDropdown = pagination.querySelector('ul[role="listbox"]');
      expect(limitDropdown).toBeInTheDocument();

      // click on option should change amount of items in the table
      const options = limitDropdown.querySelectorAll('li[role="option"]');
      fireEvent.click(options[0]);

      await wait();
      const mappingTableWrapperUpdated = await findByTestId("mapping-table-wrapper");
      const mainTable = mappingTableWrapperUpdated.querySelector("table");
      const allTrs = mainTable.querySelectorAll("tbody tr.ant-table-row");
      expect(allTrs.length).toEqual(+PAGE_SIZE_OPTIONS[0]);
    });
  });
});
