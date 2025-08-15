import { useCallback } from "react";
import { useMutation } from "react-apollo";

import { Button, Modal } from "@core/ui";

import type { CardType } from "../../common/types";
import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import { showErrorToast, showSuccessToast } from "../Toast";

type SpenderLockCardModalProps = {
  card: CardType;
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
};

export const SpenderLockCardModal = ({
  card,
  isOpen,
  onClose,
  onConfirm,
}: SpenderLockCardModalProps) => {
  const { ID } = card;

  const [updateCardStatus, { loading }] = useMutation(SET_CARD_STATUS, {
    onError: () => {
      showErrorToast("Something went wrong. Please try again later");
    },
    onCompleted: () => {
      showSuccessToast("Card locked", "primary-500");
    },
  });

  const handleSave = useCallback(async () => {
    try {
      await updateCardStatus({
        variables: { id: ID, statusCode: cardStatusCodesEnums.Inactive },
      });
      if (onConfirm) onConfirm();
    } catch (e) {
      window.console.error(e);
    } finally {
      onClose();
    }
  }, [updateCardStatus, ID, onConfirm, onClose]);

  return (
    <Modal
      className="min-w-[41.6875rem]"
      open={isOpen}
      closeModal={onClose}
      actionButtons={[
        <Button
          key="Cancel"
          text="Cancel"
          size="large"
          variant="secondary"
          disabled={loading}
          onClick={onClose}
        />,
        <Button
          key="Lock"
          text="Lock"
          size="large"
          variant="destructive"
          isLoading={loading}
          onClick={handleSave}
        />,
      ]}
      title="Do you want to lock this card?"
      subtitle="This card will be locked and not be able to accept any transactions. You can unlock the card at any time."
    />
  );
};
