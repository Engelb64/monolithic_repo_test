/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { S3UtilsV2, Services, Utils, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { API } from "./api";
import { type ExtendedS3Event } from "./interfaces";
import { MongoSftp } from "./MongoSftp";
import { Service } from "./service";
import { SNSService } from "./SNSService";
import OpenAPI from "./swagger.json";

const dependecies = {
  dbClient: new DynamoDBClient(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  SFTP: AWS.Transfer,
  s3UtilsV2: new S3UtilsV2(),
  OpenAPI,
};

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const api = new API(dependecies);

const service = new Service(dependecies);

const snsService = new SNSService(packageJSON, dependecies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: ExtendedS3Event, context: Lambda.ILambdaContext) => {
    try {
      const eventType = Utils.getEventType(event);
      switch (eventType) {
        case "EventBusEvent":
          return await snsService.invoke(event, context);
        case "EventBridgeEvent":
          return await service.removeExpiredFiles(event.expiredDays, context);
        default:
          if (event?.Records) {
            // handle S3 put event
            return await service.invoke(event, context);
          }
          return await api.invoke(event, context);
      }
    } finally {
      // Safe to ignore errors. We don't want them to interfere with the return value.
      await Promise.allSettled([MongoSftp.closeInstance()]);
    }
  },
);
