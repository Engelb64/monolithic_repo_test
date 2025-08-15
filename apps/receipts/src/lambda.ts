/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { APIGatewayEvent, Context, SNSEvent } from "aws-lambda";
import { S3 } from "aws-sdk";

import { Services, Utils } from "@core/common";
import { DynamoDBClient, EventStoreV1 } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { API } from "./api";
import { SNSService } from "./snsService";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const dependencies = {
  dbClient: new DynamoDBClient(),
  eventStore: new EventStoreV1("expense", "ID", "Expenses", () => Promise.resolve()),
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3,
  OpenAPI,
};
const snsService = new SNSService(packageJSON, dependencies);
const api = new API(dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: SNSEvent | APIGatewayEvent, context: Context) => {
    const eventType = Utils.getEventType(event);
    switch (eventType) {
      case "EventBusEvent":
        return await snsService.invoke(event as SNSEvent, context);
      default:
        return await api.invoke(event as APIGatewayEvent, context);
    }
  },
);
