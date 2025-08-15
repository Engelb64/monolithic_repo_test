import type { Handler, SQSEvent } from "aws-lambda";

import { Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import type { ILogger } from "@core/logger";

import { EventStore } from "../../../service/EventStore";
import { EventBridgeGateway } from "../../adapters/gateways/eventbridge";
import { SNSGateway } from "../../adapters/gateways/sns";
import { DynamoDBRepository } from "../../adapters/repositories/dynamodb/defaultApprover";
import { DefaultApproverController } from "../../controllers/base";
import { DefaultApproverUpdateUserHandler } from "../../handlers/defaultApproverUpdateUser";
import type { IController } from "../../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../../ports/gateway";
import type { IRepository } from "../../ports/repository";
import { getCtxWithBaseValues, getEnvVar, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
const tableName: string = getEnvVar("DEFAULT_APPROVER_TABLE_NAME");
const featureFlagsSDKKey: string = getEnvVar("FEATURE_FLAGS_SDK_KEY");

const logger: ILogger = getLogger();
const snsGateway: ISNSGateway = new SNSGateway({
  topicArns: {
    defaultApproverCreatedTopicArn: "",
    defaultApproverUpdatedTopicArn: "",
    defaultApproverScheduledTopicArn: "",
  },
  logger,
});
const schedulerGateway: ISchedulerGateway = new EventBridgeGateway({
  logger,
});
const ctx = getCtxWithBaseValues(logger);
const dynamoDbClient = new DynamoDBClient(undefined, ctx);
// set dynamoDbClient on ctx for updating user projection
ctx.mergeParams({
  dbClient: dynamoDbClient,
  eventStoreClient: EventStore.createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  featureFlags: new LaunchDarklyClient({ sdkKey: featureFlagsSDKKey }),
});
const dbRepository: IRepository = new DynamoDBRepository({
  tableName,
  coreDbClient: dynamoDbClient,
  logger,
});
const controller: IController = new DefaultApproverController({
  ctx,
  dbRepository,
  logger,
  snsGateway,
  schedulerGateway,
});
const defaultApproverUpdateUserHandler = new DefaultApproverUpdateUserHandler({
  controller,
  logger,
});

/**
 * Main handler function for updating default approver record from schedule event.
 *
 * @param event - The DefaultApprover event.
 * @returns - A promise that resolves when the update processing is completed.
 */
export const handler: Handler = async (event: SQSEvent): Promise<void> => {
  await defaultApproverUpdateUserHandler.handle(event);
};
