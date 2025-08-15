/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";
import _ from "lodash";

import { FeatureTogglesV2, S3UtilsV2, Services, Utils, type Api, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { API } from "./api";
import { CardBalanceSync } from "./CardBalanceSync";
import { CardsLimitChange } from "./CardsLimitChange";
import { CardsStatusChange } from "./CardsStatusChange";
import { DeleteCardRequests } from "./DeleteCardRequests";
import { DimensionSync } from "./DimensionSync";
import { EventStore } from "./EventStore";
import { ExpenseConsistencyChecker } from "./ExpenseConsistencyChecker";
import { GlobalPolicyRun } from "./GlobalPolicyRun";
import { NotificationChecker } from "./NotificationCheck";
import { SNSService } from "./snsService";
import OpenAPI from "./swagger.json";
import VirtualCardsExportStarter from "./VirtualCardsExportStarter";

function getEventType(event: any) {
  const action: string | null = event?.action ?? null;
  return _.isNil(action) ? Utils.getEventType(event) : action;
}

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const dependencies = {
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  FeatureTogglesV2,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  SNS: AWS.SNS,
  SQS: AWS.SQS,
  CloudWatchEvents: AWS.CloudWatchEvents,
  s3UtilsV2: new S3UtilsV2(),
  OpenAPI,
};
const snsService = new SNSService(packageJSON, dependencies);
const globalPolicyRun = new GlobalPolicyRun(packageJSON, dependencies);
const dimensionSync = new DimensionSync(packageJSON, dependencies);
const expenseConsistencyChecker = new ExpenseConsistencyChecker(packageJSON, dependencies);
const notificationChecker = new NotificationChecker(packageJSON, dependencies);
const cardBalanceSync = new CardBalanceSync(packageJSON, dependencies);
const cardsLimitChange = new CardsLimitChange(packageJSON, dependencies);
const cardsStatusChange = new CardsStatusChange(packageJSON, dependencies);
const deleteCardRequests = new DeleteCardRequests(packageJSON, dependencies);
const virtualCardsExportStarter = new VirtualCardsExportStarter(packageJSON, dependencies);
const api = new API(dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler((event: Api.IRequest, context: Lambda.ILambdaContext) => {
  const eventType = getEventType(event);
  switch (eventType) {
    case "EventBusEvent": // receive SNS by SNS events published by other services
      return snsService.invoke(event, context);
    case "globalPolicyRun": // cloudWatch event to trigger bulk global expense policy run job
      return globalPolicyRun.invoke(event, context);
    case "notificationCheck":
      return notificationChecker.invoke(event, context);
    case "triggerExpenseConsistencyCheck":
      return expenseConsistencyChecker.invoke(event, context);
    case "dimensionSync":
      return dimensionSync.invoke(event, context);
    case "cardBalanceSync":
      return cardBalanceSync.invoke(event, context);
    case "cardsLimitChange":
      return cardsLimitChange.invoke(event, context);
    case "cardsChangeStatus":
      return cardsStatusChange.invoke(event, context);
    case "exportVirtualCards":
      return virtualCardsExportStarter.invoke(event, context);
    case "deleteCardRequests":
      return deleteCardRequests.invoke(event, context);
    default:
      return api.invoke(event, context);
  }
});
