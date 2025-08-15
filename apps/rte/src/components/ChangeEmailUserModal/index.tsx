import { Modal } from "@core/ui-legacy";

type ChangeEmailUserModalProps = {
  onChange: () => void;
  onClose: () => void;
};

const ChangeEmailUserModal = ({ onClose, onChange }: ChangeEmailUserModalProps) => (
  <Modal
    visible
    title="Log in required to update"
    okText="Confirm"
    onCancel={onClose}
    onOk={onChange}
    okButtonProps={{
      "data-testid": "change-email-btn",
    }}
    cancelButtonProps={{
      "data-testid": "cancel-change-email-btn",
    }}
  >
    Once you update this email, you will be logged out of Center and you will need to use the
    updated email to log back in. Do you want to continue?
  </Modal>
);

export default ChangeEmailUserModal;
