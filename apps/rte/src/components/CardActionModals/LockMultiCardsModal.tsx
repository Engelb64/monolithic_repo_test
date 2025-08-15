import { useState } from "react";
import { useMutation } from "react-apollo";

import useAsyncJobs from "../../common/useAsyncJobs";
import type { LockMultiCardsModalProps } from "../../features/CardsPage/types";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { cardStatusCodesEnums } from "../../utils/cards";
import { LockUnlockMultipleCardsModal } from "./styles";

const LockMultiCardsModal = ({ cards, onOk, ...otherProps }: LockMultiCardsModalProps) => {
  const [loading, setLoading] = useState(false);
  const [, upsertAsyncJob] = useAsyncJobs();
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const handleOk = async () => {
    setLoading(true);
    const cardsToLock = cards.filter((card) => card.statusCode !== cardStatusCodesEnums.Inactive);
    setCardsAsyncJobs({
      variables: { cardsAsyncJobsData: cardsToLock, activeJob: true },
    });
    await upsertAsyncJob({
      jobType: ASYNC_JOB.CardsLock,
      variables: {
        input: {
          // the backend handles same operationType for lock and unlock
          operationType: "cardsChangeStatus",
          operations: cardsToLock.map(({ ID }) =>
            JSON.stringify({ ID, statusCode: cardStatusCodesEnums.Inactive }),
          ),
        },
      },
    });
    setLoading(false);
    onOk();
  };

  return (
    <LockUnlockMultipleCardsModal
      {...{
        visible: true,
        title: "Lock selected cards?",
        okText: "Lock",
        onOk: () => handleOk(),
        okButtonProps: { type: "primary", loading },
        cancelButtonProps: { type: "cancel" },
        ...otherProps,
      }}
    >
      <p>
        The cards selected cannot be used when it is locked and this includes any subscriptions
        linked. You can unlock the cards at anytime.
      </p>
    </LockUnlockMultipleCardsModal>
  );
};

export default LockMultiCardsModal;
