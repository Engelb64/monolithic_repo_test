import { type INestApplication } from "@nestjs/common";
import { NestFactory, Reflector } from "@nestjs/core";
import { ZodValidationPipe } from "nestjs-zod";

import { AccessGuard } from "@core/nestjs-shared";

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

  app.useGlobalGuards(new AccessGuard(app.get(Reflector)));
  app.useGlobalPipes(new ZodValidationPipe());
  app.setGlobalPrefix("entitlements");

  return app;
};
