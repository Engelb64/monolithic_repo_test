import { useState } from "react";
import { useMutation } from "react-apollo";

import useAsyncJobs from "../../common/useAsyncJobs";
import type { LockMultiCardsModalProps } from "../../features/CardsPage/types";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { cardStatusCodesEnums } from "../../utils/cards";
import { LockUnlockMultipleCardsModal } from "./styles";

const UnlockMultiCardsModal = ({ cards, onOk, ...otherProps }: LockMultiCardsModalProps) => {
  const [loading, setLoading] = useState(false);
  const [, upsertAsyncJob] = useAsyncJobs();
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const handleOk = async () => {
    setLoading(true);
    const cardsToUnlock = cards.filter((card) => card.statusCode !== cardStatusCodesEnums.Open);
    setCardsAsyncJobs({
      variables: { cardsAsyncJobsData: cardsToUnlock, activeJob: true },
    });
    await upsertAsyncJob({
      jobType: ASYNC_JOB.CardsUnlock,
      variables: {
        input: {
          operationType: "cardsChangeStatus",
          operations: cardsToUnlock.map(({ ID }) =>
            JSON.stringify({ ID, statusCode: cardStatusCodesEnums.Open }),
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
        title: "Unlock selected cards?",
        okText: "Unlock",
        onOk: () => handleOk(),
        okButtonProps: { type: "primary", loading },
        cancelButtonProps: { type: "cancel" },
        ...otherProps,
      }}
    >
      <p>
        The cards selected will be active again and users will be able to make purchases. You can
        lock the cards again at anytime.
      </p>
    </LockUnlockMultipleCardsModal>
  );
};

export default UnlockMultiCardsModal;
