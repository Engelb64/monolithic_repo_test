import type { EnvironmentName } from "../../shared";

export const LAMBDA_HANDLER = "index.handler";
export const DATADOG_SITE = "us5.datadoghq.com";
export const DATADOG_API_HOST = `api.${DATADOG_SITE}`;

/**
 * Please keep in sync with stacks/shared/datadog.ts
 * @see https://github.com/DataDog/datadog-lambda-js/releases
 * Make sure the dd-trace version mentioned in the release matches what we
 * use in package.json.
 */
export const DATADOG_LAMBDA_JS_VERSION = "129";

/**
 * Please keep in sync with stacks/shared/datadog.ts
 * @see https://github.com/DataDog/datadog-lambda-extension/releases
 */
export const DATADOG_LAMBDA_EXTENSION_VERSION = "65";

export type DatadogEnvVars = {
  DD_API_KEY: string;
  DD_CAPTURE_LAMBDA_PAYLOAD: string;
  DD_ENV: EnvironmentName;
  DD_GIT_COMMIT_SHA: string;
  DD_GIT_REPOSITORY_URL: string;
  DD_INJECTION_ENABLED: string;
  DD_LAMBDA_HANDLER: string;
  DD_LOGS_ENABLED: string;
  DD_LOGS_INJECTION: string;
  DD_SERVICE: string;
  DD_SITE: string;
  DD_TAGS: string;
  DD_TRACE_ENABLED: string;
  DD_VERSION: string;
  DD_INJECT_FORCE?: string;
  DD_PROFILING_ENABLED?: string;
  DD_TRACE_DEBUG?: string;
};
