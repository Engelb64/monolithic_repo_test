import { useMemo } from "react";
import { useMutation } from "react-apollo";

import { Form } from "@core/ui-legacy";

import { AlertStyled, ModalStyled } from "../../features/CardsPage/styledComponents";
import type { UpdateCardModalProps } from "../../features/CardsPage/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import CardInfoSection from "./CardInfoFragment";

const LockCardModal = ({ cards, form, onOk, ...otherProps }: UpdateCardModalProps) => {
  const isMultiple = cards.length > 1;

  const userName = useMemo(
    () =>
      isMultiple ? "" : `${cards[0]?.cardholder?.firstName} ${cards[0]?.cardholder?.lastName}`,
    [cards, isMultiple],
  );

  const [updateCardStatus, { loading, error }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      const successNotification = {
        message: `Card locked`,
        description: `${userName}'s card has been locked`,
      };
      if (onOk) onOk(successNotification);
    },
  });

  const handleConfirmLockCard = async () => {
    if (!isMultiple) {
      const card = cards[0];
      await updateCardStatus({
        variables: { id: card?.ID, statusCode: cardStatusCodesEnums.Inactive },
      });
    }
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        okText: "Lock",
        title: "Lock card?",
        onOk: () => handleConfirmLockCard(),
        okButtonProps: { type: "primary", loading },
        cancelButtonProps: { type: "cancel" },
        width: "42rem",
        ...otherProps,
      }}
    >
      <>
        {error && (
          <AlertStyled
            {...{
              message: "Oops! Something went wrong. Please try again.",
              type: "error",
              showIcon: true,
            }}
          />
        )}
        <p>
          The card cannot be used when it is locked and this includes any subscriptions linked to
          this card. You can unlock the card at anytime.
        </p>
        {!isMultiple && <CardInfoSection {...{ card: cards[0]!, userName }} />}
      </>
    </ModalStyled>
  );
};

export default Form.create<UpdateCardModalProps>()(LockCardModal);
