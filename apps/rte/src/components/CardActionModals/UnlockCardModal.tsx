import { useMemo } from "react";
import { useMutation } from "react-apollo";

import { Form } from "@core/ui-legacy";

import { AlertStyled, ModalStyled } from "../../features/CardsPage/styledComponents";
import type { UpdateCardModalProps } from "../../features/CardsPage/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import CardInfoSection from "./CardInfoFragment";

const UnlockCardModal = ({ cards, form, onOk, ...otherProps }: UpdateCardModalProps) => {
  const isMultiple = cards.length > 1;

  const userName = useMemo(
    () =>
      isMultiple ? "" : `${cards[0]?.cardholder?.firstName} ${cards[0]?.cardholder?.lastName}`,
    [cards, isMultiple],
  );

  const [updateCardStatus, { loading, error }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      const successNotification = {
        message: `Card unlocked`,
        description: `${userName}'s card has been unlocked`,
      };
      if (onOk) onOk(successNotification);
    },
  });

  const handleConfirmUnlockCard = async () => {
    if (!isMultiple) {
      const card = cards[0];
      await updateCardStatus({
        variables: { id: card?.ID, statusCode: cardStatusCodesEnums.Open },
      });
    }
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        okText: "Unlock",
        title: "Unlock card?",
        onOk: () => handleConfirmUnlockCard(),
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
          The card will be active again and users will be able to make purchases. You can lock the
          card again at anytime.
        </p>
        {!isMultiple && <CardInfoSection {...{ card: cards[0]!, userName }} />}
      </>
    </ModalStyled>
  );
};

export default Form.create<UpdateCardModalProps>()(UnlockCardModal);
