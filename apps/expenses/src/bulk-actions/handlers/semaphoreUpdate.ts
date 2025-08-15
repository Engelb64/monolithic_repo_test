import type { Context } from "aws-lambda";

import { type IContext, type ILambdaContext, type IUser } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import type { ILogger } from "@core/logger";
import { MicroService } from "@core/service";

import packageJSON from "../../../package.json";
import type { IController } from "../ports/controller";

/**
 * Dependencies required by the handler
 */
export type HandlerDependencies = {
  // Controller instance
  controller: IController;
  // Logger instance
  logger: ILogger;
};

/**
 * Enum representing semaphore actions
 */
export enum SemaphoreAction {
  LOCK = "LOCK",
  UNLOCK = "UNLOCK",
}

/**
 * Type representing a semaphore update request
 */
export type SemaphoreUpdateRequest = {
  // Semaphore action
  action: SemaphoreAction;
  // Context of the request
  context: {
    // Array of called by strings
    calledBy: string[];
    // Caller string
    caller: string;
    // ID of the principal
    principalID: string;
    // ID of the request
    requestID: string;
    // Timeout value
    timeout: number;
    // User string
    user: string;
  };
  // ID of the entity
  entityID: string;
};

/**
 * Class representing a semaphore update handler
 */
export class SemaphoreUpdateHandler extends MicroService {
  private controller: IController;

  // Provides logger.
  logger: ILogger;

  /**
   * Constructor for the SemaphoreUpdateHandler class
   * @param {HandlerDependencies} logger - Logger instance
   * @param {HandlerDependencies} controller - Controller instance
   */
  constructor({ logger, controller }: HandlerDependencies) {
    super(packageJSON, {});

    this.logger = logger;
    this.controller = controller;
  }

  /**
   * Handle method for the SemaphoreUpdateHandler class
   * @param {SemaphoreUpdateRequest} event - The event to handle
   * @param {Context} context - The context of the event
   * @param {Callback<any>} cb - The callback to end the Lambda function execution with optional results or error
   * @returns {Promise<void>} - A promise that completes when the event has been handled
   */
  handle = async (event: SemaphoreUpdateRequest, context: Context): Promise<void> => {
    const { context: eventContext, entityID, action } = event;

    try {
      const ctx = this.initCtx(context, eventContext);

      await this.controller.semaphoreUpdate(ctx, [entityID], action);
    } catch (error) {
      this.logger.error(prefixLogMessage("error parsing event record"), { event, error });

      throw error;
    }
  };

  /**
   * Initialize the context for the SemaphoreUpdateHandler class
   * @param {any} ctx - The context to initialize
   * @param {any} eventCtx - The event context
   * @returns {IContext} - The initialized context
   */
  initCtx(context: ILambdaContext, eventCtx: any): IContext {
    let fullCtx = this.createCIDContext(context);

    const decodedUserStr = Buffer.from(eventCtx.user, "base64").toString();
    const decodedUser = JSON.parse(decodedUserStr) as IUser;

    this.logger.verbose("previous fullCtx", { fullCtx });

    fullCtx = { ...fullCtx, user: decodedUser };

    this.logger.verbose("fullCtx", { fullCtx });

    // @ts-expect-error TS18048
    fullCtx.params.dbClient = new DynamoDBClient({ region: fullCtx.config.region }, fullCtx);

    return fullCtx;
  }

  /**
   * Invoke method for the SemaphoreUpdateHandler class
   * @param {any} event - The event to invoke
   * @param {Context} context - The context of the event
   * @param {Callback<any>} cb - The callback to end the Lambda function execution with optional results or error
   */
  invoke() {
    const err = new Error("not implemented");

    this.logger.error(prefixLogMessage("not implemented"), { error: err });
    return Promise.resolve();
  }
}

/**
 * Prefixes a log message with 'Semaphore Update: '
 * @param {string} message - The message to prefix
 * @returns {string} - The prefixed message
 */
const prefixLogMessage = (message: string): string => `Semaphore Update: ${message}`;
