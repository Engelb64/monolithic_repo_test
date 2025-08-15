import { useMutation } from "react-apollo";

import { Form } from "@core/ui-legacy";

import ExclamationCircle from "../../assets/imgs/exclamation-circle.svg?react";
import {
  AlertStyled,
  ModalStyled,
  Title,
  TitleFragmentStyled,
} from "../../features/CardsPage/styledComponents";
import type { DeleteCardModalProps } from "../../features/CardsPage/types";
import { DELETE_CARD_APPROVAL_REQUEST } from "../../services/graphql/mutations";

const DeleteCardRequestModal = ({ cards, onOk, ...otherProps }: DeleteCardModalProps) => {
  const userName = cards[0]?.requestedFor.name;

  const [deleteCardRequest, { loading, error }] = useMutation(DELETE_CARD_APPROVAL_REQUEST, {
    onCompleted: () => {
      const successNotification = {
        message: `Card request deleted`,
        description: `${userName}'s card request has been deleted.`,
      };
      if (onOk)
        onOk({
          ...successNotification,
          refetchData: true,
        });
    },
  });

  const handleConfirmDeleteCard = async () => {
    const card = cards[0];
    await deleteCardRequest({
      variables: { cardRequestID: card?.ID },
    });
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        okText: "Delete",
        onOk: () => handleConfirmDeleteCard(),
        okButtonProps: {
          type: "danger-btn",
          loading,
        },
        cancelButtonProps: { type: "cancel" },
        width: "42rem",
        ...otherProps,
      }}
    >
      <>
        <TitleFragmentStyled>
          <ExclamationCircle width="18px" height="18px" style={{ marginRight: "0.5rem" }} />
          <Title>Do you want to delete this request?</Title>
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
        <p>This card request will be canceled. You can submit another one at any time.</p>
      </>
    </ModalStyled>
  );
};

export default Form.create<DeleteCardModalProps>()(DeleteCardRequestModal);
