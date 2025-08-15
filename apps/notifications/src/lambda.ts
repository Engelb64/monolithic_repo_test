/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 */
// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { APIGatewayProxyEventV2, SNSEvent } from "aws-lambda";
import { S3, SNS } from "aws-sdk";

import { Services, Utils, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";

import packageJSON from "../package.json";
import { API } from "./api";
import { SNSService } from "./SNSService";
import OpenAPI from "./swagger.json";

const dependencies = {
  S3,
  SNS,
  dbClient: new DynamoDBClient(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  OpenAPI,
};

const api = new API(dependencies);
const snsService = new SNSService(packageJSON, dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: APIGatewayProxyEventV2 | SNSEvent, context: Lambda.ILambdaContext) => {
    api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

    try {
      const eventType = Utils.getEventType(event);
      switch (eventType) {
        case "EventBusEvent":
          // receive SNS events published by other services
          return await snsService.invoke(event as SNSEvent, context);
        default:
          return await api.invoke(event as APIGatewayProxyEventV2, context);
      }
    } finally {
      // Safe to ignore errors. We don't want them to interfere with the return value.
      await Promise.allSettled([MongoInstance.close()]);
    }
  },
);
