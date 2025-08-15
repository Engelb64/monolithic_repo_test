import type { ILogger } from "@core/logger";

import type { DefaultApproverUpsertRequest } from "../domain/defaultApprover";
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
 * The `DefaultApproverUpsertHandler` class is responsible for handling updates to default approver,
 * coordinating the necessary changes with the underlying controller logic.
 */
export class DefaultApproverUpsertHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Handles an upsert event for default approver.
   * It executes the necessary logic to process the update, leveraging provided context and dependencies.
   *
   * @param {DefaultApproverUpsertRequest} event - The DefaultApprover upsert request.
   * @returns {Promise<void>} - A promise that resolves when the event has been handled and the default approver upsert is complete.
   */
  handle = async (request: DefaultApproverUpsertRequest): Promise<void> => {
    await this.controller.defaultApproverUpsert(request);
  };

  /**
   * Initializes a new instance of the `DefaultApproverUpsertHandler` class.
   *
   * @param {HandlerDependencies} deps - The dependencies required for this handler.
   */
  constructor(deps: HandlerDependencies) {
    const { logger, controller } = deps;

    this.logger = logger;
    this.controller = controller;
  }
}
