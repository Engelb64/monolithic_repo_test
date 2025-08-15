import type React from "react";
import { useCallback, useEffect, useState } from "react";
import type { History } from "history";
import { Prompt } from "react-router-dom";

import { Button, Modal } from "@core/ui-legacy";

type UnsavedChangesModalProps = {
  hasChanged: boolean;
  history: History;
  onSave: () => void;
  setShow: React.Dispatch<React.SetStateAction<boolean>>;
  show: boolean;
};

type LastLocation = {
  pathname: string;
};

export const UnsavedChangesModal = ({
  hasChanged,
  show,
  setShow,
  history,
  onSave,
}: UnsavedChangesModalProps) => {
  const [lastLocation, setLastLocation] = useState<LastLocation | null>(null);
  const [isNavigationUnblocked, setIsNavigationUnblocked] = useState(false);
  useEffect(() => {
    if (isNavigationUnblocked && lastLocation) {
      history.replace(lastLocation?.pathname);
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
        title="Are you sure you want to leave this page?"
        footer={
          <>
            <Button type="quaternary" onClick={handleCancel}>
              Cancel
            </Button>
            <Button type="danger-btn" onClick={handleUnblockNavigation}>
              Discard Changes
            </Button>
          </>
        }
      >
        You have unsaved changes.
      </Modal>
    </>
  );
};
