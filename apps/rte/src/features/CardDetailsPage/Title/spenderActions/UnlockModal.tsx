import { useCallback } from "react";
import { useMutation } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import { cardStatusCodesEnums as CARD_STATUS } from "../../../../utils";
import type { UnlockModalProps } from "../types";
import { UPDATE_CARD_STATUS } from "./mutations";
import { ModalStyled } from "./styles";

const UnlockModal = ({ onCancel, onOk, card }: UnlockModalProps) => {
  const [unlockCard, { loading }] = useMutation(UPDATE_CARD_STATUS, {
    variables: {
      ID: card.ID,
      status: CARD_STATUS.Open,
    },
    onError: (error) => {
      Notifier.notification({
        type: "error",
        message: "Unlock card",
        description: `Failed to unlock card! ${
          error.graphQLErrors.find((e) => !!e.message)?.message
        }`,
      });
    },
    onCompleted: () => {
      onOk();
    },
  });

  const handleOk = useCallback(() => {
    unlockCard();
  }, [unlockCard]);

  const handleCancel = useCallback(() => {
    if (loading) {
      return;
    }

    onCancel();
  }, [loading, onCancel]);

  return (
    <ModalStyled
      {...{
        visible: true,
        title: "Unlock card?",
        onOk: handleOk,
        onCancel: handleCancel,
        okText: "Confirm",
        confirmLoading: loading,
        okButtonProps: {
          type: "primary",
          title: "Confirm",
        },
        cancelButtonProps: {
          type: "cancel",
          style: {
            display: loading ? "none" : "unset",
          },
        },
      }}
    >
      This card will be unlocked and will accept transactions. You can lock the card at anytime.
    </ModalStyled>
  );
};

export default UnlockModal;
