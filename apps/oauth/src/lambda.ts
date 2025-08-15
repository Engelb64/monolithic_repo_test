/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";
import axios from "axios";
import _ from "lodash";

import {
  FronteggClient,
  mapSSOConfigurationForFrontegg,
  mapSSOConfigurationForMongo,
} from "@core/auth-provider";
import { AWSUtils, Services, Utils, type Lambda } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { API } from "./api";
import { CleanUpUsedAssertions } from "./CleanUpUsedAssertions";
import { Mongo } from "./mongo";
import OpenAPI from "./swagger.json";

function getEventType(event: any) {
  const action: string = _.get(event, "action", null);
  return _.isNil(action) ? Utils.getEventType(event) : action;
}

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const dependencies = {
  axios,
  S3: AWS.S3,
  SecretsManager: AWS.SecretsManager,
  dbClient: new DynamoDBClient(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  CognitoClient: AWSUtils.createCognito(),
  OpenAPI,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  mapSSOConfigurationForFrontegg,
  mapSSOConfigurationForMongo,
  authProvider: new FronteggClient({
    clientID: process.env.FRONTEGG_API_CLIENT_ID,
    secret: process.env.FRONTEGG_API_KEY,
  }),
};
const api = new API(dependencies);
api.checkOrg = false;

const cleanUpUsedAssertions = new CleanUpUsedAssertions(packageJSON, dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: Lambda.ILambdaContext) => {
  const eventType = getEventType(event);
  try {
    switch (eventType) {
      case "cleanUpUsedAssertions":
        return await cleanUpUsedAssertions.invoke(event, context);
      default:
        return await api.invoke(event, context);
    }
  } catch (error) {
    console.error("Failed to handle oauth lambda:", { error });
    throw error;
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([await Mongo.closeInstance()]);
  }
});
