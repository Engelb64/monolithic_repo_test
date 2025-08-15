// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { DynamoDBStreamEvent } from "aws-lambda";

import { wrapLambdaHandler, type ILogger } from "@core/logger";

import { SNSGateway } from "../../adapters/gateways/sns";
import { BulkActionsController } from "../../controllers/base";
import { BulkActionInfoDBStreamHandler } from "../../handlers/bulkActionInfoDBStream";
import type { IController } from "../../ports/controller";
import type { ISNSGateway } from "../../ports/gateway";
import { getEnvVar, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
const topicArn: string = getEnvVar("BULK_ACTION_INFO_CREATED_UPDATED_TOPIC_ARN");

const logger: ILogger = getLogger();
const snsGateway: ISNSGateway = new SNSGateway({ topicArn });
const controller: IController = new BulkActionsController({ snsGateway, logger });
const bulkActionInfoDBStreamHandler = new BulkActionInfoDBStreamHandler({ controller, logger });

/**
 * Main handler function for processing DynamoDB stream events related to bulk actions.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event - The incoming DynamoDB stream event to be processed.
 * @returns - A promise that resolves when the processing of the event is complete.
 */
export const handler = wrapLambdaHandler(async (event: DynamoDBStreamEvent): Promise<void> => {
  await bulkActionInfoDBStreamHandler.handle(event);
});
