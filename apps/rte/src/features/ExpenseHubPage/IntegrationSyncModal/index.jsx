import { useContext, useState } from "react";
import PropTypes from "prop-types";
import { useHistory } from "react-router-dom";

import { Modal, Wizard } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import featureFlags from "../../../utils/featureFlags";
import { constructRoute, INTEGRATIONS_SETUP } from "../../../utils/routes";
import IntegrationSyncForm from "./IntegrationSyncForm";
import IntegrationSyncReview from "./IntegrationSyncReview";

const UNCONFIGURED = -1;
const FORM_STEP = 0;
const REVIEW_STEP = 1;

const renderConfigurationMessage = (shortName) => (
  <p>
    Configurations must be completed before you can sync to {shortName}. Click “Go to Settings” to
    complete configuration.
  </p>
);

const renderTitle = (step, shortName) => {
  switch (step) {
    case UNCONFIGURED:
      return `Cannot sync to ${shortName}`;
    case FORM_STEP:
      return `Sync with ${shortName}`;
    case REVIEW_STEP:
      return "Review";
    default:
      return null;
  }
};

const ExpenseExportModal = ({ onClose, isConfigured, erpConnector, erpType }) => {
  const history = useHistory();
  const firstStep = isConfigured ? FORM_STEP : UNCONFIGURED;
  const [step, setStep] = useState(firstStep);
  const { toggles } = useContext(AuthUserContext);

  const netsuitePostingDateEnabled = userHasFeatures(toggles, [
    featureFlags.ERP_NETSUITE_POSTING_DATE,
  ]);

  const hidePostingDate = !netsuitePostingDateEnabled && erpType === ERP_TYPE_CODE.netsuite;
  const handleOnStepChanged = (val) => {
    setStep(val);
  };

  // If Modal gets footer={null} then it will clear out the default footer buttons.
  // To keep the default footer buttons, pass undefined.
  const footer = firstStep === UNCONFIGURED ? undefined : null;
  const navigateToConfiguration = () => {
    const integrationsSetup = constructRoute(INTEGRATIONS_SETUP, { erpType });
    history.push(integrationsSetup);
  };

  return (
    <Modal
      visible
      title={renderTitle(step, erpConnector.shortName)}
      footer={footer}
      okButtonProps={{
        type: "primary",
      }}
      okText="Go to Settings"
      onOk={navigateToConfiguration}
      onCancel={onClose}
    >
      {isConfigured ? (
        <Wizard initialStep={0} onStepChanged={handleOnStepChanged}>
          {[
            {
              content: (
                <IntegrationSyncForm
                  hidePostingDate={hidePostingDate}
                  onClose={onClose}
                  erpType={erpConnector.type}
                />
              ),
            },
            {
              content: (
                <IntegrationSyncReview
                  hidePostingDate={hidePostingDate}
                  erpType={erpConnector.type}
                  erpName={erpConnector.shortName}
                  onClose={onClose}
                />
              ),
            },
          ]}
        </Wizard>
      ) : (
        renderConfigurationMessage(erpConnector.shortName)
      )}
    </Modal>
  );
};

ExpenseExportModal.propTypes = {
  onClose: PropTypes.func,
  erpType: PropTypes.string,
  isConfigured: PropTypes.bool,
  erpConnector: PropTypes.object,
};

export default ExpenseExportModal;
