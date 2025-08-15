import propTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Modal, Notifier } from "@core/ui-legacy";

import { DELETE_POLICY_RULE } from "../../services/graphql/mutations";

const DeleteRuleModal = ({ ruleID, onClose, onRemoveRule }) => {
  const [deletePolicyRule, { loading }] = useMutation(DELETE_POLICY_RULE, {
    variables: { id: ruleID },
    update: (cache) => onRemoveRule(cache, ruleID),
    onCompleted: () => {
      Notifier.notification({
        type: "success",
        message: "Rule deleted",
        description: "Rule was deleted successfully",
      });
    },
    onError: () => {
      Notifier.notification({
        type: "error",
        message: "Delete Rule",
        description: "Rule could not be deleted",
      });
    },
  });

  const handleOk = async () => {
    await deletePolicyRule();
  };

  return (
    <Modal
      visible
      title="Delete rule?"
      okText="Delete rule"
      onCancel={onClose}
      onOk={handleOk}
      okButtonProps={{
        type: "danger",
        loading,
      }}
    >
      Deleting a rule may change how expenses are routed for approval. Are you sure you want to
      delete this rule?
    </Modal>
  );
};

DeleteRuleModal.propTypes = {
  ruleID: propTypes.string,
  onClose: propTypes.func,
  onRemoveRule: propTypes.func,
};

export default DeleteRuleModal;
