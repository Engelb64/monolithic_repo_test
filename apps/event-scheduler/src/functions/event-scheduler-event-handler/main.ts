// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { wrapLambdaHandler } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "../../modules/app.module";
import { CreateScheduledEventDto } from "../../modules/event-scheduler/dto/create-scheduled-event.dto";
import { EventSchedulerModule } from "../../modules/event-scheduler/event-scheduler.module";
import { EventSchedulerService } from "../../modules/event-scheduler/event-scheduler.service";

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(async (payload: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const eventSchedulerService = await app
    .select(EventSchedulerModule)
    .resolve(EventSchedulerService);
  const records = payload.Records ?? [];

  for (const record of records) {
    const ctx = createContext({ event: record, context });
    if (record.body) {
      await eventSchedulerService.handleScheduledEvent(
        ctx,
        JSON.parse(record.body) as { event: CreateScheduledEventDto; user: any },
      );
    }
  }
  await app.close();
});
