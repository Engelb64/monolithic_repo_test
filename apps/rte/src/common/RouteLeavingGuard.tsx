import { useEffect, useState, type FC, type ReactElement } from "react";
import type { Location } from "history";
import { Prompt, useHistory } from "react-router-dom";

type IDialogProps = {
  isVisible: boolean;
  onCancel: () => void;
  onOk: () => void;
};
type IRouteLeavingGuard = {
  renderDialog: (props: IDialogProps) => ReactElement;
  shouldBlockNavigation: () => boolean;
};

export const RouteLeavingGuard: FC<IRouteLeavingGuard> = ({
  shouldBlockNavigation,
  renderDialog,
}): ReactElement => {
  const history = useHistory();

  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [lastLocation, setLastLocation] = useState<Location | null>(null);
  const [confirmedNavigation, setConfirmedNavigation] = useState<boolean>(false);

  const closeModal = () => setModalVisible(false);

  const handleBlockedNavigation = (nextLocation: Location): boolean => {
    if (!confirmedNavigation && shouldBlockNavigation()) {
      setModalVisible(true);
      setLastLocation(nextLocation);
      return false;
    }
    return true;
  };

  const handleConfirmNavigationClick = (): void => {
    setModalVisible(false);
    setConfirmedNavigation(true);
  };

  useEffect(() => {
    if (confirmedNavigation && lastLocation) {
      // Navigate to the previous blocked location with your navigate function
      history.push(lastLocation.pathname);
    }
  }, [confirmedNavigation, lastLocation]);

  return (
    <>
      <Prompt when message={handleBlockedNavigation} />
      {renderDialog &&
        renderDialog({
          isVisible: modalVisible,
          onCancel: handleConfirmNavigationClick,
          onOk: closeModal,
        })}
    </>
  );
};
