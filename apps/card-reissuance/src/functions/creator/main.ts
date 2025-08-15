import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "../../modules/app.module";
import { ReissuanceCreatorModule } from "../../modules/creator/reissuanceCreator.module";
import { ReissuanceCreatorService } from "../../modules/creator/reissuanceCreator.service";

export const handler = async (event: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const reissuanceCreatorService = await app
    .select(ReissuanceCreatorModule)
    .resolve(ReissuanceCreatorService);
  const ctx = createContext({ event, context });
  await reissuanceCreatorService.handleEvent(ctx, event);
  await app.close();
};
