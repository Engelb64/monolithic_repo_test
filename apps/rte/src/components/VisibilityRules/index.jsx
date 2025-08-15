import PropTypes from "prop-types";

import { DIALOG_KEY } from "../../utils/constants";
import VisibilityRuleCreateModal from "./Components/Modals/VisibilityRuleCreateModal";
import VisibilityRuleDeleteModal from "./Components/Modals/VisibilityRuleDeleteModal";
import VisibilityRuleEditModal from "./Components/Modals/VisibilityRuleEditModal";
import VisibilityRuleReplaceModal from "./Components/Modals/VisibilityRuleReplaceModal";
import Table from "./Components/Table/Table";

const VisibilityRules = ({
  mode,
  context,
  loading,
  itemField,
  listItems,
  itemFields,
  getColumns,
  deselectAll,
  newListItem,
  editableRule,
  currencyCode,
  isRenderTable,
  selectedItems,
  isExpenseType,
  handleEditRule,
  getActionItems,
  expandedRowKeys,
  showDialogByKey,
  selectedItemKeys,
  paginationParams,
  setSelectedItems,
  renderTableFooter,
  handleTableChange,
  editableFieldItems,
  closeRuleEditModal,
  setExpandedRowKeys,
  getActiveListItems,
  unusedExpenseFields,
  selectedItemsWithRules,
  handleAddVisibilityRule,
  getDeactivatedListItems,
  closeAddAndReplaceRuleModal,
  toggleShowingVisibilityRules,
  onCompleteAddRulesToListItems,
  closeRuleEditModalAfterDelete,
  setShowDeactivateConfirmDialog,
  handleReactivationSelectedItems,
  visibilityRules,
}) => {
  const renderVisibilityRuleCreateModal = () =>
    editableFieldItems &&
    showDialogByKey === DIALOG_KEY.AddVisibilityRule &&
    itemFields.length && (
      <VisibilityRuleCreateModal
        name={itemField?.name}
        currencyCode={currencyCode}
        fieldID={itemField?.ID}
        listEntities={{
          expenseFields: itemFields,
          ...context,
        }}
        listItems={editableFieldItems}
        onSaveComplete={onCompleteAddRulesToListItems}
        onCancel={closeAddAndReplaceRuleModal}
        isExpenseType={isExpenseType}
      />
    );

  const renderVisibilityRuleEditModal = () =>
    editableFieldItems &&
    editableRule && (
      <VisibilityRuleEditModal
        name={itemField?.name}
        currencyCode={currencyCode}
        fieldID={itemField?.ID}
        rule={editableRule}
        listEntities={{
          expenseFields: itemFields,
          ...context,
        }}
        listItems={editableFieldItems}
        onSaveComplete={closeRuleEditModal}
        onCancel={closeRuleEditModal}
        onDeleteComplete={closeRuleEditModalAfterDelete}
        isExpenseType={isExpenseType}
      />
    );

  const renderVisibilityRuleReplaceModal = () =>
    editableFieldItems &&
    showDialogByKey === DIALOG_KEY.ReplaceVisibilityRule && (
      <VisibilityRuleReplaceModal
        name={itemField?.name}
        currencyCode={currencyCode}
        fieldID={itemField?.ID}
        listEntities={{
          expenseFields: itemFields,
          ...context,
        }}
        listItems={editableFieldItems}
        onSaveComplete={onCompleteAddRulesToListItems}
        onCancel={closeAddAndReplaceRuleModal}
        isExpenseType={isExpenseType}
      />
    );

  return (
    <>
      <Table
        mode={mode}
        isShow={isRenderTable}
        context={context}
        loading={loading}
        listItems={listItems}
        getColumns={getColumns}
        deselectAll={deselectAll}
        newListItem={newListItem}
        currencyCode={currencyCode}
        expenseField={itemField}
        expenseFields={itemFields}
        selectedItems={selectedItems}
        isDisableBulk={isExpenseType} // disable bulk reactivate/deactivate
        isExpenseType={isExpenseType}
        handleEditRule={handleEditRule}
        getActionItems={getActionItems}
        expandedRowKeys={expandedRowKeys}
        paginationParams={paginationParams}
        setSelectedItems={setSelectedItems}
        selectedItemKeys={selectedItemKeys}
        renderTableFooter={renderTableFooter}
        handleTableChange={handleTableChange}
        getActiveListItems={getActiveListItems}
        unusedExpenseFields={unusedExpenseFields}
        selectedItemsWithRules={selectedItemsWithRules}
        getDeactivatedListItems={getDeactivatedListItems}
        handleAddVisibilityRule={handleAddVisibilityRule}
        toggleShowingVisibilityRules={toggleShowingVisibilityRules}
        setShowDeactivateConfirmDialog={setShowDeactivateConfirmDialog}
        handleReactivationSelectedItems={handleReactivationSelectedItems}
        visibilityRules={visibilityRules}
      />
      <VisibilityRuleDeleteModal
        fieldID={itemField?.ID}
        deselectAll={deselectAll}
        isExpenseType={isExpenseType}
        showDialogByKey={showDialogByKey}
        setExpandedRowKeys={setExpandedRowKeys}
        editableFieldItems={editableFieldItems}
        selectedItemsWithRules={selectedItemsWithRules}
        closeAddAndReplaceRuleModal={closeAddAndReplaceRuleModal}
      />
      {renderVisibilityRuleCreateModal()}
      {renderVisibilityRuleEditModal()}
      {renderVisibilityRuleReplaceModal()}
    </>
  );
};

VisibilityRules.propTypes = {
  mode: PropTypes.oneOf(["view", "edit"]),
  isRenderTable: PropTypes.bool,
  itemField: PropTypes.object,
  itemFields: PropTypes.array,
  currencyCode: PropTypes.string,
  editableRule: PropTypes.object,
  isExpenseType: PropTypes.bool,
  showDialogByKey: PropTypes.string,
  editableFieldItems: PropTypes.array,
  closeRuleEditModal: PropTypes.func,
  closeAddAndReplaceRuleModal: PropTypes.func,
  closeRuleEditModalAfterDelete: PropTypes.func,
  onCompleteAddRulesToListItems: PropTypes.func,
  listItems: PropTypes.array,
  newListItem: PropTypes.array,
  selectedItems: PropTypes.array,
  getActionItems: PropTypes.func,
  expandedRowKeys: PropTypes.array,
  selectedItemKeys: PropTypes.array,
  unusedExpenseFields: PropTypes.array,
  selectedItemsWithRules: PropTypes.array,
  loading: PropTypes.bool,
  context: PropTypes.object,
  getColumns: PropTypes.func,
  deselectAll: PropTypes.func,
  handleEditRule: PropTypes.func,
  setSelectedItems: PropTypes.func,
  handleTableChange: PropTypes.func,
  renderTableFooter: PropTypes.func,
  getActiveListItems: PropTypes.func,
  setExpandedRowKeys: PropTypes.func,
  handleAddVisibilityRule: PropTypes.func,
  getDeactivatedListItems: PropTypes.func,
  toggleShowingVisibilityRules: PropTypes.func,
  setShowDeactivateConfirmDialog: PropTypes.func,
  handleReactivationSelectedItems: PropTypes.func,
  visibilityRules: PropTypes.array,
};

export default VisibilityRules;
