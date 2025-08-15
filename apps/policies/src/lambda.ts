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
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";

import { API } from "./api";
import { ElasticClient } from "./Elastic";
import { EventStore } from "./EventStore";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  S3: AWS.S3,
  SNS: AWS.SNS,
  SQS: AWS.SQS,
  // @ts-expect-error TS2345
  s3UtilsV2: new S3UtilsV2(null, { httpOptions: { timeout: 300000 } }),
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ apiKey: process.env.FEATURE_FLAGS_SDK_KEY }),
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
  const elasticClient = new ElasticClient("elastic/actions-multiset-elastic-config.json");

  try {
    api.injectDependency<any>("ElasticClient", elasticClient);
    api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

    return await api.invoke(event, context);
  } catch (err) {
    const errorMessage = `Failed to execute policies lambda: ${JSON.stringify(err, null, 4)}`;
    throw errorMessage;
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoInstance.close(), elasticClient.closeConnection()]);
  }
});
