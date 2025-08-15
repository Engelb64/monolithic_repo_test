/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";
import * as dwolla from "dwolla-v2";

import { SecretsUtils, Services, type IDependencies, type ILambdaContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";
import { MongoInstance } from "@core/mongo";
import { QueueType, SQSClient } from "@core/sqs";

import { API } from "./api";
import { MongoDwollaTransfer } from "./MongoDwollaTransfer";
import OpenAPI from "./swagger.json";

export type IDwollaDependencies = Omit<IDependencies, "SNS"> & {
  DwollaClient: (p) => dwolla.Client;
  /** IDependencies expects this to be the SNS class object, but this service uses an instantiated copy */
  SNS: AWS.SNS;
};

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  DwollaClient: (p) => new dwolla.Client(p),
  DwollaTransferClient: new SQSClient({ type: QueueType.DwollaTransfer, name: "dwolla-transfer" }),
  DwollaOrgSubBatchClient: new SQSClient({
    type: QueueType.DwollaOrgSubBatch,
    name: "dwolla-org-sub-batch",
  }),
  dbClient: new DynamoDBClient(),
  SecretsUtils: new SecretsUtils(),
  SNS: new AWS.SNS({
    region: "us-west-2",
    apiVersion: "2010-03-31",
  }),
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
export const handler = wrapLambdaHandler(async (event: unknown, context: ILambdaContext) => {
  // Safe to ignore errors. We don't want them to interfere with the return value.
  api.injectDependency<unknown>("MongoInstance", new MongoInstance(undefined, "Center"));

  try {
    return await api.invoke(event, context);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoDwollaTransfer.closeInstance()]);
  }
});
