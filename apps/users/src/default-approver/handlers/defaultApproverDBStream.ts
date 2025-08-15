import type { DynamoDBStreamEvent } from "aws-lambda";
import * as AWS from "aws-sdk";

import type { ILogger } from "@core/logger";

import type { DefaultApproverRecord } from "../adapters/repositories/types/defaultApprover";
import type { DbEventName } from "../domain";
import type { IController } from "../ports/controller";

/**
 * Dependencies required for the Handler.
 *
 * @property {ILogger} logger - The logger
 * @property {IController} controller - The controller responsible for managing default approvers.
 */
export type HandlerDependencies = {
  controller: IController;
  logger: ILogger;
};

/**
 * Handles the streaming of default approver information from DynamoDB.
 * This class is responsible for processing the changes captured in the DynamoDB stream
 * and forwarding them to the appropriate controller method for further action.
 */
export class DefaultApproverDBStreamHandler {
  /**
   * The controller responsible for managing default approvers.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Processes a batch of DynamoDB stream records. For each record, it delegates
   * the action to the `defaultApproverDBStream` method of the controller.
   *
   * @param {DynamoDBStreamEvent} event - The DynamoDB stream event containing the records.
   * @returns {Promise<void>} - A promise that completes when all records have been processed.
   */
  handle = async (event: DynamoDBStreamEvent): Promise<void> => {
    const promises = event.Records.map(({ eventName, dynamodb }) => {
      if (!dynamodb) {
        this.logger.warn(prefixLogMessage("no dynamodb record provided - skipping"), { dynamodb });
        return undefined;
      }

      const { OldImage, NewImage } = dynamodb;

      let defaultApproverOld: DefaultApproverRecord | undefined;
      let defaultApproverNew: DefaultApproverRecord | undefined;

      try {
        defaultApproverOld = OldImage
          ? (AWS.DynamoDB.Converter.unmarshall(OldImage) as DefaultApproverRecord)
          : undefined;
        defaultApproverNew = NewImage
          ? (AWS.DynamoDB.Converter.unmarshall(NewImage) as DefaultApproverRecord)
          : undefined;
      } catch (err) {
        this.logger.error(prefixLogMessage("error unmarshalling dynamodb record"), {
          error: err,
          OldImage,
          NewImage,
        });
        throw err;
      }

      return this.controller.defaultApproverDBStream(
        eventName as DbEventName,
        defaultApproverNew,
        defaultApproverOld,
      );
    });

    await Promise.all(promises);
  };

  /**
   * Initializes a new instance of the `DefaultApproverDBStreamHandler` class.
   *
   * @param {HandlerDependencies} deps - The dependencies required for this handler.
   */
  constructor(deps: HandlerDependencies) {
    const { logger, controller } = deps;

    this.logger = logger;
    this.controller = controller;
  }
}

function prefixLogMessage(message: string): string {
  return `DefaultApproverDBStreamHandler: ${message}`;
}
