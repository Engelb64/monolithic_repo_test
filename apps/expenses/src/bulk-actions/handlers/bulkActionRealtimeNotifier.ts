import type { SQSEvent } from "aws-lambda";

import type { IDBEventItem } from "@core/dynamodb";
import type { ILogger } from "@core/logger";
import type { SemaphoreEventData } from "@core/semaphore-manager";

import type { IController } from "../ports/controller";
import type { BulkActionInfo } from "../types";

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
 * Handles the streaming of bulk action notifications to Real-Time Gateway.
 * This class is responsible for processing the events captured from queues (event source mapping)
 * and forwarding them to the appropriate controller method for further action.
 */
export class BulkActionRealtimeNotifierHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Processes a batch of SQS events. For each record, it delegates
   * the action to the `bulkActionRealtimeNotifier` method of the controller.
   *
   * @param {SQSEvent} event - The SQS event containing the records.
   * @returns {Promise<void>} - A promise that completes when all records have been processed.
   */
  handle = async (event: SQSEvent): Promise<void> => {
    const promises = event.Records.map(async ({ body }) => {
      try {
        const recordBody = JSON.parse(body);
        const message = JSON.parse(recordBody.Message);

        let orgID: string;
        let data: BulkActionInfo | SemaphoreEventData;
        const slot = message.alias;

        if (message.entityType === "semaphore") {
          const wrappedSemaphore = message as IDBEventItem;
          orgID = wrappedSemaphore.key;
          data = wrappedSemaphore.data as SemaphoreEventData;
        } else if (message.entityType === "BULK_ACTION_INFO") {
          data = message as BulkActionInfo;
          // eslint-disable-next-line prefer-destructuring
          orgID = data.orgID;
        }

        // @ts-expect-error TS2454
        return this.controller.bulkActionRealtimeNotifier(orgID, slot, data);
      } catch (error) {
        this.logger.error(prefixLogMessage("error parsing event record"), { body, error });
        throw error;
      }
    });

    try {
      await Promise.all(promises);
    } catch (error) {
      this.logger.error(prefixLogMessage("error one or more records failed to parse failed"), {
        error,
      });
      throw error;
    }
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

const prefixLogMessage = (message: string): string =>
  `BulkActionRealtimeNotifierHandler: ${message}`;
