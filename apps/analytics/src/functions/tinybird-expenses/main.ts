// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { wrapLambdaHandler } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "../../modules/app.module";
import { TinybirdModule } from "../../modules/tinybird/tinybird.module";
import { TinybirdService } from "../../modules/tinybird/tinybird.service";

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (event: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const tinyBirdService = await app.select(TinybirdModule).resolve(TinybirdService);
  const ctx = createContext({ event, context });
  await tinyBirdService.handleExpenseSQSMessage(ctx, event);
  await app.close();
});
