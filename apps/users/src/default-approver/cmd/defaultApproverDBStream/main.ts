import type { DynamoDBStreamEvent, Handler } from "aws-lambda";

import { DynamoDBClient } from "@core/dynamodb";
import type { ILogger } from "@core/logger";

import { EventBridgeGateway } from "../../adapters/gateways/eventbridge";
import { SNSGateway } from "../../adapters/gateways/sns";
import { DynamoDBRepository } from "../../adapters/repositories/dynamodb/defaultApprover";
import { DefaultApproverController } from "../../controllers/base";
import { DefaultApproverDBStreamHandler } from "../../handlers/defaultApproverDBStream";
import type { IController } from "../../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../../ports/gateway";
import type { IRepository } from "../../ports/repository";
import { getCtxWithBaseValues, getEnvVar, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
const defaultApproverCreatedTopicArn: string = getEnvVar("DEFAULT_APPROVER_CREATED_TOPIC_ARN");
const defaultApproverUpdatedTopicArn: string = getEnvVar("DEFAULT_APPROVER_UPDATED_TOPIC_ARN");
const defaultApproverScheduledTopicArn: string = getEnvVar("DEFAULT_APPROVER_SCHEDULED_TOPIC_ARN");
const tableName: string = getEnvVar("DEFAULT_APPROVER_TABLE_NAME");

const logger: ILogger = getLogger();
const snsGateway: ISNSGateway = new SNSGateway({
  topicArns: {
    defaultApproverCreatedTopicArn,
    defaultApproverUpdatedTopicArn,
    defaultApproverScheduledTopicArn,
  },
  logger,
});
const schedulerGateway: ISchedulerGateway = new EventBridgeGateway({
  logger,
});
const ctx = getCtxWithBaseValues(logger);
const dynamoDbClient = new DynamoDBClient(undefined, ctx);
const dbRepository: IRepository = new DynamoDBRepository({
  tableName,
  coreDbClient: dynamoDbClient,
  logger,
});
const controller: IController = new DefaultApproverController({
  snsGateway,
  schedulerGateway,
  logger,
  dbRepository,
});
const defaultApproverDBStreamHandler = new DefaultApproverDBStreamHandler({ controller, logger });

/**
 * Main handler function for processing DynamoDB stream events related to default approvers.
 *
 * @param event - The incoming DynamoDB stream event to be processed.
 * @returns - A promise that resolves when the processing of the event is complete.
 */
export const handler: Handler = async (event: DynamoDBStreamEvent): Promise<void> => {
  await defaultApproverDBStreamHandler.handle(event);
};
