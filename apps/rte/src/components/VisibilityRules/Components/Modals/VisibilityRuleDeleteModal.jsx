import gql from "graphql-tag";
import { cloneDeep } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Modal, Notifier } from "@core/ui-legacy";

import { GET_EXPENSE_TYPE_FIELD_VALUES } from "../../../../common/useExpenseTypes";
import { GET_FIELD_LIST_VALUES } from "../../../../services/graphql/queries";
import API from "../../../../services/rest/api";
import { DIALOG_KEY } from "../../../../utils/constants";

export const DELETE_VISIBILITY_RULES = gql`
  mutation deleteVisibilityRules($fieldID: ID!, $listItemIDs: [ID!]) {
    deleteVisibilityRules(fieldID: $fieldID, listItemIDs: $listItemIDs)
  }
`;

const VisibilityRuleDeleteModal = ({
  fieldID,
  deselectAll,
  isExpenseType,
  showDialogByKey,
  editableFieldItems,
  setExpandedRowKeys,
  selectedItemsWithRules,
  closeAddAndReplaceRuleModal,
}) => {
  const [deleteVisibilityRules, { loading: isDeleteVisibilityRulesItems }] =
    useMutation(DELETE_VISIBILITY_RULES);

  const handleDeleteConfirmation = async () => {
    await handleDelete();
  };

  const getQueryObj = () => ({
    query: isExpenseType ? GET_EXPENSE_TYPE_FIELD_VALUES : GET_FIELD_LIST_VALUES,
    variables: isExpenseType
      ? {
          fieldID,
          showDeleted: true,
        }
      : null,
  });

  const handleDelete = async () => {
    const listItemIDs = selectedItemsWithRules.map(({ ID }) => ID);
    try {
      await deleteVisibilityRules({
        variables: {
          fieldID,
          listItemIDs,
        },
        update: (proxy, { data: { deleteVisibilityRules: clearedFieldValues } }) => {
          try {
            const query = getQueryObj();
            const cache = proxy.readQuery(query);
            // Useless, because GET_FIELD_LIST_VALUES is network-only ATM
            const expenseFieldValues = cloneDeep(cache.expenseFieldValues.items);
            cache.expenseFieldValues.items = expenseFieldValues.map((expenseFieldValue) => ({
              ...expenseFieldValue,
              ruleIDs: clearedFieldValues.includes(expenseFieldValue.ID)
                ? []
                : expenseFieldValue.ruleIDs,
            }));

            proxy.writeQuery({
              ...query,
              data: { ...cache },
            });
          } catch (err) {
            API.logError(API.LogLevel.error, {
              message: "Failed to update Apollo cache on field list items update.",
              details: {
                error: err,
                update: clearedFieldValues,
              },
            });
          }
        },
      });
      Notifier.notification({
        type: "success",
        message: "Delete visibility rules",
        description: "Visibility rules deleted successfully.",
      });
      closeAddAndReplaceRuleModal();
      deselectAll();
      setExpandedRowKeys([]);
    } catch {
      Notifier.notification({
        type: "error",
        message: `Delete visibility rules`,
        description: `Failed to delete visibility rules. Please try again.`,
      });
    }
  };

  const title = isExpenseType ? "expense types" : "list values";

  return (
    <Modal
      visible={editableFieldItems && showDialogByKey === DIALOG_KEY.DeleteVisibilityRules}
      title={`Delete visibility rules for ${title}`}
      okText="Delete rules"
      onOk={handleDeleteConfirmation}
      okButtonProps={{
        type: "danger",
        loading: isDeleteVisibilityRulesItems,
        "data-testid": "confirm-delete-rule-btn",
      }}
      onCancel={closeAddAndReplaceRuleModal}
      cancelButtonProps={{ type: "cancel" }}
    >
      Are you sure you want to remove all visibility rules for selected {title}? You cannot undo
      this action.
    </Modal>
  );
};

VisibilityRuleDeleteModal.propTypes = {
  fieldID: PropTypes.string,
  deselectAll: PropTypes.func,
  isExpenseType: PropTypes.bool,
  showDialogByKey: PropTypes.string,
  editableFieldItems: PropTypes.array,
  setExpandedRowKeys: PropTypes.func,
  selectedItemsWithRules: PropTypes.array,
  closeAddAndReplaceRuleModal: PropTypes.func,
};

export default VisibilityRuleDeleteModal;
