import PropTypes from "prop-types";

import { Modal, Wizard } from "@core/ui-legacy";

import AutoDepositConfirmation from "./AutoDepositConfirmation";
import AutoDepositForm from "./AutoDepositForm";

const AutoDepositWizardModal = ({ data, onCancel, onSuccess }) => {
  const renderWizard = () => (
    <Wizard initialStep={0} data={data}>
      {[
        {
          content: (
            <AutoDepositForm newAutoDeposit={!data} onSuccess={onSuccess} onCancel={onCancel} />
          ),
        },
        {
          content: (
            <AutoDepositConfirmation
              newAutoDeposit={!data}
              onCancel={onCancel}
              onSuccess={onSuccess}
            />
          ),
        },
      ]}
    </Wizard>
  );

  return (
    <Modal visible title="Auto-deposit setup" footer={null}>
      {renderWizard()}
    </Modal>
  );
};
AutoDepositWizardModal.propTypes = {
  data: PropTypes.object,
  onCancel: PropTypes.func,
  onSuccess: PropTypes.func,
};

export default AutoDepositWizardModal;
