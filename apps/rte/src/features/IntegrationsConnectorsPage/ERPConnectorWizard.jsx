import { useRef } from "react";
import PropTypes from "prop-types";

import { Wizard } from "@core/ui-legacy";

import ERPConnectorForCenterModal from "./ERPConnectorForCenterModal";
import ERPConnectorModal from "./ERPConnectorModal";

const ERPConnectorWizard = ({ existingConnector, connector, onClose, isUpdate }) => {
  const wizRef = useRef(null);

  return (
    <Wizard ref={wizRef} initialStep={1}>
      {[
        {
          content: (
            <ERPConnectorForCenterModal
              existingConnector={existingConnector}
              connector={connector}
              onClose={(success) => {
                if (success) {
                  wizRef.current.nextStep({});
                } else {
                  onClose(false);
                }
              }}
              isUpdate={isUpdate}
            />
          ),
        },
        {
          content: (
            <ERPConnectorModal
              existingConnector={existingConnector}
              connector={connector}
              onClose={onClose}
              isUpdate={isUpdate}
            />
          ),
        },
      ]}
    </Wizard>
  );
};

ERPConnectorWizard.propTypes = {
  existingConnector: PropTypes.object,
  connector: PropTypes.object,
  onClose: PropTypes.func,
  isUpdate: PropTypes.bool,
};

export default ERPConnectorWizard;
