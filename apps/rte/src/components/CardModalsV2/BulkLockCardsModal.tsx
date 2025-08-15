import { useCallback, useState } from "react";
import { useMutation } from "react-apollo";

import { Button, Modal, RadioGroup, RadioGroupItem, Separator } from "@core/ui";

import type { CardType } from "../../common/types";
import useAsyncJobs from "../../common/useAsyncJobs";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";
import { ASYNC_JOB } from "../../utils/asyncJobs";

type LockType = "spender-lock" | "admin-lock";

type BulkLockCardsModalProps = {
  cards: CardType[];
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => Promise<void> | void;
};

export const BulkLockCardsModal = ({
  cards,
  isOpen,
  onClose,
  onConfirm,
}: BulkLockCardsModalProps) => {
  const [lockType, setLockType] = useState<LockType>("admin-lock");
  const [loading, setLoading] = useState(false);

  const [, upsertAsyncJob] = useAsyncJobs();
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const handleLockChange = useCallback((value: LockType) => {
    setLockType(value);
  }, []);

  const handleSave = useCallback(async () => {
    try {
      setLoading(true);
      const isAdminLocked = lockType === "admin-lock";
      const cardsToLock = cards.filter((card) => card.statusCode !== cardStatusCodesEnums.Inactive);
      await setCardsAsyncJobs({
        variables: { cardsAsyncJobsData: cardsToLock, activeJob: true },
      });
      await upsertAsyncJob({
        jobType: ASYNC_JOB.CardsLock,
        variables: {
          input: {
            operationType: "cardsChangeStatus",
            operations: cardsToLock.map(({ ID }) =>
              JSON.stringify({ ID, statusCode: cardStatusCodesEnums.Inactive, isAdminLocked }),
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
  }, [lockType, cards, setCardsAsyncJobs, upsertAsyncJob, onConfirm, onClose]);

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
          variant="primary"
          isLoading={loading}
          onClick={handleSave}
        />,
      ]}
      title="Do you want to lock the selected cards?"
      subtitle="Locked cards will decline all charges, including recurring subscriptions. As an admin, you can unlock this card anytime."
    >
      <div className="mb-6 flex flex-col items-start gap-4 self-stretch">
        <RadioGroup
          value={lockType}
          onValueChange={handleLockChange}
          className="flex flex-col items-start gap-1 self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-2"
        >
          <div className="items-center gap-2 self-stretch bg-neutrals-100 py-2">
            <RadioGroupItem
              value="spender-lock"
              label="Allow the cardholder to unlock their card"
            />
          </div>
          <Separator color="neutrals-200" orientation="horizontal" />
          <div className="items-center gap-2 self-stretch bg-neutrals-100 py-2">
            <RadioGroupItem
              value="admin-lock"
              label="Do not allow the cardholder to unlock their card"
            />
          </div>
        </RadioGroup>
      </div>
    </Modal>
  );
};
