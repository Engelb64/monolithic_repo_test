import PropTypes from "prop-types";

import { Button, Dropdown, Menu } from "@core/ui-legacy";

import EllipsisImage from "../../../../assets/imgs/ellipsis.svg?react";
import { DIALOG_KEY } from "../../../../utils/constants";
import VisibilityRuleList from "../../../ExpenseFields/VisibilityRuleList";
import {
  ActionBtn,
  IconStyled,
  SimpleBlueButton,
  TableStyled,
  WrapTable,
} from "./styledComponents";

const Table = ({
  mode,
  isShow,
  context,
  loading,
  listItems,
  getColumns,
  deselectAll,
  newListItem,
  currencyCode,
  expenseField,
  isDisableBulk,
  isExpenseType,
  expenseFields,
  selectedItems,
  handleEditRule,
  expandedRowKeys,
  getActionItems,
  selectedItemKeys,
  paginationParams,
  setSelectedItems,
  renderTableFooter,
  handleTableChange,
  getActiveListItems,
  unusedExpenseFields,
  selectedItemsWithRules,
  handleAddVisibilityRule,
  getDeactivatedListItems,
  toggleShowingVisibilityRules,
  setShowDeactivateConfirmDialog,
  handleReactivationSelectedItems,
  visibilityRules,
}) => {
  const renderExpandedRow = (rec) => {
    if (!rec.ruleIDs || !rec.ruleIDs.length) {
      return null;
    }
    return (
      <>
        <VisibilityRuleList
          listEntities={{
            expenseFields,
            unusedExpenseFields,
            ...context,
          }}
          currencyCode={currencyCode}
          visibilityRules={visibilityRules}
          ruleIDs={rec.ruleIDs}
          editableListItems={[rec]}
          onEditRule={(ID, editableListItems) => {
            if (mode === "edit") {
              handleEditRule(ID, editableListItems);
            }
          }}
        />
        <SimpleBlueButton onClick={(e) => toggleShowingVisibilityRules(e, rec.ID)}>
          <IconStyled type="up" />
          Collapse rules
        </SimpleBlueButton>
      </>
    );
  };

  const renderActions = (rec) => {
    if (rec.isDeleted && isExpenseType) {
      return null;
    }

    const actionsMenu = <Menu>{getActionItems(rec)}</Menu>;

    return (
      <Dropdown
        id={`actions-${rec.ID}`}
        overlay={actionsMenu}
        trigger={["click"]}
        placement="bottomRight"
        getPopupContainer={() => document.querySelector("#expense-fields-table")}
        disabled={mode === "view"}
      >
        <ActionBtn
          type="button"
          data-testid={`invoke-actions-btn-${rec.ID}`}
          $disabled={mode === "view"}
          aria-label="More options"
          aria-haspopup="menu"
        >
          <EllipsisImage role="img" />
        </ActionBtn>
      </Dropdown>
    );
  };

  const renderBulkActions = () => (
    <>
      {expenseField && (
        <Button
          id="add-bulk-visibility-rules"
          key="add-bulk-visibility-rules"
          data-testid="add-bulk-visibility-rules"
          type="primary"
          size="large"
          loading={false}
          onClick={() => handleAddVisibilityRule(selectedItems, DIALOG_KEY.AddVisibilityRule)}
        >
          Add visibility rules
        </Button>
      )}
      {selectedItemsWithRules.length > 0 && (
        <Button
          id="replace-bulk-visibility-rules"
          key="replace-bulk-visibility-rules"
          data-testid="replace-bulk-visibility-rules"
          type="primary"
          size="large"
          loading={false}
          onClick={() => handleAddVisibilityRule(selectedItems, DIALOG_KEY.ReplaceVisibilityRule)}
        >
          Replace visibility rules
        </Button>
      )}
      {selectedItemsWithRules.length > 0 && (
        <Button
          id="delete-bulk-visibility-rules"
          key="delete-bulk-visibility-rules"
          data-testid="delete-bulk-visibility-rules"
          type="danger"
          size="large"
          loading={false}
          onClick={() => handleAddVisibilityRule(selectedItems, DIALOG_KEY.DeleteVisibilityRules)}
        >
          Delete visibility rules
        </Button>
      )}
      {expenseField && !isDisableBulk && (
        <Button
          id="reactivate-list-item"
          key="reactivate-list-item"
          data-testid="reactivate-list-item"
          type="primary"
          size="large"
          loading={loading}
          disabled={!getDeactivatedListItems(selectedItems).length}
          onClick={() => handleReactivationSelectedItems(selectedItems)}
        >
          Reactivate list items
        </Button>
      )}
      {expenseField && !isDisableBulk && (
        <Button
          ghost
          id="deactivate-list-item"
          key="deactivate-list-item"
          data-testid="deactivate-list-item"
          type="danger"
          size="large"
          disabled={!getActiveListItems(selectedItems).length}
          onClick={() => setShowDeactivateConfirmDialog(true)}
        >
          Deactivate list items
        </Button>
      )}
      <Button id="deselect-all" key="deselect-all" type="link" size="large" onClick={deselectAll}>
        Deselect all
      </Button>
    </>
  );

  const getEmptyStateParams = () => {
    if (loading) {
      return {
        description: null,
        image: null,
      };
    }

    return {
      description: isExpenseType
        ? "No Expense Types created yet"
        : "Please add list items to create this expense field",
      styling: {
        marginTop: "3rem",
        display: newListItem && "none",
      },
    };
  };

  const itemString = isExpenseType ? "expense type" : "item";

  // Not render table if isShow false
  if (!isShow) {
    return null;
  }
  // Need add onChange for sorting from ExpenseTypeList
  return (
    <WrapTable>
      <TableStyled
        id="expense-fields-table"
        data-testid="expense-fields-table"
        dataSource={listItems || []}
        columns={getColumns(renderActions)}
        rowKey="ID"
        loading={loading}
        paginationParams={paginationParams}
        expandedRowKeys={expandedRowKeys}
        expandIconAsCell={false}
        rowSelection={{
          selectedRowKeys: selectedItemKeys,
          selectedItems,
          onChange: (keys, items) => setSelectedItems(items),
          onReset: deselectAll,
          getCheckboxProps: (record) => ({
            disabled: mode === "view",
            "aria-label": record
              ? `Select ${itemString} ${record.name || record.ID}`
              : "Select all items",
          }),
        }}
        multiselectParams={{
          renderActions: renderBulkActions,
          selectedLabelSingular: `${itemString} selected`,
          selectedLabelPlural: `${itemString}s selected`,
          onDeselectAll: deselectAll,
        }}
        expandedRowRender={renderExpandedRow}
        footer={renderTableFooter}
        emptyStateParams={getEmptyStateParams()}
        onChange={handleTableChange}
      />
    </WrapTable>
  );
};

