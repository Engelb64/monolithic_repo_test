import { SwaggerModule } from "@nestjs/swagger";

import { createNestApp } from "./app";
import { generateSwaggerDoc } from "./generateSwagger";

require("source-map-support/register");

async function bootstrap() {
  const app = await createNestApp();
  const document = generateSwaggerDoc(app);
  SwaggerModule.setup("/docs", app, document);
  await app.listen(3000);
}

// eslint-disable-next-line unicorn/prefer-top-level-await
void bootstrap();
