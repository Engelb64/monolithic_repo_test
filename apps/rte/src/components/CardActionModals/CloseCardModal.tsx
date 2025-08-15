import { useMemo, useState } from "react";
import { useMutation } from "react-apollo";

import { Form } from "@core/ui-legacy";

import ExclamationCircle from "../../assets/imgs/exclamation-circle.svg";
import useAsyncJobs from "../../common/useAsyncJobs";
import { Actions } from "../../features/CardsPage";
import {
  AlertStyled,
  ExclamationCircleImg,
  ModalStyled,
  Title,
  TitleFragmentStyled,
} from "../../features/CardsPage/styledComponents";
import type { UpdateCardModalProps } from "../../features/CardsPage/types";
import { SET_CARD_STATUS, SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { cardStatusCodesEnums } from "../../utils/cards";
import CardInfoSection from "./CardInfoFragment";
import { WarningText } from "./styles";

const CloseCardModal = ({ cards, form, onOk, actionType, ...otherProps }: UpdateCardModalProps) => {
  const isMultiple = actionType === Actions.cardsClose;
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const [buttonLoading, setButtonLoading] = useState(false);
  const [, upsertAsyncJob] = useAsyncJobs();

  const userName = useMemo(
    () =>
      isMultiple ? "" : `${cards[0]?.cardholder?.firstName} ${cards[0]?.cardholder?.lastName}`,
    [cards, isMultiple],
  );

  const [updateCardStatus, { loading, error }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      const successNotification = {
        message: `Card closed`,
        description: `${userName}'s card has been closed.`,
      };
      if (onOk)
        onOk({
          ...successNotification,
          refetchData: true,
        });
    },
  });

  const handleConfirmCloseCard = async () => {
    if (isMultiple) {
      setButtonLoading(true);
      setCardsAsyncJobs({
        variables: { cardsAsyncJobsData: cards, activeJob: true },
      });
      await upsertAsyncJob({
        jobType: ASYNC_JOB.CardsClose,
        variables: {
          input: {
            operationType: "cardsChangeStatus",
            operations: cards.map(({ ID }) =>
              JSON.stringify({ ID, statusCode: cardStatusCodesEnums.Closed }),
            ),
          },
        },
      });
      setButtonLoading(false);
      onOk({
        refetchData: false,
      });
    } else {
      const card = cards[0];
      await updateCardStatus({
        variables: { id: card?.ID, statusCode: "Closed" },
      });
    }
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        okText: "Close",
        onOk: () => handleConfirmCloseCard(),
        okButtonProps: {
          type: "danger-btn",
          loading: loading || buttonLoading,
        },
        cancelButtonProps: { type: "cancel" },
        width: "42rem",
        ...otherProps,
      }}
    >
      <>
        <TitleFragmentStyled>
          <ExclamationCircleImg
            src={ExclamationCircle}
            alt="Exclamation Circle"
            width="18px"
            height="18px"
          />
          <Title>Do you want to close selected cards?</Title>
        </TitleFragmentStyled>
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
          The cards will be permanently removed from the user’s account and this action{" "}
          <WarningText>cannot be undone</WarningText>.
        </p>
        {!isMultiple && <CardInfoSection {...{ card: cards[0]!, userName }} />}
      </>
    </ModalStyled>
  );
};

export default Form.create<UpdateCardModalProps>()(CloseCardModal);
