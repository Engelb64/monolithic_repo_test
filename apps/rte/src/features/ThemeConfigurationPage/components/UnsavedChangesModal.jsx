import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Prompt } from "react-router-dom";

import { Button, Modal } from "@core/ui-legacy";

/**
 * Confirm Changes Modal
 * @param {object} props
 * @param {object} props.history - react-router-dom history
 * @param {boolean} props.hasChanged - has the form changed
 * @param {boolean} props.show - should show the modal
 * @param {function(boolean):void} props.setShow - set should show the modal
 * @param {function():void} props.onSave - save handler
 * @returns {React.ReactNode}
 */
export const ConfirmChangesModal = ({ hasChanged, show, setShow, history, onSave }) => {
  const [lastLocation, setLastLocation] = useState(null);
  const [isNavigationUnblocked, setIsNavigationUnblocked] = useState(false);
  useEffect(() => {
    if (isNavigationUnblocked && lastLocation) {
      history.replace(lastLocation.pathname);
    }
  }, [isNavigationUnblocked, history, lastLocation]);

  const handleUnblockNavigation = useCallback(() => {
    setIsNavigationUnblocked(true);
    setShow(false);
  }, [setShow]);

  const handleBlockNavigation = useCallback(
    (nextLocation) => {
      if (!isNavigationUnblocked) {
        setShow(true);
        setLastLocation(nextLocation);
        return false;
      }
      return true;
    },
    [isNavigationUnblocked, setShow],
  );

  const handleCancel = useCallback(() => {
    setShow(false);
  }, [setShow]);

  return (
    <>
      <Prompt when={hasChanged} message={handleBlockNavigation} />
      <Modal
        visible={show}
        width="35rem"
        title="Unsaved changes"
        footer={
          <>
            <Button type="primary" onClick={onSave}>
              Save
            </Button>
            <Button type="secondary" onClick={handleUnblockNavigation}>
              Discard Changes
            </Button>
            <Button type="secondary" onClick={handleCancel}>
              Cancel
            </Button>
          </>
        }
      >
        Unsaved Changes. Do you want to save these changes?
      </Modal>
    </>
  );
};

ConfirmChangesModal.propTypes = {
  show: PropTypes.bool.isRequired,
  setShow: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  hasChanged: PropTypes.bool.isRequired,
  history: PropTypes.object,
};
