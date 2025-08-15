import { useCallback, useState } from "react";
import { useMutation } from "react-apollo";

import { Button, Modal } from "@core/ui";

import type { CardType } from "../../common/types";
import useAsyncJobs from "../../common/useAsyncJobs";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import { ASYNC_JOB } from "../../utils/asyncJobs";

type BulkUnlockCardsModalProps = {
  cards: CardType[];
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => Promise<void> | void;
};

export const BulkUnlockCardsModal = ({
  cards,
  isOpen,
  onClose,
  onConfirm,
}: BulkUnlockCardsModalProps) => {
  const [loading, setLoading] = useState(false);

  const [, upsertAsyncJob] = useAsyncJobs();
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const handleSave = useCallback(async () => {
    try {
      setLoading(true);
      const cardsToUnlock = cards.filter((card) => card.statusCode !== cardStatusCodesEnums.Open);
      await setCardsAsyncJobs({
        variables: { cardsAsyncJobsData: cardsToUnlock, activeJob: true },
      });
      await upsertAsyncJob({
        jobType: ASYNC_JOB.CardsUnlock,
        variables: {
          input: {
            operationType: "cardsChangeStatus",
            operations: cardsToUnlock.map(({ ID }) =>
              JSON.stringify({
                ID,
                statusCode: cardStatusCodesEnums.Open,
                isAdminLocked: false,
              }),
            ),
          },
        },
      });
      if (onConfirm) await onConfirm();
    } catch (e) {
      window.console.error(e);
    } finally {
      setLoading(false);
      onClose();
    }
  }, [cards, setCardsAsyncJobs, upsertAsyncJob, onConfirm, onClose]);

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
          key="Unlock"
          text="Unlock"
          size="large"
          variant="primary"
          isLoading={loading}
          onClick={handleSave}
        />,
      ]}
      title="Do you want to unlock the selected cards?"
      subtitle="Cardholders will be able to use their cards immediately. You can lock a card again anytime."
    />
  );
};
