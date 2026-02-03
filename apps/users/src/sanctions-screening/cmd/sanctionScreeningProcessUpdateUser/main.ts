import type { Handler, SQSBatchResponse, SQSEvent } from "aws-lambda";

import { Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import type { ILogger } from "@core/logger";

import { EventStore } from "../../../service/EventStore";
import { SanctionScreeningProcessController } from "../../controllers/base";
import { SanctionScreeningProcessHandler } from "../../handlers/sanctionScreeningProcess";
import type { IController } from "../../ports/controller";
import { getCtxWithBaseValues, getEnvVar, getLogger } from "../common";

const featureFlagsSDKKey: string = getEnvVar("FEATURE_FLAGS_SDK_KEY");

const logger: ILogger = getLogger();
const ctx = getCtxWithBaseValues(logger);
const dynamoDbClient = new DynamoDBClient(undefined, ctx);

ctx.mergeParams({
  dbClient: dynamoDbClient,
  eventStoreClient: EventStore.createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  featureFlags: new LaunchDarklyClient({ sdkKey: featureFlagsSDKKey }),
});

const controller: IController = new SanctionScreeningProcessController({
  ctx,
  logger,
});
const sanctionScreeningProcessHandler = new SanctionScreeningProcessHandler({
  controller,
  ctx,
  logger,
});

/**
 * Main handler function for performing sanction screening for each user in the received SQS event.
 *
 * @param event - The SQS event containing user records to screen for sanctions.
 * @returns A promise that resolves when all sanction screenings are completed.
 */
export const handler: Handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const response = await sanctionScreeningProcessHandler.handle(event);
  if (response.batchItemFailures.length > 0) {
    logger.error("Some messages failed to process", {
      batchItemFailures: response.batchItemFailures,
    });
  }
  return response;
};
