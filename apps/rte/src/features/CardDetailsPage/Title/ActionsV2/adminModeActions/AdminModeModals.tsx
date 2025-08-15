import { useCallback, useMemo } from "react";
import { useHistory } from "react-router-dom";

import { Notifier } from "@core/ui-legacy";

import type { Cardholder, CardType } from "../../../../../common/types";
import { AdjustLimitSidebar } from "../../../../../components/AdjustLimitSidebar";
import CloseAndReplaceModal from "../../../../../components/CardActionModals/CloseAndReplaceModal";
import { CardControlsSidebar } from "../../../../../components/CardControlsSidebar";
import { CloseCardModal } from "../../../../../components/CardModalsV2/CloseCardModal";
import { LockCardModal } from "../../../../../components/CardModalsV2/LockCardModal";
import { UnlockCardModal } from "../../../../../components/CardModalsV2/UnlockCardModal";
import * as Routes from "../../../../../utils/routes";
import { constructRoute } from "../../../../../utils/routes";
import type { OnReplaceCardCompleteProps } from "../../../../CardsPage/types";
import type { ModalType } from "../../types";

type AdminModeModalsProps = {
  activeModal: ModalType | null;
  card: CardType;
  cardholder: Cardholder;
  onCancel: () => void;
  onOk: () => Promise<void>;
  isUserDetailsPage?: boolean;
};

const AdminModeModals = ({
  activeModal,
  onOk,
  onCancel,
  card,
  cardholder,
  isUserDetailsPage,
}: AdminModeModalsProps) => {
  const history = useHistory();

  const cardWithCardholderAsArray = useMemo(
    () => [
      {
        ...card,
        cardholder,
      },
    ],
    [card, cardholder],
  );

  const handleCloseCardSuccess = useCallback(async () => {
    if (isUserDetailsPage) {
      await onOk();
    } else {
      onCancel();
      history.replace(Routes.CARDS);
    }
  }, [isUserDetailsPage, onCancel, history, onOk]);

  const handleReplaceCardSuccess = useCallback(
    ({ newCardID }: OnReplaceCardCompleteProps) => {
      if (isUserDetailsPage) {
        // Old modals do not support async functions because these functions are used in the onCompleted property of mutation
        // eslint-disable-next-line promise/prefer-await-to-then
        onOk().catch((e) => {
          window.console.error(e);
        });
      } else {
        onCancel();
        history.replace(constructRoute(Routes.ADMIN_CARD_DETAILS, { id: newCardID }));
      }

      Notifier.notification({
        type: "success",
        message: "Card successfully replaced",
        description: "Your cardholder will be sent a notification about their new card.",
      });
    },
    [isUserDetailsPage, onCancel, history, onOk],
  );

  return (
    <>
      {activeModal === "adjust-limit" && (
        <AdjustLimitSidebar open selectedCards={card} onConfirm={onOk} onClose={onCancel} />
      )}
      {activeModal === "edit-card" && (
        <CardControlsSidebar
          open
          card={card}
          cardholder={cardholder}
          onConfirm={onOk}
          onClose={onCancel}
        />
      )}
      {activeModal === "lock" && (
        <LockCardModal
          card={card}
          cardholder={cardholder}
          isOpen
          onClose={onCancel}
          onConfirm={onOk}
        />
      )}
      {activeModal === "unlock" && (
        <UnlockCardModal
          card={card}
          cardholder={cardholder}
          isOpen
          onClose={onCancel}
          onConfirm={onOk}
        />
      )}
      {activeModal === "close" && (
        <CloseCardModal
          card={card}
          cardholder={cardholder}
          isOpen
          onClose={onCancel}
          onConfirm={handleCloseCardSuccess}
        />
      )}
      {activeModal === "replace" && (
        <CloseAndReplaceModal
          {...{
            cards: cardWithCardholderAsArray,
            onOk: handleReplaceCardSuccess,
            onCancel,
          }}
        />
      )}
    </>
  );
};

export default AdminModeModals;
