import { type INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { addAPIGatewayExtensions, AUTHORIZER_AUTH_KEY, generateSwagger } from "@core/nestjs-shared";

import { createNestApp } from "./app";

export const generateSwaggerDoc = (app: INestApplication) => {
  const options = new DocumentBuilder()
    .setTitle("Insights view configurator API")
    .setDescription("An API for managing views for insights.")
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
    .addTag("Insights view configurator", "Manage views")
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
