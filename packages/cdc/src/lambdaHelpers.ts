import { CIDError } from "@core/common";
import { CenterLogger } from "@core/logger";

/**
 * Fetches the value of an environment variable and throws an Error if not set.
 *
 * @param {string} varName - The name of the environment variable.
 * @returns {string} - The value of the environment variable.
 * @throws {Error} - Throws an error if the environment variable is not set.
 *
 * @example
 * const dbPassword = getEnvVar('DB_PASSWORD');
 */
export function getEnvVar(varName: string): string {
  const value = process.env[varName];
  if (value === undefined || value === "") {
    throw new CIDError(`Environment variable '${varName}' is not set.`);
  }
  return value;
}

/**
 * Instantiates and configures a logger for a given environment.
 *
 * @returns {ILogger} - The configured logger instance.
 */
export function getLogger() {
  const service: string = getEnvVar("SERVICE_NAME");
  const env: string = getEnvVar("TSID_ENVIRONMENT");

  const logger = new CenterLogger(service, "");
  logger.set("env", env);
  return logger;
}
