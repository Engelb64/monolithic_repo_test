import { useCallback, useState } from "react";
import { identity } from "lodash";
import { useMutation } from "react-apollo";
import { useHistory } from "react-router-dom";

import { FormattedNumber, Notifier } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import useCardName from "../../../../common/useCardName";
import CardPreviewWrapper from "../../../../components/CardPreview/CardPreviewWrapper";
import * as Routes from "../../../../utils/routes";
import { constructRoute } from "../../../../utils/routes";
import { getAddressFirstLineText, getAddressSecondLineText } from "../../utils";
import type {
  IssueReplacementCardResponse,
  ReplacePhysicalModalProps,
  ReplacePhysicalModalStep,
} from "../types";
import { ISSUE_REPLACEMENT_CARD } from "./mutations";
import {
  CardOverviewContainer,
  Field,
  FieldLabel,
  FieldsContainer,
  FieldValue,
  ModalStyled,
} from "./styles";
import useReplaceCooldown from "./useReplaceCooldown";

const ReplacePhysicalModal = ({ card, cardholder, onCancel, onOk }: ReplacePhysicalModalProps) => {
  const history = useHistory();
  const [, startCooldown] = useReplaceCooldown();
  const cardName = useCardName(card, cardholder);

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
          title: "Your new card is on the way!",
          description:
            "Please remember to activate your card when you receive it to begin making transactions.",
          okText: "Close",
          showCancelButton: false,
        });
      },
    },
  );

  const [stepState, setStepState] = useState<ReplacePhysicalModalStep>({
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
      setStepState({
        type: "review",
        title: "Review address",
        description:
          "Please check to make sure the following information is correct. Your replacement card will be shipped in 3 to 4 business days.",
        okText: "Confirm",
        showCancelButton: true,
      });

      return;
    }

    if (stepState.type === "review") {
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
        bodyFullWidth: stepState.type === "review",
      }}
    >
      {stepState.description}
      {stepState.type === "review" && (
        <CardOverviewContainer>
          <CardPreviewWrapper
            {...{
              card,
              amountKind: "limit",
              fullName: cardName,
              showStatus: false,
              amountDescription: "LIMIT",
              showAmountDecimals: false,
            }}
          />
          <FieldsContainer>
            <Field>
              <FieldLabel>Card limit</FieldLabel>
              <FieldValue {...{ bold: true }}>
                <FormattedNumber
                  {...{
                    value: convertToDollars(card.limit),
                    transform: identity,
                    decimalPrecision: 0,
                  }}
                />{" "}
                monthly
              </FieldValue>
            </Field>
            <Field>
              <FieldLabel>Address</FieldLabel>
              <FieldValue>{getAddressFirstLineText(cardholder)}</FieldValue>
              <FieldValue>{getAddressSecondLineText(cardholder)}</FieldValue>
            </Field>
          </FieldsContainer>
        </CardOverviewContainer>
      )}
    </ModalStyled>
  );
};

export default ReplacePhysicalModal;
