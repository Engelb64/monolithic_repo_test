import { useMemo, useState } from "react";
import gql from "graphql-tag";
import { useMutation } from "react-apollo";

import { Form, Input } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import useAsyncJobs from "../../common/useAsyncJobs";
import { Actions } from "../../features/CardsPage";
import { AlertStyled, FormStyled, ModalStyled } from "../../features/CardsPage/styledComponents";
import type { UpdateCardModalProps } from "../../features/CardsPage/types";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { validateCardLimitInput } from "../../utils/cards";
import CardInfoSection from "./CardInfoFragment";

const UPDATE_CARD_LIMIT = gql`
  mutation updateCardLimit($id: ID!, $limit: Int!) {
    updateCardLimit(id: $id, limit: $limit) {
      ID
      limit
    }
  }
`;

const UpdateCardLimitModal = ({
  cards,
  form,
  onOk,
  actionType,
  ...otherProps
}: UpdateCardModalProps) => {
  const isMultiple = actionType === Actions.cardsLimitChange;
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const [buttonLoading, setButtonLoading] = useState(false);
  const [, upsertAsyncJob] = useAsyncJobs();

  const userName = useMemo(
    () =>
      isMultiple ? "" : `${cards[0]?.cardholder?.firstName} ${cards[0]?.cardholder?.lastName}`,
    [cards, isMultiple],
  );

  const [updateCardLimit, { loading, error }] = useMutation(UPDATE_CARD_LIMIT, {
    awaitRefetchQueries: false,
    onCompleted: () => {
      const successNotification = {
        message: `Card limit changed`,
        description: `${userName}’s card limit has been changed successfully`,
      };
      if (onOk) onOk({ ...successNotification, refetchData: true });
    },
  });

  const handleUpdateCardLimit = () => {
    form.validateFields(async (err, values) => {
      if (err) {
        return;
      }
      const { limit } = values;
      if (isMultiple) {
        setButtonLoading(true);
        setCardsAsyncJobs({
          variables: { cardsAsyncJobsData: cards, activeJob: true },
        });
        await upsertAsyncJob({
          jobType: ASYNC_JOB.CardsLimitChange,
          variables: {
            input: {
              operationType: "cardsLimitChange",
              operations: cards.map(({ ID }) =>
                JSON.stringify({ ID, limit: convertToPennies(limit) }),
              ),
            },
          },
        });
        setButtonLoading(false);
        onOk({ refetchData: false });
      } else if (!isMultiple) {
        const card = cards[0];
        updateCardLimit({
          variables: { id: card?.ID, limit: convertToPennies(limit) },
        });
      }
    });
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        title: "Adjust card limit",
        okText: "Set limit",
        onOk: () => handleUpdateCardLimit(),
        okButtonProps: { type: "primary", loading: loading || buttonLoading },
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
          {isMultiple
            ? "Enter a new limit for the selected cards."
            : "Enter the new card limit for the user."}
        </p>
        {!isMultiple && <CardInfoSection {...{ card: cards[0]!, userName }} />}
        <FormStyled hideRequiredMark>
          <Form.Field
            as={Input}
            options={{
              id: "limit",
              rules: [
                {
                  validator: validateCardLimitInput,
                },
              ],
            }}
            item={{
              label: "Card limit",
              form,
            }}
            element={{
              size: "large",
              width: "12rem !important",
              suffix: "$",
            }}
          />
        </FormStyled>
      </>
    </ModalStyled>
  );
};

export default Form.create<UpdateCardModalProps>()(UpdateCardLimitModal);
