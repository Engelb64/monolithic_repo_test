import PropTypes from "prop-types";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const ChangeTransactionDetailsModal = ({ onClose, onOk }) => (
  <Modal
    visible
    title="Change transaction details"
    okText="Continue editing"
    onOk={onOk}
    okButtonProps={{
      type: "primary",
    }}
    onCancel={onClose}
    cancelButtonProps={{
      type: "cancel",
      style: {
        color: Colors.danger_red,
      },
    }}
  >
    Changing the transaction details will require you to reapply the booking details.
  </Modal>
);

ChangeTransactionDetailsModal.propTypes = {
  onClose: PropTypes.func,
  onOk: PropTypes.func,
};

export default ChangeTransactionDetailsModal;
