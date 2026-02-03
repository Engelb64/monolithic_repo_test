/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2022 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

import * as Auth0 from "auth0";
import * as AWS from "aws-sdk";

import { FronteggClient } from "@core/auth-provider";
import {
  AWSUtils,
  S3UtilsV2,
  SecretsUtils,
  Services,
  type Api,
  type IDependencies,
  type Lambda,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MetricEventsClient } from "@core/metric-events/src/server/gateways/legacy";
import * as Processor from "@core/processor-client";
import { QueueType, SQSClient } from "@core/sqs";

import { API } from "./api";
import { EventStore } from "./EventStore";
import OpenAPI from "./swagger.json";

const metricEvents = new MetricEventsClient(process.env.METRICS_API_KEY);

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const dependencies: IDependencies = {
  Auth0,
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  LambdaApiRequest: Services.LambdaApiRequest,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  Processor,
  SecretsUtils: new SecretsUtils(),
  S3: AWS.S3,
  SNS: AWS.SNS,
  SQS: AWS.SQS,
  // @ts-expect-error TS2345
  s3UtilsV2: new S3UtilsV2(null, { httpOptions: { timeout: 300000 } }),
  CognitoClient: AWSUtils.createCognito(),
  OpenAPI,
  featureFlags: new LaunchDarklyClient({
    apiKey: process.env.FEATURE_FLAGS_API_KEY,
    sdkKey: process.env.FEATURE_FLAGS_SDK_KEY,
  }),
  authProvider: new FronteggClient({
    clientID: process.env.FRONTEGG_API_CLIENT_ID,
    secret: process.env.FRONTEGG_API_KEY,
  }),
  metricEvents,
  SanctionScreeningSQSClient: new SQSClient({
    type: QueueType.SanctionScreeningProcessor,
    name: "SanctionScreeningProcessor",
    overrideName: `cid-${process.env.ENV}-sanction-screening-processor`,
    noEnvelope: true,
  }),
};
const api = new API(dependencies);

/**
 * This method will be the entry point into the service. It is invoked by the Lambda runtime.
 */
async function wrappedHandler(event: Api.IRequest, context: Lambda.ILambdaContext) {
  try {
    return await api.invoke(event, context);
  } finally {
    await metricEvents.flush().promise;
  }
}

export const handler = wrapLambdaHandler(wrappedHandler);
