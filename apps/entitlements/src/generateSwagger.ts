import { type INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { patchNestJsSwagger } from "nestjs-zod";

import { addAPIGatewayExtensions, AUTHORIZER_AUTH_KEY, generateSwagger } from "@core/nestjs-shared";

import { createNestApp } from "./app";

patchNestJsSwagger();

export const generateSwaggerDoc = (app: INestApplication) => {
  const options = new DocumentBuilder()
    .setTitle("Entitlements API")
    .setDescription("An API for managing roles and permissions entitlements.")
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
    .addTag("entitlements", "Manage Entitlements")
    .addTag("roles", "Manage Roles")
    .addTag("permissions", "Manage Permissions")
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
