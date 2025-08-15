/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import serverlessExpress from "@codegenie/serverless-express";
import type { Context, Handler } from "aws-lambda";

import { wrapLambdaHandler } from "@core/logger";

import { createNestApp } from "./app";

require("source-map-support/register");

let cachedServer: Handler;

async function bootstrap() {
  if (!cachedServer) {
    const nestApp = await createNestApp();
    await nestApp.init();
    const expressApp = nestApp.getHttpAdapter().getInstance();

    cachedServer = serverlessExpress({ app: expressApp });
  }

  return cachedServer;
}

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: any, context: Context, callback: any) => {
  const server = await bootstrap();
  return server(event, context, callback);
});
