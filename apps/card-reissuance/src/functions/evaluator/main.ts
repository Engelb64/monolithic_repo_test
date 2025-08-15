import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";

import { createContext } from "@core/nestjs-shared/src/context/utils";

import { AppModule } from "../../modules/app.module";
import { OrgEvaluatorModule } from "../../modules/evaluator/orgEvaluator.module";
import { OrgEvaluatorService } from "../../modules/evaluator/orgEvaluator.service";

export const handler = async (event: SQSEvent, context: Context) => {
  const app = await NestFactory.create(AppModule);
  const orgEvaluatorService = await app.select(OrgEvaluatorModule).resolve(OrgEvaluatorService);
  const ctx = createContext({ event, context });
  await orgEvaluatorService.handleEvent(ctx, event);
  await app.close();
};
