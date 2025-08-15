import { useCallback, useMemo } from "react";
import { useHistory } from "react-router-dom";

import { Notifier } from "@core/ui-legacy";

import CloseAndReplaceModal from "../../../../components/CardActionModals/CloseAndReplaceModal";
import CloseCardModal from "../../../../components/CardActionModals/CloseCardModal";
import LockCardModal from "../../../../components/CardActionModals/LockCardModal";
import UnlockCardModal from "../../../../components/CardActionModals/UnlockCardModal";
import UpdateCardLimitModal from "../../../../components/CardActionModals/UpdateCardLimitModal";
import * as Routes from "../../../../utils/routes";
import { constructRoute } from "../../../../utils/routes";
import type { OnCompleteProps, OnReplaceCardCompleteProps } from "../../../CardsPage/types";
import type { ModalsContainerProps } from "../types";

const AdminModeModals = ({
  activeModal,
  onOk,
  onCancel,
  card,
  cardholder,
  isUserDetailsPage,
}: ModalsContainerProps) => {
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

  const handleOk = useCallback(
    (notification?: OnCompleteProps) => {
      onOk();

      if (notification?.message && notification.description) {
        Notifier.notification({
          type: "success",
          message: notification.message,
          description: notification.description,
        });
      }
    },
    [onOk],
  );

  const handleCloseCardSuccess = useCallback(() => {
    if (isUserDetailsPage) {
      onOk();
    } else {
      onCancel();
      history.replace(Routes.CARDS);
    }
    Notifier.notification({
      type: "success",
      message: "Card closed",
      description: "The card has been closed successfully",
    });
  }, [isUserDetailsPage, onCancel, history, onOk]);

  const handleReplaceCardSuccess = useCallback(
    ({ newCardID }: OnReplaceCardCompleteProps) => {
      if (isUserDetailsPage) {
        onOk();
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
        <UpdateCardLimitModal
          {...{
            cards: cardWithCardholderAsArray,
            onOk: handleOk,
            onCancel,
          }}
        />
      )}
      {activeModal === "lock" && (
        <LockCardModal
          {...{
            cards: cardWithCardholderAsArray,
            onOk: handleOk,
            onCancel,
          }}
        />
      )}
      {activeModal === "unlock" && (
        <UnlockCardModal
          {...{
            cards: cardWithCardholderAsArray,
            onOk: handleOk,
            onCancel,
          }}
        />
      )}
      {activeModal === "close" && (
        <CloseCardModal
          {...{
            cards: cardWithCardholderAsArray,
            onOk: handleCloseCardSuccess,
            onCancel,
          }}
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
