import { local } from "@pulumi/command";
import { isDryRun } from "@pulumi/pulumi/runtime";

import { env } from "../../environments";
import { commitSha, repositoryURL, resolveEnvironmentName } from "../../shared";
import { DATADOG_API_HOST, DATADOG_SITE, LAMBDA_HANDLER, type DatadogEnvVars } from "./types";

// Define an interface for the input parameters
type DatadogEnvVarsInput = {
  environment: string;
  service: string;
  stage: string;
  /** Marked as optional since it has a default value */
  handler?: string;
  /** Suffix added for services nested inside of others (e.g. expense-type-recommender) */
  nestedService?: string;
};

/**
 * Generates the environment variables for Datadog.
 *
 * @param {DatadogEnvVarsInput} input - The input object containing the environment, service, stage, and optionally the handler.
 * @returns {Record<string, pulumi.Input<string>>} An object containing the environment variables for Datadog.
 */
export const getDatadogEnvVars = ({
  environment,
  service,
  stage,
  handler = LAMBDA_HANDLER, // Default value for handler
  nestedService,
}: DatadogEnvVarsInput): DatadogEnvVars => {
  const envName = resolveEnvironmentName(environment);
  const gitCommitSha = commitSha();
  return {
    DD_SITE: DATADOG_SITE,
    DD_API_KEY: env.DATADOG_API_KEY,
    DD_ENV: envName,
    DD_VERSION: gitCommitSha,
    DD_SERVICE: nestedService ? `${service}-${nestedService}` : service,
    DD_GIT_COMMIT_SHA: gitCommitSha,
    DD_GIT_REPOSITORY_URL: repositoryURL(envName),
    DD_TAGS: `stage:${stage}`,
    DD_LAMBDA_HANDLER: handler,
    DD_LOGS_ENABLED: String(true),
    DD_LOGS_INJECTION: String(true),
    DD_CAPTURE_LAMBDA_PAYLOAD: String(true),
    // DD_PROFILING_ENABLED: String(true), // would like to turn this on but it makes things crash
    DD_TRACE_ENABLED: String(true),
    DD_INJECTION_ENABLED: String(true),
    // DD_INJECT_FORCE: String(true), // Should not need to force
    // DD_TRACE_DEBUG: String(true), // Enable for debugging. DO NOT COMMIT!
  };
};

/** Upload un-minified source maps to datadog for  */
export const uploadSourcemaps = ({
  datadogEnvVars,
  pathPrefix,
  distDir = "dist/",
}: {
  /** datadog env variables from getDatadogEnvVars() */
  datadogEnvVars: DatadogEnvVars;
  /** pathPrefix should be / for lambdas or /assets for web apps */
  pathPrefix: "/" | "/assets";
  /** Relative path to the code's dist/ directory */
  distDir?: string;
}) => {
  if (isDryRun()) {
    return null;
  }

  if (!datadogEnvVars.DD_API_KEY || !datadogEnvVars.DD_SERVICE) {
    return null;
  }

  return local.runOutput({
    command: `datadog-ci sourcemaps upload ${distDir} --service=${datadogEnvVars.DD_SERVICE} --release-version=${datadogEnvVars.DD_GIT_COMMIT_SHA} --minified-path-prefix=${pathPrefix}`,
    dir: ".",
    environment: {
      DATADOG_SITE,
      DATADOG_API_HOST,
      DATADOG_API_KEY: datadogEnvVars.DD_API_KEY,
    },
  });
};
