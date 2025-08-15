import type { SQSEvent } from "aws-lambda";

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
 * The `DefaultApproverUpdateUserHandler` class is responsible for handling user updates to default approvers,
 * coordinating the necessary changes with the underlying controller logic.
 */
export class DefaultApproverUpdateUserHandler {
  /**
   * The controller responsible for managing bulk actions.
   */
  private controller: IController;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Handles a default approver message to create a schedule.
   * It executes the necessary logic to process the update, leveraging provided context and dependencies.
   *
   * @param {SQSEvent} event - The DefaultApprover Event Bridge SQS message.
   * @returns {Promise<void>} - A promise that resolves when the event has been handled and the default approver upsert is complete.
   */
  handle = async (event: SQSEvent): Promise<void> => {
    const promises = event.Records.map(async (record) => {
      try {
        const body = JSON.parse(record.body);
        const defaultApprover = JSON.parse(body.Message) as DefaultApprover;

        return this.controller.defaultApproverUpdateUser(defaultApprover);
      } catch (error) {
        this.logger.error(String(error));
      }
    });

    await Promise.allSettled(promises);
  };

  /**
   * Initializes a new instance of the `DefaultApproverUpdateUserHandler` class.
   *
   * @param {HandlerDependencies} deps - The dependencies required for this handler.
   */
  constructor(deps: HandlerDependencies) {
    const { logger, controller } = deps;

    this.logger = logger;
    this.controller = controller;
  }
}
