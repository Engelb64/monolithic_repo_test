import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { VALIDATION_PIPE_OPTIONS } from "@core/nestjs-shared";

import { AppModule } from "./modules/app.module";

export const createNestApp = async () => {
  const app = await NestFactory.create<INestApplication>(AppModule, {
    cors: true,
  });

  app.getHttpAdapter().getInstance().disable("x-powered-by");
  app.use((req, res, next) => {
    res.removeHeader("Server");
    next();
  });

  app.useGlobalPipes(new ValidationPipe(VALIDATION_PIPE_OPTIONS));
  app.setGlobalPrefix("insightsviewconfigurator");
  return app;
};
