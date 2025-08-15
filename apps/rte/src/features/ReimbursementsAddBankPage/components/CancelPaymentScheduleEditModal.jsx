import PropTypes from "prop-types";

import { Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const CancelPaymentScheduleEditModal = ({ handleDiscardChanges, handleCancel, isVisible }) => (
  <Modal
    title="Are you sure that you want to discard changes?"
    okText="Discard Changes"
    visible={isVisible}
    onOk={handleDiscardChanges}
    okButtonProps={{
      type: "quaternary",
      style: {
        color: Colors.danger_red,
        backgroundColor: Colors.fog_gray,
      },
    }}
    onCancel={handleCancel}
    cancelButtonProps={{
      type: "quaternary",
      style: {
        color: Colors.midnight,
        backgroundColor: Colors.fog_gray,
      },
    }}
  >
    The changes to the policy settings will not be saved
  </Modal>
);

CancelPaymentScheduleEditModal.propTypes = {
  handleDiscardChanges: PropTypes.func.isRequired,
  handleCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool.isRequired,
};

export default CancelPaymentScheduleEditModal;
