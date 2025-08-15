import PropTypes from "prop-types";

import { Modal } from "@core/ui-legacy";

const MappingConfigurationTurnOffModal = ({ onClose, onOk }) => (
  <Modal
    visible
    title="Turn off mapping configuration"
    okText="Turn off mapping configuration"
    onCancel={onClose}
    onOk={onOk}
    okButtonProps={{
      "data-testid": "create-mapping-configuration-turn-off-btn",
    }}
    cancelButtonProps={{
      "data-testid": "cancel-create-mapping-configuration-turn-off-btn",
    }}
  >
    <div data-testid="mapping-config-turn-off-modal">
      Are you sure you want to turn off mapping configuration? This will delete all mapping
      configuration rows and revert back this expense field back to a normal list expense field with
      set default value and visibility rules functional.
      <br />
      <br />
    </div>
  </Modal>
);

MappingConfigurationTurnOffModal.propTypes = {
  onClose: PropTypes.func,
  onOk: PropTypes.func,
};

export default MappingConfigurationTurnOffModal;
