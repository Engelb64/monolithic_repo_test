/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Context, SQSEvent } from "aws-lambda";

import { IApiResponse } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "./app.module";
import { SQSMessageHandlerService } from "./modules/sqs-message-handler.service";

require("source-map-support/register");
let cachedServer: INestApplication;

async function bootstrap() {
  if (!cachedServer) {
    const nestApp = await NestFactory.create(AppModule);

    await nestApp.init();
    cachedServer = nestApp;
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
export const handler = wrapLambdaHandler(
  async (event: SQSEvent, context: Context): Promise<IApiResponse> => {
    const app = await bootstrap();
    const ctx = createContext({ context, event });
    const appService = app.get(SQSMessageHandlerService, { strict: false });
    return await appService.handleMessage(ctx, event);
  },
);
