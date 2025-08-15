import { useCallback } from "react";

import ActivateCardDialog from "../../../../../components/ActivateCardDialog";
import { SpenderLockCardModal } from "../../../../../components/CardModalsV2/SpenderLockCardModal";
import { showSuccessToast } from "../../../../../components/Toast";
import ReplacePhysicalModal from "../../spenderActions/ReplacePhysicalModal";
import ReplaceVirtualModal from "../../spenderActions/ReplaceVirtualModal";
import UnlockModal from "../../spenderActions/UnlockModal";
import type { ModalsContainerProps } from "../../types";

export const SpenderModeModals = ({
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

  const handleOkWithToast = useCallback(
    (text: string) => () => {
      onOk();
      showSuccessToast(text, "primary-500");
    },
    [onOk],
  );

  const ReplaceModal = card.cardFormat === "physical" ? ReplacePhysicalModal : ReplaceVirtualModal;

  return (
    <>
      {activeModal === "lock" && (
        <SpenderLockCardModal isOpen card={card} onClose={onCancel} onConfirm={onOk} />
      )}
      {activeModal === "unlock" && (
        <UnlockModal card={card} onCancel={onCancel} onOk={handleOkWithToast("Card unlocked")} />
      )}
      {activeModal === "replace" && (
        <ReplaceModal onCancel={onCancel} onOk={onOk} card={card} cardholder={cardholder} />
      )}
      {activeModal === "activate" && (
        <ActivateCardDialog
          userID={cardholder.ID}
          phone={cardholder.phone}
          fraudEnrolled={cardholder.fraudEnrolled}
          cardsToActivate={[card]}
          isModalOpen
          setIsModalOpen={handleSetIsActivateCardDialogOpen}
          handleSuccessful={onOk}
        />
      )}
    </>
  );
};

export default SpenderModeModals;
