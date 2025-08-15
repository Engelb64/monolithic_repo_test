import type { Cardholder, CardType } from "../../../../common/types";
import { SpenderLockCardModal } from "../../../../components/CardModalsV2/SpenderLockCardModal";
import ReplacePhysicalModal from "../../../CardDetailsPage/Title/spenderActions/ReplacePhysicalModal";
import ReplaceVirtualModal from "../../../CardDetailsPage/Title/spenderActions/ReplaceVirtualModal";
import UnlockModal from "../../../CardDetailsPage/Title/spenderActions/UnlockModal";
import type { ActionModalsType } from "../../types";

type ActionModalsProps = {
  activeModal: ActionModalsType | undefined;
  card: CardType;
  cardholder: Cardholder;
  onCancel: () => void;
  onOk: () => void;
};

export const ActionModals = ({
  activeModal,
  onCancel,
  onOk,
  card,
  cardholder,
}: ActionModalsProps) => {
  const ReplaceModal = card.cardFormat === "physical" ? ReplacePhysicalModal : ReplaceVirtualModal;

  return (
    <>
      {activeModal === "lock" && (
        <SpenderLockCardModal isOpen card={card} onClose={onCancel} onConfirm={onOk} />
      )}
      {activeModal === "unlock" && <UnlockModal card={card} onCancel={onCancel} onOk={onOk} />}
      {activeModal === "replace" && (
        <ReplaceModal onCancel={onCancel} onOk={onOk} card={card} cardholder={cardholder} />
      )}
    </>
  );
};

export default ActionModals;
