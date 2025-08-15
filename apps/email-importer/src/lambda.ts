/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { S3Event } from "aws-lambda";
import * as AWS from "aws-sdk";

import { Services, type IDependencies, type ILambdaContext } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import EmailImporter from "./lib/EmailImporter";
import OpenAPI from "./swagger.json";

let dependencies: IDependencies = {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  SNS: AWS.SNS,
  OpenAPI,
};

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
let importer = new EmailImporter(packageJSON, dependencies);

/** exported for unit tests */
export function injectDependencies(deps?: IDependencies) {
  if (!deps) throw new Error("Missing deps.");
  dependencies = deps;
  importer = new EmailImporter(packageJSON, dependencies);
}

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: S3Event, context: ILambdaContext) => {
  return await importer.invoke(event, context);
});
