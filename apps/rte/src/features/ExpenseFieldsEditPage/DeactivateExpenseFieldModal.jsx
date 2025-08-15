import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Modal, Notifier } from "@core/ui-legacy";

import { DEACTIVATE_EXPENSE_FIELD } from "../../services/graphql/mutations";
import { GET_EXPENSE_FIELDS } from "../../services/graphql/queries";

const DeactivateExpenseFieldModal = ({ id, name, onClose, onDeactivate }) => {
  const [deactivateExpenseField, { loading }] = useMutation(DEACTIVATE_EXPENSE_FIELD, {
    variables: { id },
    onCompleted: onDeactivate,
    refetchQueries: [
      {
        query: GET_EXPENSE_FIELDS,
      },
    ],
  });

  const handleOk = async () => {
    try {
      await deactivateExpenseField();
      Notifier.notification({
        type: "success",
        message: `Expense field deactivated`,
        description: `Expense field ${name} has been deactivated successfully`,
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Error",
        description:
          "We have encountered an issue deactivating this expense field, please contact Center Support at support@getcenter.com",
      });
    }
  };

  return (
    <Modal
      visible
      title={`Deactivate ${name}`}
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
      Are you sure you want to deactivate this expense field? You will not be able to reference this
      field in any expense forms or rules.
    </Modal>
  );
};

DeactivateExpenseFieldModal.propTypes = {
  id: PropTypes.string,
  name: PropTypes.string,
  onClose: PropTypes.func,
  onDeactivate: PropTypes.func,
};

export default DeactivateExpenseFieldModal;
