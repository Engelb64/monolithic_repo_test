/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { CloudWatchEvents, S3, SESV2, SNS, SQS } from "aws-sdk";
import axios from "axios";

import { Services, type Api, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import * as Processor from "@core/processor-client";
import { QueueType, SQSClient } from "@core/sqs";

import packageJSON from "../package.json";
import { API } from "./api";
import { RuleService } from "./ruleService";
import OpenAPI from "./swagger.json";
import EventStore from "./togglesEventStore";

const commonDeps = {
  SQS,
  SNS,
  CloudWatchEvents,
  featureFlags: new LaunchDarklyClient({
    apiKey: process.env.FEATURE_FLAGS_API_KEY,
  }),
};
// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  axios,
  Processor,
  S3,
  OpenAPI,
  SESV2,
  dbClient: new DynamoDBClient(),
  eventStore: EventStore.createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  Level2SQS: new SQSClient({ type: QueueType.Level2Data, name: "level2-data-processor.fifo" }),
  TravelTasksSQS: new SQSClient({ type: QueueType.TravelTasks, name: "travel-tasks" }),
  TMCTripDetailsSyncClient: new SQSClient({
    type: QueueType.TMCTripDetails,
    name: "tmc-trips-details-sync-processor",
  }),
  ...commonDeps,
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler((event: Api.IRequest, context: Lambda.ILambdaContext) => {
  if (event["action"] === "restoreTransactions") {
    const ruleService = new RuleService(packageJSON, commonDeps);
    return ruleService.invoke(null, context);
  }

  return api.invoke(event, context);
});
