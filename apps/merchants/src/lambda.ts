/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { S3UtilsV2, Services, type ILambdaContext } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";
import { PlaidClientFactory } from "@core/plaid";
import { QueueType, SQSClient } from "@core/sqs";

import { API } from "./api";
import OpenAPI from "./swagger.json";

const api = new API({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  s3UtilsV2: new S3UtilsV2(),
  MerchantLogoUpdateClient: new SQSClient({
    type: QueueType.Merchants,
    name: "merchant-logo-update",
  }),
  OpenAPI,
  PlaidClientFactory: new PlaidClientFactory(),
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: unknown, context: ILambdaContext) => {
  api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

  try {
    return await api.invoke(event, context);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoInstance.close()]);
  }
});
