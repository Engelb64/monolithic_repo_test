import { type INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { addAPIGatewayExtensions, AUTHORIZER_AUTH_KEY, generateSwagger } from "@core/nestjs-shared";

import { createNestApp } from "./app";

export const generateSwaggerDoc = (app: INestApplication) => {
  const options = new DocumentBuilder()
    .setTitle("Metrics API")
    .setDescription("An API for tracking events.")
    .setContact("Center Inc.", "https://getcenter.com", "support@getcenter.com")
    .setVersion("3.0")
    .addBearerAuth(
      {
        description: "Please enter token in following format: Bearer + JWT",
        bearerFormat: "bearer",
        scheme: "bearer",
        type: "http",
      },
      AUTHORIZER_AUTH_KEY,
    )
    .addTag("Metrics", "Manage Events")
    .build();
  return addAPIGatewayExtensions(
    SwaggerModule.createDocument(app, options, { ignoreGlobalPrefix: true }),
  );
};

const generate = async () => {
  const app = await createNestApp();
  const swaggerDoc = generateSwaggerDoc(app);
  generateSwagger(app, swaggerDoc);
};

void generate();
