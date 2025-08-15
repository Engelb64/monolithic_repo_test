import type { DefaultApprover } from "@core/center-sdk";
import type { ILogger } from "@core/logger";

import type { IController } from "../ports/controller";

/**
 * Dependencies required for the Handler.
 *
 * @property {ILogger} logger - The logger
 * @property {IController} controller - The controller responsible for managing Default Approvers.
 */
export type HandlerDependencies = {
  controller: IController;
  logger: ILogger;
};

/**
 * The `DefaultApproverUpdateRecordByScheduleEventHandler` class is responsible for handling status updates to default approver,
 * coordinating the necessary changes with the underlying controller logic.
 */
export class DefaultApproverUpdateRecordByScheduleHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Handles an schedule event for default approver.
   * It executes the necessary logic to process the update, leveraging provided context and dependencies.
   *
   * @param {DefaultApprover} event - The DefaultApprover event from scheduler request.
   * @returns {Promise<void>} - A promise that resolves when the event has been handled and the default approver status update is complete.
   */
  handle = async (defaultApprover: DefaultApprover): Promise<void> => {
    await this.controller.defaultApproverUpdateRecordByScheduleEvent(defaultApprover);
  };

  /**
   * Initializes a new instance of the `DefaultApproverUpdateRecordByScheduleEventHandler` class.
   *
   * @param {HandlerDependencies} deps - The dependencies required for this handler.
   */
  constructor(deps: HandlerDependencies) {
    const { logger, controller } = deps;

    this.logger = logger;
    this.controller = controller;
  }
}
