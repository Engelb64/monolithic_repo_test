/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { SNSEvent } from "aws-lambda";
import { S3, SecretsManager, SNS, SQS } from "aws-sdk";
import axios from "axios";

import { Services, Utils, type IDependencies, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MetricEventsClient } from "@core/metric-events/src/server/gateways/legacy";
import * as Processor from "@core/processor-client";
import { QueueType, SQSClient, type ISQSClient } from "@core/sqs";

import packageJSON from "../../package.json";
import { API } from "./api";
import EventBridgeService from "./eventBridgeService";
import { createEventStore } from "./EventStore";
import { MongoCardApprovalRequests } from "./MongoCardApprovalRequests";
import { SNSService } from "./snsService";
import OpenAPI from "./swagger.json";

const metricEvents = new MetricEventsClient(process.env.METRICS_API_KEY);

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
export type ICardDependencies = IDependencies & { CardsProcessorSQS: ISQSClient };
const dependencies: ICardDependencies = {
  axios,
  S3,
  SecretsManager,
  SNS,
  SQS,
  CardsProcessorSQS: new SQSClient({
    type: QueueType.CardsProcessor,
    name: "cards-processor",
    overrideName: `cards-processor_${process.env.TSID_ENVIRONMENT}`,
    noEnvelope: true,
  }),
  ApplyTemplateChangesSQS: new SQSClient({
    type: QueueType.CardsApplyTemplateChanges,
    name: "cards-apply-template-changes",
    overrideName: `cards-apply-template-changes_${process.env.TSID_ENVIRONMENT}`,
    noEnvelope: true,
  }),
  dbClient: new DynamoDBClient(),
  eventStoreClient: createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  LambdaApiRequest: Services.LambdaApiRequest,
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  Processor,
  metricEvents,
};

const api = new API(dependencies);
const snsService = new SNSService(packageJSON, dependencies);
const eventBridgeService = new EventBridgeService(packageJSON, dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event, context: Lambda.ILambdaContext) => {
  // Duck typing for EventBridgeEvent to grab the action directly.
  const eventType = (event as { action: string })?.action ?? Utils.getEventType(event);

  try {
    switch (eventType) {
      case "CheckStuckCards": // eventBridge rule event
        return await eventBridgeService.invoke(event, context);
      case "EventBusEvent": // receive SNS by SNS events published by other services
        return await snsService.invoke(event as SNSEvent, context);
      default:
        return await api.invoke(event, context);
    }
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([
      metricEvents.flush().promise,
      MongoCardApprovalRequests.closeInstance(),
    ]);
  }
});
