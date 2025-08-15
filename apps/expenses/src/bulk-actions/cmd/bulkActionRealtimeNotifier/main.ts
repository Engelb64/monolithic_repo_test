// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { SQSEvent } from "aws-lambda";

import { wrapLambdaHandler, type ILogger } from "@core/logger";

import { PusherGateway } from "../../adapters/gateways/pusher";
import { BulkActionsController } from "../../controllers/base";
import { BulkActionRealtimeNotifierHandler } from "../../handlers/bulkActionRealtimeNotifier";
import type { IController } from "../../ports/controller";
import type { IRealtimeNotifierGateway } from "../../ports/gateway";
import { getLogger } from "../common";

const logger: ILogger = getLogger();

const realtimeNotifierGateway: IRealtimeNotifierGateway = new PusherGateway({
  // @ts-expect-error TS2322
  appId: process.env.PUSHER_APP_ID,
  // @ts-expect-error TS2322
  key: process.env.PUSHER_KEY,
  // @ts-expect-error TS2322
  secret: process.env.PUSHER_SECRET,
  // @ts-expect-error TS2322
  cluster: process.env.PUSHER_CLUSTER,
});

const controller: IController = new BulkActionsController({
  realtimeNotifierGateway,
  logger,
});

const bulkActionRealtimeNotifierHandler = new BulkActionRealtimeNotifierHandler({
  controller,
  logger,
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: SQSEvent) => {
  logger.verbose("bulkActionRealtimeNotifier: event", { event });

  await bulkActionRealtimeNotifierHandler.handle(event);
});
