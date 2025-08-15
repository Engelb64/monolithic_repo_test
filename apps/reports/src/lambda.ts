/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { S3 } from "aws-sdk";

import { S3UtilsV2, Services, type Api, type Lambda } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import { API } from "./api";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  S3,
  s3UtilsV2: new S3UtilsV2(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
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
export const handler = wrapLambdaHandler((event: Api.IRequest, context: Lambda.ILambdaContext) => {
  return api.invoke(event, context);
});
