import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Modal, Notifier } from "@core/ui-legacy";

import { GET_EXPENSE_TYPE_FIELD_VALUES } from "../../common/useExpenseTypes";
import { DEACTIVATE_LIST_ITEMS } from "../../common/useFieldListValues";
import { GET_EXPENSE_FIELD_VALUES } from "../../services/graphql/queries";

const DeactivateExpenseTypeModal = ({ id, name, onClose, onDeactivate, expenseTypeFieldID }) => {
  const updateCache = (proxy, { data: { deactivateExpenseFieldValues } }) => {
    const cacheForUpdate = [
      {
        query: GET_EXPENSE_TYPE_FIELD_VALUES,
        variables: { fieldID: expenseTypeFieldID, showDeleted: true },
        setOnlyActiveET: false,
      },
      {
        query: GET_EXPENSE_FIELD_VALUES,
        variables: { fieldID: expenseTypeFieldID, showHidden: true },
        setOnlyActiveET: true,
      },
    ];
    cacheForUpdate.forEach(({ query, variables, setOnlyActiveET }) => {
      try {
        const cache = proxy.readQuery({
          query,
          variables,
        });

        if (!cache?.expenseFieldValues?.items) return;
        cache.expenseFieldValues.items = setOnlyActiveET
          ? cache.expenseFieldValues.items.filter(
              (et) => !et.isDeleted && et.ID !== deactivateExpenseFieldValues[0].ID,
            )
          : cache.expenseFieldValues.items.map((expenseType) =>
              expenseType?.ID === deactivateExpenseFieldValues[0].ID
                ? { ...expenseType, isDeleted: true }
                : expenseType,
            );

        proxy.writeQuery({
          query,
          variables,
          data: { ...cache },
        });
      } catch {
        console.warn("Failed to update Apollo cache on expense type deactivate");
      }
    });
  };

  const [deactivateExpenseType, { loading }] = useMutation(DEACTIVATE_LIST_ITEMS, {
    variables: { fieldID: expenseTypeFieldID, listItemIDs: [id] },
    update: updateCache,
    onCompleted: onDeactivate,
  });

  const handleOk = async () => {
    try {
      await deactivateExpenseType();
      Notifier.notification({
        type: "success",
        message: `Expense type deactivated`,
        description: `Expense type ${name} has been deactivated successfully`,
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Error",
        description:
          "We have encountered an issue deactivating this expense type, please contact Center Support at support@getcenter.com",
      });
    }
  };

  return (
    <Modal
      visible
      title="Deactivate expense type?"
      okText="Deactivate"
      onCancel={onClose}
      onOk={handleOk}
      okButtonProps={{
        type: "danger",
        loading,
        "data-testid": "deactivate-btn",
      }}
      cancelButtonProps={{
        "data-testid": "cancel-deactivation-btn",
      }}
    >
      Are you sure you want to deactivate this expense type? This expense type will be removed from
      the list of expense types shown on the expense form.
    </Modal>
  );
};

DeactivateExpenseTypeModal.propTypes = {
  id: PropTypes.string,
  name: PropTypes.string,
  onClose: PropTypes.func,
  onDeactivate: PropTypes.func,
  expenseTypeFieldID: PropTypes.string,
};

export default DeactivateExpenseTypeModal;
