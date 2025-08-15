import type { DynamoDBStreamEvent } from "aws-lambda";
import * as AWS from "aws-sdk";

import type { ILogger } from "@core/logger";

import type { IController } from "../ports/controller";
import type { BulkActionInfo, DbEventName } from "../types";

/**
 * Dependencies required for the Handler.
 *
 * @property {ILogger} logger - The logger
 * @property {IController} controller - The controller responsible for managing bulk actions.
 */
export type HandlerDependencies = {
  controller: IController;
  logger: ILogger;
};

/**
 * Handles the streaming of bulk action information from DynamoDB.
 * This class is responsible for processing the changes captured in the DynamoDB stream
 * and forwarding them to the appropriate controller method for further action.
 */
export class BulkActionInfoDBStreamHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Processes a batch of DynamoDB stream records. For each record, it delegates
   * the action to the `bulkActionInfoDBStream` method of the controller.
   *
   * @param {DynamoDBStreamEvent} event - The DynamoDB stream event containing the records.
   * @param {Context} ctx - The context in which the Lambda function is running.
   * @param cb - The callback to end the Lambda function execution with optional results or error.
   * @returns {Promise<void>} - A promise that completes when all records have been processed.
   */
  handle = async (event: DynamoDBStreamEvent): Promise<void> => {
    const promises = event.Records.map(({ eventName, dynamodb }) => {
      if (!dynamodb) {
        this.logger.warn(prefixLogMessage("no dynamodb record provided - skipping"), { dynamodb });
        return undefined;
      }

      const { OldImage, NewImage } = dynamodb;

      let bulkActionInfoOld: BulkActionInfo | undefined;
      let bulkActionInfoNew: BulkActionInfo | undefined;

      try {
        bulkActionInfoOld = OldImage
          ? (AWS.DynamoDB.Converter.unmarshall(OldImage) as BulkActionInfo)
          : undefined;
        bulkActionInfoNew = NewImage
          ? (AWS.DynamoDB.Converter.unmarshall(NewImage) as BulkActionInfo)
          : undefined;
      } catch (err) {
        this.logger.error(prefixLogMessage("error unmarshalling dynamodb record"), {
          error: err,
          OldImage,
          NewImage,
        });
        throw err;
      }

      return this.controller.bulkActionInfoDBStream(
        eventName as DbEventName,
        bulkActionInfoNew,
        bulkActionInfoOld,
      );
    });

    await Promise.all(promises);
  };

  /**
   * Initializes a new instance of the `BulkActionInfoDBStreamHandler` class.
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
  return `BulkActionInfoDBStreamHandler: ${message}`;
}
