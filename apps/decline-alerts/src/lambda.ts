// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { Services, type Lambda } from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { SNSService } from "./snsService";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const snsService = new SNSService(packageJSON, {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  S3: AWS.S3,
  SNS: AWS.SNS,
});

//
//This method is the entry point into the service. It is invoked by the Lambda runtime.
//
/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: Lambda.ILambdaContext) => {
  return await snsService.invoke(event, context);
});
