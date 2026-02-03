/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { Services, type Lambda, type Types } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";
import { QueueType, SQSClient } from "@core/sqs";

import { API } from "./api";
import { EventStore } from "./EventStore";
import { MongoExpense } from "./MongoExpense";
import OpenAPI from "./swagger.json";

const dynamoDBFactory: (ctx: Types.IContext) => AWS.DynamoDB = (ctx: Types.IContext) => {
  return new AWS.DynamoDB({
    apiVersion: "2012-08-10",
    region: ctx.config.region,
    httpOptions: { timeout: 10000 },
  });
};

const documentClientFactory: (ctx: Types.IContext) => AWS.DynamoDB.DocumentClient = (
  ctx: Types.IContext,
) => {
  const dynamoDB = dynamoDBFactory(ctx);
  return new AWS.DynamoDB.DocumentClient({
    service: dynamoDB,
  });
};

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  dbClient: new DynamoDBClient(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  DocumentClientFactory: documentClientFactory,
  eventStoreClient: EventStore.createEventStore(),
  ReceiptsDataProcessorSQS: new SQSClient({
    type: QueueType.ReceiptsDataProcessor,
    name: "receipts-automation-generator",
    overrideName: `receipts-automation-data-processor_${process.env.TSID_ENVIRONMENT}`,
  }),
  TinyBirdEventsSQS: new SQSClient({
    type: QueueType.TinyBird,
    name: "tinybird-expenses-queue",
  }),
  S3: AWS.S3,
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: Lambda.ILambdaContext) => {
  api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

  try {
    return await api.invoke(event, context);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoExpense.closeInstance()]);
  }
});
