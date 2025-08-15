import { useCallback, useState } from "react";
import { useMutation } from "react-apollo";
import { useHistory } from "react-router-dom";

import { Notifier } from "@core/ui-legacy";

import { constructRoute } from "../../../../utils/routes";
import * as Routes from "../../../../utils/routes";
import type {
  IssueReplacementCardResponse,
  ReplaceVirtualModalProps,
  ReplaceVirtualModalStep,
} from "../types";
import { ISSUE_REPLACEMENT_CARD } from "./mutations";
import { ModalStyled } from "./styles";
import useReplaceCooldown from "./useReplaceCooldown";

const ReplaceVirtualModal = ({ onCancel, card, cardholder, onOk }: ReplaceVirtualModalProps) => {
  const history = useHistory();
  const [, startCooldown] = useReplaceCooldown();

  const [issueReplacementCard, { loading, data }] = useMutation<IssueReplacementCardResponse>(
    ISSUE_REPLACEMENT_CARD,
    {
      variables: {
        cardID: card.ID,
        userID: cardholder.ID,
      },
      onError: () => {
        Notifier.notification({
          type: "error",
          message: "Replace card",
          description: `Failed to replace card!`,
        });
      },
      onCompleted: ({ issueReplacementCardRaw: { cardID } }) => {
        startCooldown(cardID);

        setStepState({
          type: "success",
          title: "Card replaced!",
          description:
            "Your card has been replaced. Please note it can take a few seconds before your card is accessible.",
          okText: "Close",
          showCancelButton: false,
        });
      },
    },
  );

  const [stepState, setStepState] = useState<ReplaceVirtualModalStep>({
    type: "prompt",
    title: "Close & replace card",
    description:
      "Lost or stolen? By replacing this card, your current card will be closed and you will receive a new card to use.",
    okText: "Confirm",
    showCancelButton: true,
  });

  const handleClose = useCallback(() => {
    if (loading) {
      return;
    }

    onCancel();
    if (!data) {
      return;
    }

    const newCardID = data.issueReplacementCardRaw.cardID;

    history.replace(constructRoute(Routes.SPEND_CARD_DETAILS, { id: newCardID }));
  }, [data, history, loading, onCancel]);

  const handleOk = useCallback(() => {
    if (stepState.type === "prompt") {
      issueReplacementCard();

      return;
    }

    if (stepState.type === "success") {
      if (onOk) {
        onOk();
      } else {
        handleClose();
      }
    }
  }, [handleClose, issueReplacementCard, onOk, stepState.type]);

  return (
    <ModalStyled
      {...{
        visible: true,
        title: stepState.title,
        onOk: handleOk,
        onCancel: handleClose,
        okText: stepState.okText,
        confirmLoading: loading,
        okButtonProps: {
          type: "primary",
        },
        cancelButtonProps: {
          type: "cancel",
          style: {
            display: !stepState.showCancelButton || loading ? "none" : "unset",
          },
        },
      }}
    >
      {stepState.description}
    </ModalStyled>
  );
};

export default ReplaceVirtualModal;
