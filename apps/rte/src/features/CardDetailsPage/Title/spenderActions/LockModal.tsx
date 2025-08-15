import { useCallback } from "react";
import { useMutation } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import { cardStatusCodesEnums as CARD_STATUS } from "../../../../utils";
import type { LockModalProps } from "../types";
import { UPDATE_CARD_STATUS } from "./mutations";
import { ModalStyled } from "./styles";

const LockModal = ({ onCancel, onOk, card }: LockModalProps) => {
  const [lockCard, { loading }] = useMutation(UPDATE_CARD_STATUS, {
    variables: {
      ID: card.ID,
      status: CARD_STATUS.Inactive,
    },
    onError: (error) => {
      Notifier.notification({
        type: "error",
        message: "Lock card",
        description: `Failed to lock card! ${
          error.graphQLErrors.find((e) => !!e.message)?.message
        }`,
      });
    },
    onCompleted: () => {
      onOk();
    },
  });

  const handleOk = useCallback(() => {
    lockCard();
  }, [lockCard]);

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
        title: "Lock card",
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
      This card will be locked and not be able to accept any transactions. You can unlock the card
      at anytime.
    </ModalStyled>
  );
};

export default LockModal;
