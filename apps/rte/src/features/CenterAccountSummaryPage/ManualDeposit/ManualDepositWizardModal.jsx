import { PureComponent } from "react";
import PropTypes from "prop-types";

import { Modal, Wizard } from "@core/ui-legacy";

import ManualDepositConfirmation from "./ManualDepositConfirmation";
import ManualDepositForm from "./ManualDepositForm";

class ManualDepositWizardModal extends PureComponent {
  renderWizard = () => {
    const { onCancel, onSuccess } = this.props;
    return (
      <Wizard initialStep={0}>
        {[
          {
            content: <ManualDepositForm onCancel={onCancel} />,
          },
          {
            content: <ManualDepositConfirmation onCancel={onCancel} onSuccess={onSuccess} />,
          },
        ]}
      </Wizard>
    );
  };

  render() {
    return (
      <Modal visible title="One-time deposit" footer={null}>
        {this.renderWizard()}
      </Modal>
    );
  }
}
ManualDepositWizardModal.propTypes = {
  onCancel: PropTypes.func,
  onSuccess: PropTypes.func,
};

export default ManualDepositWizardModal;
