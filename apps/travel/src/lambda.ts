/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { FronteggClient } from "@core/auth-provider";
import { S3UtilsV2, Services, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";
import { QueueType, SQSClient } from "@core/sqs";

import AmadeusClient from "./AmadeusClient";
import { API } from "./api";
import { EventStore } from "./EventStore";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  AmadeusClient,
  dbClient: new DynamoDBClient(), // required for EventStore
  eventStoreClient: EventStore.createEventStore(),
  featureFlags: new LaunchDarklyClient({ apiKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  authProvider: new FronteggClient({
    clientID: process.env.FRONTEGG_API_CLIENT_ID,
    secret: process.env.FRONTEGG_API_KEY,
  }),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  s3UtilsV2: new S3UtilsV2(),
  TMCTripDetailsSyncClient: new SQSClient({
    type: QueueType.TMCTripDetails,
    name: "tmc-trips-details-sync-processor",
  }),
  TMCTripDetailsSyncDLQClient: new SQSClient({
    type: QueueType.TMCTripDetailsSyncDLQ,
    name: "tmc-trips-details-sync-dlq",
  }),
  TMCOrgTripSyncClient: new SQSClient({
    type: QueueType.TMCOrgTripSync,
    name: "tmc-trips-org-sync-processor",
  }),
  TMCOrgTripSyncDLQClient: new SQSClient({
    type: QueueType.TMCOrgTripSyncDLQ,
    name: "tmc-trips-org-sync-dlq",
  }),
  TMCOrgTravelPoliciesSyncClient: new SQSClient({
    type: QueueType.TMCOrgTravelPoliciesSync,
    name: "tmc-travel-policies-org-sync-processor",
  }),
  TMCOrgTravelPoliciesSyncDLQClient: new SQSClient({
    type: QueueType.TMCOrgTravelPoliciesSyncDLQ,
    name: "tmc-travel-policies-org-sync-dlq",
  }),
  ExpenseSQSClient: new SQSClient({ type: QueueType.Expenses, name: "expenses-processor" }),
  TasksSQSClient: new SQSClient({ type: QueueType.TravelTasks, name: "travel-tasks" }),
  TMCReceiptSQSClient: new SQSClient({ type: QueueType.TMCReceipt, name: "tmc-receipt" }),
  TMCReceiptDLQClient: new SQSClient({ type: QueueType.TMCReceiptDLQ, name: "tmc-receipt-dlq" }),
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
export const handler = wrapLambdaHandler(async (event: unknown, context: Lambda.ILambdaContext) => {
  const queueName = "tmc-userchange-dlq.fifo";
  api.injectDependency<unknown>(
    "TMCUserDLQSQS",
    new SQSClient({ type: QueueType.DLQ, name: queueName }),
  );

  api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

  try {
    return await api.invoke(event, context);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await MongoInstance.close();
  }
});
