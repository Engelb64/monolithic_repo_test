/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";
import axios from "axios";

import { S3UtilsV2, Services, type Api, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import { API } from "./lib/api";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
let dependencies = {
  axiosInstance: axios.create({ validateStatus: (status) => status < 500 }),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  s3UtilsV2: new S3UtilsV2(),
  SecretsManager: AWS.SecretsManager,
  dbClient: new DynamoDBClient(),
  SNS: AWS.SNS,
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
};
let api = new API(dependencies);

/**
 * Passes dependencies from unit test to the service.
 * @param deps { object }
 */
export function injectDependencies(deps) {
  if (!deps) throw new Error("Missing deps.");
  dependencies = deps;
  api = new API(dependencies);
}

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { common#Api.IRequest } Event sent from API Gateway to Lambda
 * @param context { Lambda.IContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: Api.IRequest, context: Lambda.ILambdaContext) => {
    return await api.invoke(event, context);
  },
);
