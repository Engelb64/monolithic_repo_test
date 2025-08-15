import { DbEventName, type BulkActionInfo } from "../types";
import type { BulkActionsController } from "./base";

/**
 * Factory function to create a handler for processing DynamoDB stream events related to Bulk Actions.
 *
 * @param controller - An instance of the `BulkActionsController` that contains the necessary utilities like logging and SNS gateway.
 * @returns A function that takes two optional parameters: newImage and oldImage, representing the new and old states of the Bulk Action respectively.
 *
 * @throws Throws an error if there's an issue sending a message via the SNS gateway.
 */
export const bulkActionInfoDBStreamFunc =
  (controller: BulkActionsController) =>
  async (
    event: DbEventName,
    newImage?: BulkActionInfo,
    oldImage?: BulkActionInfo,
  ): Promise<void> => {
    const { logger, snsGateway } = controller;

    logger.verbose(prefixLogMessage("dbstream event received"), {
      event,
      entityCount: Object.keys(newImage?.entities ?? {}).length,
      newImage,
      oldImage,
    });

    if (event === DbEventName.REMOVE) {
      logger.warn(prefixLogMessage("REMOVE event (not supported) - dismissing"), { oldImage });
      return;
    }

    if (!newImage) {
      const err = new Error("newImage is undefined");
      logger.error(prefixLogMessage("error processing dbstream event"), { error: err });
      throw err;
    }

    try {
      await snsGateway.sendMessage({ ...newImage, entities: undefined });
    } catch (err) {
      logger.error(prefixLogMessage("error sending message to topic"), { error: err });
      throw err;
    }
  };

const prefixLogMessage = (message: string): string => `bulkActionInfoDBStream: ${message}`;
