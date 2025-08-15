import type { ILogger } from "@core/logger";

import type { IController } from "../ports/controller";
import type { BulkActionsEntityState, BulkActionsInfoStatus } from "../types";

/**
 * Event structure received by the Lambda function for updating bulk action information.
 *
 * @interface
 * @property {string} id - The unique identifier for the bulk action.
 * @property {string} userID - The identifier for the user who updated the bulk action.
 * @property {string} orgID - The identifier for the organization within which the bulk action takes place.
 * @property {BulkActionsInfoStatus} status - A status of Bulk Action.
 * @property {Record<string, BulkActionsEntityState>} entities - A record of entity key-value pairs associated with the bulk action.
 */
export type BulkActionInfoUpdateHandlerRequest = {
  ID: string;
  entities: BulkActionInfoUpdateEntity[];
  orgID: string;
  status: BulkActionsInfoStatus;
  userID: string;
};

export type BulkActionInfoUpdateEntity = {
  entityID: string;
  status: BulkActionsEntityState;
};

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
 * The `BulkActionInfoUpdateHandler` class is responsible for handling updates to bulk action information,
 * coordinating the necessary changes with the underlying controller logic.
 */
export class BulkActionInfoUpdateHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Handles an update event for bulk action information, typically received from a State Machine step.
   * It executes the necessary logic to process the update, leveraging provided context and dependencies.
   *
   * @param {BulkActionInfoUpdateHandlerRequest} event - The BulkActionInfo update request.
   * @returns {Promise<void>} - A promise that resolves when the event has been handled and the bulk action information update is complete.
   */
  handle = async (event: BulkActionInfoUpdateHandlerRequest): Promise<void> => {
    const { entities = [] } = event;

    if (entities.length === 0) {
      const err = new Error("no entities provides");
      this.logger.error(prefixLogMessage("error parsing bulkActionInfo entities"), { error: err });

      throw err;
    }

    const bulkActionInfoEntities: Record<string, BulkActionsEntityState> = entities.reduce(
      (acc, { entityID, status }) => {
        acc[entityID] = status;

        return acc;
      },
      {} as Record<string, BulkActionsEntityState>,
    );

    await this.controller.bulkActionInfoUpdate({ ...event, entities: bulkActionInfoEntities });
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
  return `BulkActionInfoUpdateHandler: ${message}`;
}
