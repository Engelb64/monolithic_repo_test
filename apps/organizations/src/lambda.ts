/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import AWS from "aws-sdk";

import { FronteggClient } from "@core/auth-provider";
import { Services, Utils, type ILambdaContext } from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { QueueType, SQSClient } from "@core/sqs";

import packageJSON from "../package.json";
import { API } from "./api";
import CreditStatementsVerifier from "./CreditStatementsVerifier";
import { Mongo } from "./mongo";
import { S3Service } from "./s3Service";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/

const dependencies = {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  SecretsManager: AWS.SecretsManager,
  S3: AWS.S3,
  SQSClient,
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ apiKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  authProvider: new FronteggClient({
    clientID: process.env.FRONTEGG_API_CLIENT_ID,
    secret: process.env.FRONTEGG_API_KEY,
  }),
  CardReissuanceClient: new SQSClient({
    type: QueueType.CardProgram,
    name: "card-reissuance-card-program",
    overrideName: `card-reissuance-card-program_${process.env.TSID_ENVIRONMENT}`,
  }),
};

const creditStatementsVerifier = new CreditStatementsVerifier(packageJSON, dependencies);
const api = new API(dependencies);
const s3Service = new S3Service({
  S3: AWS.S3,
});

function getEventType(event: any) {
  const action: string = event?.action ?? null;
  if (action !== null) {
    return action;
  } else if (event?.Records?.[0]?.s3) {
    return "S3";
  } else {
    return Utils.getEventType(event);
  }
}

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: ILambdaContext) => {
  const eventType = getEventType(event);
  try {
    if (eventType === "verifyStatements") {
      // CloudWatch event to trigger credit statements vafification
      context.callbackWaitsForEmptyEventLoop = false;
      return await creditStatementsVerifier.invoke(event, context);
    }
    if (eventType === "S3") {
      for (const record of event.Records) {
        if (record.eventName?.startsWith("ObjectCreated")) {
          return await s3Service.invoke(event, context);
        }
      }
    } else {
      return await api.invoke(event, context);
    }
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([Mongo.closeInstance()]);
  }
});
