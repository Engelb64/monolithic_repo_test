// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { Context } from "aws-lambda";

import { wrapLambdaHandler, type ILogger } from "@core/logger";
import { EntityType } from "@core/semaphore-manager";

import { SemaphoreManagerGateway } from "../../adapters/gateways/semaphoremanager";
import { BulkActionsController } from "../../controllers/base";
import { SemaphoreUpdateHandler } from "../../handlers/semaphoreUpdate";
import type { IController } from "../../ports/controller";
import type { ISemaphoreManagerGateway } from "../../ports/gateway";
import { getLogger } from "../common";

const logger: ILogger = getLogger();

// TODO solve for missing context
const semaphoreGateway: ISemaphoreManagerGateway = new SemaphoreManagerGateway({
  entityType: EntityType.Expense,
});

const controller: IController = new BulkActionsController({
  logger,
  semaphoreGateway,
});

const semaphoreUpdateHandler = new SemaphoreUpdateHandler({ controller, logger });

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, ctx: Context) => {
  await semaphoreUpdateHandler.handle(event, ctx);
});
