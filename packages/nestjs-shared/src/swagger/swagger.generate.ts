import { writeFileSync } from "fs";
import path from "path";
import { INestApplication } from "@nestjs/common";
import { SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";

export function generateSwagger(app: INestApplication, swaggerDoc: OpenAPIObject) {
  const outputPath = path.resolve(process.cwd(), "src", "swagger.json");
  writeFileSync(outputPath, JSON.stringify(swaggerDoc, null, 2), { encoding: "utf8" });
  SwaggerModule.setup("/docs", app, swaggerDoc);
}
