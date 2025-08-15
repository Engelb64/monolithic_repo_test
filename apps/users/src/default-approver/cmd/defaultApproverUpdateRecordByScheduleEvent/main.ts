import type { Handler } from "aws-lambda";

import { DynamoDBClient } from "@core/dynamodb";
import type { ILogger } from "@core/logger";

import { EventBridgeGateway } from "../../adapters/gateways/eventbridge";
import { SNSGateway } from "../../adapters/gateways/sns";
import { DynamoDBRepository } from "../../adapters/repositories/dynamodb/defaultApprover";
import { DefaultApproverController } from "../../controllers/base";
import { DefaultApproverUpdateRecordByScheduleHandler } from "../../handlers/defaultApproverUpdateRecordByScheduleEvent";
import type { IController } from "../../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../../ports/gateway";
import type { IRepository } from "../../ports/repository";
import { getCtxWithBaseValues, getEnvVar, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
const tableName: string = getEnvVar("DEFAULT_APPROVER_TABLE_NAME");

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
const dbRepository: IRepository = new DynamoDBRepository({
  tableName,
  coreDbClient: dynamoDbClient,
  logger,
});
const controller: IController = new DefaultApproverController({
  dbRepository,
  logger,
  snsGateway,
  schedulerGateway,
});
const defaultApproverUpdateRecordByScheduleHandler =
  new DefaultApproverUpdateRecordByScheduleHandler({
    controller,
    logger,
  });

/**
 * Main handler function for updating default approver record from schedule event.
 *
 * @param event - The DefaultApprover event.
 * @returns - A promise that resolves when the update processing is completed.
 */
export const handler: Handler = async (event: any): Promise<void> => {
  await defaultApproverUpdateRecordByScheduleHandler.handle(event);
};
