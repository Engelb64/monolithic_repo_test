/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { S3UtilsV2, Services, type Lambda } from "@core/common";
import { ForeignCurrencyClient } from "@core/currency";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import { API } from "./api";
import { CIDElasticClient } from "./Elastic";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  dbClient: new DynamoDBClient(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  S3: AWS.S3,
  SNS: AWS.SNS,
  s3UtilsV2: new S3UtilsV2(),
  ForeignCurrencyClient,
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
export const handler = wrapLambdaHandler(async (event: any, context: Lambda.ILambdaContext) => {
  const elasticClient = new CIDElasticClient();
  api.injectDependency<any>("ElasticClient", elasticClient);
  try {
    return await api.invoke(event, context);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([await elasticClient.closeConnection()]);
  }
});
