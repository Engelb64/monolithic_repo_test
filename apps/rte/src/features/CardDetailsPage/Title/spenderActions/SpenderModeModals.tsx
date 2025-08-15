import { useCallback } from "react";

import ActivateCardDialog from "../../../../components/ActivateCardDialog";
import type { ModalsContainerProps } from "../types";
import LockModal from "./LockModal";
import ReplacePhysicalModal from "./ReplacePhysicalModal";
import ReplaceVirtualModal from "./ReplaceVirtualModal";
import UnlockModal from "./UnlockModal";

const SpenderModeModals = ({
  activeModal,
  onCancel,
  onOk,
  card,
  cardholder,
}: ModalsContainerProps) => {
  const handleSetIsActivateCardDialogOpen = useCallback(
    (open: boolean) => {
      if (!open) {
        onCancel();
      }
    },
    [onCancel],
  );

  return (
    <>
      {activeModal === "lock" && <LockModal {...{ onCancel, onOk, card }} />}
      {activeModal === "unlock" && <UnlockModal {...{ onCancel, onOk, card }} />}
      {activeModal === "replace" && card.cardFormat === "physical" && (
        <ReplacePhysicalModal {...{ onCancel, onOk, card, cardholder }} />
      )}
      {activeModal === "replace" && card.cardFormat === "virtual" && (
        <ReplaceVirtualModal {...{ onCancel, onOk, card, cardholder }} />
      )}
      {activeModal === "activate" && (
        <ActivateCardDialog
          {...{
            userID: cardholder.ID,
            phone: cardholder.phone,
            fraudEnrolled: cardholder.fraudEnrolled,
            cardsToActivate: [card],
            isModalOpen: true,
            setIsModalOpen: handleSetIsActivateCardDialogOpen,
            handleSuccessful: onOk,
          }}
        />
      )}
    </>
  );
};

export default SpenderModeModals;
