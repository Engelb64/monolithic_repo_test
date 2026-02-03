import type { SQSBatchItemFailure, SQSBatchResponse, SQSEvent } from "aws-lambda";

import { CIDError, type IContext } from "@core/common";
import type { ILogger } from "@core/logger";

import { UserSanctionLock } from "../../../../utils/src/userSanctionLock";
import type { SanctionScreeningMessage } from "../adapters/queue/base";
import type { UserSanctionStatus } from "../adapters/types/base";
import type { IController } from "../ports/controller";

export type HandlerDependencies = {
  controller: any;
  ctx: IContext;
  logger: ILogger;
};

export class SanctionScreeningProcessHandler {
  private controller: IController;

  private ctx: IContext;

  logger: ILogger;

  handle = async (event: SQSEvent): Promise<SQSBatchResponse> => {
    let batchItemFailures: SQSBatchItemFailure[] = [];
    const userStatusesToUpdate: UserSanctionStatus[] = [];
    const sqsMessagesID: SQSBatchItemFailure[] = [];

    for (const record of event.Records) {
      this.logger.info("parsing message from Record", { record });
      const parsedBody = JSON.parse(record.body) as SanctionScreeningMessage;
      const retryCount = Number(record.attributes?.ApproximateReceiveCount);
      this.logger.info("Processing message", {
        parsedBody,
        retryCount,
        messageId: record.messageId,
      });
      try {
        const userToUpdate = await this.controller.performUserSanctionCheck(parsedBody);
        if (userToUpdate) {
          userStatusesToUpdate.push(userToUpdate);
          sqsMessagesID.push({ itemIdentifier: record.messageId });
        } else {
          this.logger.info(`No update required for user ${parsedBody.userID}`);
        }
      } catch (error) {
        batchItemFailures.push({ itemIdentifier: record.messageId });
        this.logger.error(`Error processing messageId ${record.messageId} on retry ${retryCount}`, {
          error: CIDError.exposeErrorProperties(error),
        });

        if (retryCount >= 3) {
          try {
            this.logger.info(
              `Max retries reached for user ${parsedBody.userID}. Marking as not validated.`,
            );
            const userToUpdate = await this.controller.markUserNotValidated(parsedBody);
            userStatusesToUpdate.push(userToUpdate);
            sqsMessagesID.push({ itemIdentifier: record.messageId });
          } catch (innerError) {
            this.logger.error(
              `Failed to mark user ${parsedBody.userID} as not validated after sanction screening failures`,
              { error: CIDError.exposeErrorProperties(innerError) },
            );
          }
        }
      }
    }
    try {
      this.logger.info("Updating user segments for sanction status changes", {
        userStatusesToUpdate,
      });
      await UserSanctionLock.updateAllUserSegments(userStatusesToUpdate, this.ctx);
      this.logger.info("Successfully updated user segments for sanction status changes");
    } catch {
      batchItemFailures = [...batchItemFailures, ...sqsMessagesID];
      this.logger.error("Failed to update user segments for sanction status changes", {
        batchItemFailures,
      });
    }
    return { batchItemFailures };
  };

  constructor(deps: HandlerDependencies) {
    const { logger, controller, ctx } = deps;

    this.logger = logger;
    this.controller = controller;
    this.ctx = ctx;
  }
}
