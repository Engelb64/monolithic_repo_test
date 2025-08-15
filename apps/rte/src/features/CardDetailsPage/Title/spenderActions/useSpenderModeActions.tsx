import { useCallback, useMemo, useState } from "react";

import Colors from "@core/ui-legacy/themes/colors";

import type { Cardholder, CardType } from "../../../../common/types";
import { cardStatusCodesEnums as CARD_STATUS } from "../../../../utils";
import type { RefetchCard } from "../../types";
import type { ModalType } from "../types";
import ReplaceButton from "./ReplaceButton";
import SpenderModeModals from "./SpenderModeModals";
import { SpenderCardActionButton } from "./styles";

const useSpenderModeActions = (
  card: CardType,
  cardholder: Cardholder,
  refetchCard: RefetchCard,
) => {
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
    refetchCard();
  }, [refetchCard]);

  const lockUnlockButton = useMemo(() => {
    if (card.statusCode === CARD_STATUS.Inactive) {
      return (
        <SpenderCardActionButton
          data-testid="unlock-card-button-spender"
          {...{
            type: "deny",
            onClick: handleShowModal("unlock"),
            disabled: card.isProvisioning,
            disabledColor: Colors.danger_red,
          }}
        >
          Unlock card
        </SpenderCardActionButton>
      );
    }

    return (
      <SpenderCardActionButton
        data-testid="lock-card-button-spender"
        {...{
          type: "deny",
          onClick: handleShowModal("lock"),
          disabled: card.isProvisioning || card.statusCode === CARD_STATUS.FraudBlocked,
          disabledColor: Colors.danger_red,
        }}
      >
        Lock card
      </SpenderCardActionButton>
    );
  }, [card.isProvisioning, card.statusCode, handleShowModal]);

  const actions = useMemo(() => {
    if (
      ![
        CARD_STATUS.IssuedInactive,
        CARD_STATUS.FraudBlocked,
        CARD_STATUS.Inactive,
        CARD_STATUS.Open,
      ].includes(card.statusCode)
    ) {
      return [];
    }

    if (card.statusCode === CARD_STATUS.IssuedInactive && card.cardFormat !== "virtual") {
      return [
        <SpenderCardActionButton
          {...{
            type: "primary",
            onClick: handleShowModal("activate"),
            disabled: card.isProvisioning,
            disabledColor: Colors.white,
            disabledBackground: Colors.primary,
          }}
        >
          Activate
        </SpenderCardActionButton>,
      ];
    }

    return [
      lockUnlockButton,
      <ReplaceButton
        data-testid="replace-card-button-spender"
        {...{ card, onShowModal: setActiveModal, key: card.ID }}
      />,
    ];
  }, [card, handleShowModal, lockUnlockButton]);

  const Modals = useCallback(
    () => (
      <SpenderModeModals
        {...{
          activeModal,
          onCancel: handleModalCancel,
          onOk: handleModalOk,
          card,
          cardholder,
        }}
      />
    ),
    // Had to remove card/cardholder from deps because it was causing ActivateCardModal reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeModal, card.ID, cardholder.ID, handleModalCancel, handleModalOk],
  );

  return {
    actions,
    Modals,
  };
};

export default useSpenderModeActions;
