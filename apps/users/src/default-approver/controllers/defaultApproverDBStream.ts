import { type DefaultApprover } from "@core/center-sdk";

import { DbEventName } from "../domain";
import type { DefaultApproverController } from "./base";

/**
 * Factory function to create a handler for processing DynamoDB stream events related to Default Approvers.
 *
 * @param controller - An instance of the `DefaultApproverController` that contains the necessary utilities like logging and SNS gateway.
 * @returns A function that takes two optional parameters: newImage and oldImage, representing the new and old states of the Default Approver respectively.
 *
 * @throws Throws an error if there's an issue sending a message via the SNS gateway.
 */
export const defaultApproverDBStreamFunc =
  (controller: DefaultApproverController) =>
  async (
    event: DbEventName,
    newImage?: DefaultApprover,
    oldImage?: DefaultApprover,
  ): Promise<void> => {
    const { logger, snsGateway } = controller;

    logger.verbose(prefixLogMessage("dbstream event received"), {
      event,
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

    // order matters here as the scheduled message could be an insert or modify
    // should publish message if new record with pending status OR record was changed to pending status
    if (newImage.status === "PENDING" && oldImage?.status !== "PENDING") {
      await snsGateway.sendMessage(newImage, "SCHEDULED");
    }

    // Don't want to send to updateUser lambda if cancelled
    // In the future, we could send to cancelled topic where new lambda
    // simply deletes the schedule that was previously created (in the case of previously PENDING scheduled records)
    if (newImage.status === "CANCELLED") {
      return;
    }

    if (event === DbEventName.INSERT) {
      await snsGateway.sendMessage(newImage, "CREATED");
      return;
    }

    if (event === DbEventName.MODIFY) {
      await snsGateway.sendMessage(newImage, "UPDATED");
      return;
    }
  };

const prefixLogMessage = (message: string): string => `defaultApproverDBStream: ${message}`;
