/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import {
  S3UtilsV2,
  Services,
  Utils,
  type Api,
  type IDependencies,
  type Lambda,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import ReceiptDataReceiver from "./lib/jobs/ReceiptDataReceiver";
import ReceiptImageTransmitter from "./lib/jobs/ReceiptImageTransmitter";
import ReceiptMatcher from "./lib/jobs/ReceiptMatcher";
import Tabscanner from "./lib/ocr-clients/Tabscanner";
import { API } from "./lib/services/api";
import OpenAPI from "./swagger.json";

let dependencies: IDependencies = {
  CloudWatchEvents: AWS.CloudWatchEvents,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  ReceiptParsingService: Tabscanner,
  S3: AWS.S3,
  ServiceName: "tabscanner",
  SNS: AWS.SNS,
  dbClient: new DynamoDBClient(),
  s3UtilsV2: new S3UtilsV2(),
  OpenAPI,
};
let receiptDataService = new ReceiptDataReceiver(packageJSON, dependencies);
let receiptImageService = new ReceiptImageTransmitter(packageJSON, dependencies);
let receiptMatcherService = new ReceiptMatcher(packageJSON, dependencies);
let api = new API(dependencies);

/**
 * Passes dependencies from unit test to the service.
 * @param deps { object }
 */
export function injectDependencies(deps) {
  if (!deps) throw new Error("Missing deps.");
  dependencies = deps;
  api = new API(dependencies);
  receiptDataService = new ReceiptDataReceiver(packageJSON, dependencies);
  receiptImageService = new ReceiptImageTransmitter(packageJSON, dependencies);
  receiptMatcherService = new ReceiptMatcher(packageJSON, dependencies);
}

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { Api.IRequest } Event sent from API Gateway or EventBridge to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: Api.IRequest, context: Lambda.ILambdaContext) => {
    // Duck typing for EventBridgeEvent to grab the action directly.
    const eventType = (event as { action?: string })?.action ?? Utils.getEventType(event);

    switch (eventType) {
      case "transmitReceiptImages":
        return await receiptImageService.invoke(event, context);
      case "receiveReceiptData":
        return await receiptDataService.invoke(event, context);
      case "matchReceipts":
        return await receiptMatcherService.invoke(event, context);
      default:
        return await api.invoke(event, context);
    }
  },
);