Table.propTypes = {
  mode: PropTypes.oneOf(["view", "edit"]),
  isShow: PropTypes.bool,
  isDisableBulk: PropTypes.bool,
  isExpenseType: PropTypes.bool,
  listItems: PropTypes.array,
  newListItem: PropTypes.array,
  currencyCode: PropTypes.string,
  expenseFields: PropTypes.array,
  selectedItems: PropTypes.array,
  expandedRowKeys: PropTypes.array,
  selectedItemKeys: PropTypes.array,
  unusedExpenseFields: PropTypes.array,
  selectedItemsWithRules: PropTypes.array,
  loading: PropTypes.bool,
  context: PropTypes.object,
  expenseField: PropTypes.PropTypes.shape({
    ID: PropTypes.string,
    name: PropTypes.string,
    connectorID: PropTypes.string,
    visibilityRules: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        conditions: PropTypes.any,
        if: PropTypes.string,
      }),
    ),
  }),
  getColumns: PropTypes.func,
  deselectAll: PropTypes.func,
  handleEditRule: PropTypes.func,
  getActionItems: PropTypes.func,
  setSelectedItems: PropTypes.func,
  handleTableChange: PropTypes.func,
  renderTableFooter: PropTypes.func,
  getActiveListItems: PropTypes.func,
  handleAddVisibilityRule: PropTypes.func,
  getDeactivatedListItems: PropTypes.func,
  toggleShowingVisibilityRules: PropTypes.func,
  setShowDeactivateConfirmDialog: PropTypes.func,
  handleReactivationSelectedItems: PropTypes.func,
};

export default Table;
