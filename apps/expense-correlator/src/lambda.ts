// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { Context as LambdaContext } from "aws-lambda";
import * as AWS from "aws-sdk";

import { Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";
import { QueueType, SQSClient } from "@core/sqs";

import { API } from "./api";
import { EventStore } from "./EventStore";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  ReceiptsDataProcessorClient: new SQSClient({
    type: QueueType.ReceiptsDataProcessor,
    name: "receipts-automation-data-processor",
    overrideName: `receipts-automation-data-processor_${process.env.TSID_ENVIRONMENT}`,
  }),
  S3: AWS.S3,
  SNS: AWS.SNS,
  OpenAPI,
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: LambdaContext) => {
  return await api.invoke(event, context);
});
