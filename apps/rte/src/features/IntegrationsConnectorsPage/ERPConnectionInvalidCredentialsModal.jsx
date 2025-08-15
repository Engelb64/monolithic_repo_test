import PropTypes from "prop-types";

import { Form, Modal } from "@core/ui-legacy";

const ERPConnectionInvalidCredentialsModal = ({
  connector,
  externalLink,
  externalLinkLoading,
  externalLinkLoadingError,
  onClose,
  onUpdateCredentialsClick,
  showModal,
}) => (
  <Modal
    visible={showModal}
    centered
    title="Invalid credentials"
    okText="Update credentials"
    onOk={onUpdateCredentialsClick}
    onCancel={onClose}
    okButtonProps={{
      loading: externalLinkLoading,
      href: externalLink,
      ...(externalLinkLoadingError && { style: { display: "none" } }),
    }}
    cancelButtonProps={{ type: "cancel" }}
  >
    {`Please check that the credentials configured are valid and have the necessary permissions in ${connector.name}. If needed you can update the credentials in Center. Contact your Account Manager for additional information on how to resolve this issue.`}
  </Modal>
);

ERPConnectionInvalidCredentialsModal.propTypes = {
  connector: PropTypes.object.isRequired,
  externalLink: PropTypes.string,
  externalLinkLoading: PropTypes.bool,
  externalLinkLoadingError: PropTypes.object,
  onClose: PropTypes.func,
  onUpdateCredentialsClick: PropTypes.func,
  showModal: PropTypes.bool,
};

export default Form.create()(ERPConnectionInvalidCredentialsModal);
