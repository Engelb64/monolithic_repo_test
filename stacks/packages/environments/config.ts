import * as z from "zod";

const environmentSchema = z.object({
  REACT_APP_DD_APP_ID: z.string(),
  REACT_APP_DD_CLIENT_TOKEN: z.string(),
  REACT_APP_DD_HOST: z.string(),
  DATADOG_API_KEY: z.string(),
  DATADOG_APP_KEY: z.string(),
  SST_STAGE: z.string().optional(),
  AWS_PROFILE: z.string().optional(),
  REACT_APP_BUILD_API: z.string(),
  REACT_APP_CONSOLE_LOG_ENABLED: z.string(),
  REACT_APP_LOG_API_ENABLED: z.string(),
  REACT_APP_QBO_CLIENT_ID: z.string(),
  REACT_APP_CZ_APIKEY: z.string(),
  REACT_APP_CZ_SCRIPT_URL: z.string(),
  REACT_APP_DEVELOPER_API: z.string(),
  REACT_APP_PUSHER_APP_KEY: z.string(),
  REACT_APP_PUSHER_CLUSTER: z.string(),
  DEV_SERVICES_ACCOUNT_ID: z.string(),
  REACT_APP_LOGROCKET_KEY: z.string(),
  REACT_APP_FEATURE_FLAG_CLIENT_ID: z.string(),
  CLOUD_MIGRATION: z.string().optional(),
  REACT_APP_FRONTEGG_BASE_URL: z.string(),
  REACT_APP_FRONTEGG_CLIENT_ID: z.string(),
  REACT_APP_METRICS_API_KEY: z.string(),
});

type EnvironmentSchema = z.infer<typeof environmentSchema>;

let env: EnvironmentSchema;

const ZodError = z.ZodError<EnvironmentSchema>;

try {
  env = environmentSchema.parse(process.env);
} catch (error) {
  if (error instanceof ZodError) {
    console.error("❌ Invalid environment variables:", error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  throw error;
}

export { env };
