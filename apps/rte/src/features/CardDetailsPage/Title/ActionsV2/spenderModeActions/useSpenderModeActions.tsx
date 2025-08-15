import { useCallback, useMemo, useState, type ReactElement } from "react";

import { Button } from "@core/ui";

import type { Cardholder, CardType } from "../../../../../common/types";
import { cardStatusCodesEnums as CARD_STATUS } from "../../../../../utils";
import type { RefetchCard } from "../../../types";
import ReplaceButton from "../../spenderActions/ReplaceButton";
import type { ModalType } from "../../types";
import { SpenderModeModals } from "./SpenderModeModals";

const useSpenderModeActions = (
  card: CardType,
  cardholder: Cardholder,
  refetchCard: RefetchCard,
) => {
  const { isPendingClose, statusCode, cardFormat, isProvisioning, isAdminLocked, ID } = card;
  const [activeModal, setActiveModal] = useState<ModalType | null>(null);

  const handleShowModal = useCallback(
    (modalType: ModalType) => () => {
      setActiveModal(modalType);
    },
    [],
  );

  const handleModalCancel = useCallback(() => {
    setActiveModal(null);
  }, []);

  const handleModalOk = useCallback(() => {
    setActiveModal(null);
    // Old modals do not support async functions because these functions are used in the onCompleted property of mutation
    // eslint-disable-next-line promise/prefer-await-to-then
    refetchCard().catch((e) => window.console.error(e));
  }, [refetchCard]);

  const actions = useMemo(() => {
    const items: ReactElement[] = [];
    const isDisabled = isPendingClose || isAdminLocked || isProvisioning;
    if (
      ![
        CARD_STATUS.IssuedInactive,
        CARD_STATUS.FraudBlocked,
        CARD_STATUS.Inactive,
        CARD_STATUS.Open,
      ].includes(statusCode)
    ) {
      return [];
    }

    if (statusCode === CARD_STATUS.IssuedInactive && cardFormat !== "virtual") {
      items.push(
        <Button
          iconPosition="left"
          iconName="CircleAlert"
          variant="secondary"
          size="large"
          text="Activate card"
          disabled={isDisabled}
          onClick={handleShowModal("activate")}
        />,
      );
    }

    if (statusCode === CARD_STATUS.Inactive) {
      items.push(
        <Button
          text="Unlock card"
          variant="secondary"
          size="large"
          onClick={handleShowModal("unlock")}
          disabled={isDisabled}
        />,
      );
    }

    if ([CARD_STATUS.Open, CARD_STATUS.IssuedInactive].includes(statusCode)) {
      items.push(
        <Button
          text="Lock card"
          variant="destructive"
          size="large"
          onClick={handleShowModal("lock")}
          disabled={isDisabled}
        />,
      );
    }

    if (statusCode !== CARD_STATUS.IssuedInactive) {
      items.push(
        <ReplaceButton
          data-testid="replace-card-button-spender"
          card={card}
          onShowModal={(modalType: ModalType) => setActiveModal(modalType)}
        />,
      );
    }

    return items;
  }, [
    card,
    cardFormat,
    handleShowModal,
    isAdminLocked,
    isPendingClose,
    isProvisioning,
    statusCode,
  ]);

  const Modals = useCallback(
    () => (
      <SpenderModeModals
        activeModal={activeModal}
        onCancel={handleModalCancel}
        onOk={handleModalOk}
        card={card}
        cardholder={cardholder}
      />
    ),
    // Had to remove card/cardholder from deps because it was causing ActivateCardModal reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeModal, ID, cardholder.ID, handleModalCancel, handleModalOk],
  );

  return {
    actions,
    Modals,
  };
};

export default useSpenderModeActions;
