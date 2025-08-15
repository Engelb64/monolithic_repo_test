/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { Services, Utils, type Lambda } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import { API } from "./api";
import { DynamoStreamClient } from "./dynamo-stream-client";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  SNS: AWS.SNS,
  OpenAPI,
});
const dynamoStreamClient = new DynamoStreamClient({ SNS: AWS.SNS });

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler((event: any, context: Lambda.ILambdaContext) => {
  const eventType = Utils.getEventType(event);
  switch (eventType) {
    case "DynamoStream":
      return dynamoStreamClient.invoke(event, context);
    default:
      return api.invoke(event, context);
  }
});
