import fs from "fs";
import dotenv from "dotenv";
import * as z from "zod";

const environmentSchema = z.object({
  PULUMI_STAGE: z.string(),
  DATADOG_API_KEY: z.string(),
  DATADOG_APP_KEY: z.string(),
  DD_HOST: z.string(),
});

type EnvironmentSchema = z.infer<typeof environmentSchema>;

let env: EnvironmentSchema;

const ZodError = z.ZodError<EnvironmentSchema>;

try {
  const envConfig = {};
  if (fs.existsSync("../../.env")) {
    const envObj = dotenv.parse(fs.readFileSync("../../.env"));
    Object.entries(envObj).forEach(([k, v]) => {
      envConfig[k] = v;
    });
  }
  env = environmentSchema.parse({ ...process.env, ...envConfig });
} catch (error) {
  if (error instanceof ZodError) {
    console.error("❌ Invalid environment variables:", error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  throw error;
}

export { env };
