import type { SQSEvent } from "aws-lambda";
import { SQS } from "aws-sdk";

import { CIDError, type ILambdaContext } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import { MongoCardApprovalRequests } from "../../service/MongoCardApprovalRequests";
import { GET_BATCH_SIZE, SQS_SEND_BATCH_SIZE } from "./constants";
import { getContext } from "./context";
import { getCardIDsToClose, getCardRequestIDsToDelete } from "./fetch";
import { getArchivedUserIDsByOrgID } from "./input";
import { getSQSEntries } from "./output";
import { getCardCleanupQueueUrl } from "./utils";

const wrappedHandler = async (event: SQSEvent, lambdaContext: ILambdaContext): Promise<void> => {
  const ctx = getContext(lambdaContext);
  const sqs = new SQS({
    region: ctx.config?.region,
  });

  try {
    const archivedUserIDsByOrgID = getArchivedUserIDsByOrgID(event);
    if (archivedUserIDsByOrgID.size === 0) {
      ctx.logger.verbose("No archived users found. Nothing to cleanup");

      return;
    }

    for (const [orgID, userIDs] of archivedUserIDsByOrgID) {
      ctx.user.orgID = orgID;

      ctx.logger.verbose(`Found ${userIDs.size} archived user(s) to cleanup in org ${orgID}`);

      const userIDsArray = [...userIDs];
      for (let i = 0; i < userIDsArray.length; i += GET_BATCH_SIZE) {
        const userIDsBatch = userIDsArray.slice(i, i + GET_BATCH_SIZE);

        const [cardIDs, cardRequestIDs] = await Promise.all([
          getCardIDsToClose(ctx, userIDsBatch),
          getCardRequestIDsToDelete(ctx, userIDsBatch),
        ]);

        ctx.logger.verbose(
          `Received ${cardIDs.length} card(s) to close and ${cardRequestIDs.length} card request(s) to delete`,
        );

        const entries = getSQSEntries(cardIDs, cardRequestIDs, orgID);
        for (let j = 0; j < entries.length; j += SQS_SEND_BATCH_SIZE) {
          const entryBatch = entries.slice(j, j + SQS_SEND_BATCH_SIZE);

          ctx.logger.verbose(
            `Sending ${entryBatch.length} SQS message(s) to cleanup cards and card requests`,
          );

          await sqs
            .sendMessageBatch({
              QueueUrl: getCardCleanupQueueUrl(ctx),
              Entries: entryBatch,
            })
            .promise();
        }
      }
    }
  } catch (error) {
    ctx.logger.error("Error while gathering user cleanup data", {
      error: CIDError.exposeErrorProperties(error),
    });

    throw error;
  } finally {
    await MongoCardApprovalRequests.closeInstance();
  }
};

export const handler = wrapLambdaHandler(wrappedHandler);
