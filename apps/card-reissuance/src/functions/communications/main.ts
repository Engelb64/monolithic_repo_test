import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "../../modules/app.module";
import { CommunicationsModule } from "../../modules/communications/communications.module";
import { CommunicationsService } from "../../modules/communications/communications.service";

export const handler = async (event: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const communicationsService = await app
    .select(CommunicationsModule)
    .resolve(CommunicationsService);
  const ctx = createContext({ event, context });
  await communicationsService.handleSQSEvent(ctx, event);
  await app.close();
};
