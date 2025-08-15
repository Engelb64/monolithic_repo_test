import { useCallback } from "react";
import { useApolloClient, useMutation } from "react-apollo";

import usePersistentStorage from "../../../common/usePersistentStorage";
import { CREATE_BULK_JOB } from "../../../services/graphql/mutations";
import { GET_JOB } from "../../../services/graphql/queries";
import { sleep } from "../../../utils";
import { ASYNC_JOB_STATUS } from "../../../utils/ASYNC_JOB_STATUS";
import type { CreateJobInput, CreateJobMutationResponse } from "../types";

const useExecuteBulkJob = (key: string) => {
  const apolloClient = useApolloClient();
  const [createJob] = useMutation<CreateJobMutationResponse>(CREATE_BULK_JOB);
  const [persistedJobID, setPersistedJobID] = usePersistentStorage<string | null>(key, null);

  const executeJobInternal = useCallback(
    async (jobID: string) => {
      try {
        let jobStatus: string = ASYNC_JOB_STATUS.Pending;

        while (jobStatus !== ASYNC_JOB_STATUS.Complete) {
          const { data, errors } = await apolloClient.query({
            query: GET_JOB,
            variables: {
              id: jobID,
            },
            fetchPolicy: "network-only",
          });

          if (errors || !data) {
            throw new Error("Failed to get job");
          }

          jobStatus = data.job.status;

          if (
            [
              ASYNC_JOB_STATUS.Error,
              ASYNC_JOB_STATUS.CompleteWithWarning,
              ASYNC_JOB_STATUS.Failed,
            ].includes(jobStatus)
          ) {
            throw new Error("Job failed");
          }

          await sleep(1500);
        }
      } finally {
        setPersistedJobID(null);
      }
    },
    [apolloClient, setPersistedJobID],
  );

  return useCallback(
    async (input: CreateJobInput) => {
      if (persistedJobID) {
        await executeJobInternal(persistedJobID);
      }

      const createJobResponse = await createJob({
        variables: {
          input,
        },
      });

      if (!createJobResponse.data) {
        throw new Error("Failed to create job");
      }

      const jobID = createJobResponse.data.createBulkJob.ID;

      setPersistedJobID(jobID);

      await executeJobInternal(jobID);
    },
    [createJob, executeJobInternal, persistedJobID, setPersistedJobID],
  );
};

export default useExecuteBulkJob;
