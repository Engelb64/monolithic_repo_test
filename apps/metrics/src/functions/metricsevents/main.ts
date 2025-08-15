import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AmplitudeModule } from "../../modules/amplitude/amplitude.module";
import { AmplitudeService } from "../../modules/amplitude/amplitude.service";
import { AppModule } from "../../modules/app.module";

export const handler = async (event: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const amplitudeService = await app.select(AmplitudeModule).resolve(AmplitudeService);
  const ctx = createContext({ event, context });
  await amplitudeService.handleMetricsEventSQSMessage(ctx, event);
  await app.close();
};
