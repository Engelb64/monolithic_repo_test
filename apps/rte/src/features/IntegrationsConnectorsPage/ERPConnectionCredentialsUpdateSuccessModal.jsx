import PropTypes from "prop-types";

import { Form, Modal } from "@core/ui-legacy";

const ERPConnectionCredentialsUpdateSuccessModal = ({ connector, onClose, showModal }) => (
  <Modal
    visible={showModal}
    centered
    title={`Connected to ${connector.name}!`}
    okText="Close"
    onOk={onClose}
    cancelButtonProps={{ style: { display: "none" } }}
  >
    {`The credentials have been updated. Center is connected to send and receive data with ${connector.name}`}
  </Modal>
);

ERPConnectionCredentialsUpdateSuccessModal.propTypes = {
  connector: PropTypes.object.isRequired,
  onClose: PropTypes.func,
  showModal: PropTypes.bool,
};

export default Form.create()(ERPConnectionCredentialsUpdateSuccessModal);
