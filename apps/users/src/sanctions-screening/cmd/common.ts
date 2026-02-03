import { Env, getCtx, type IConfig, type IContext } from "@core/common";
import { CenterLogger, type ILogger } from "@core/logger";

/**
 * Instantiates and configures a logger for a given environment.
 *
 * @returns {ILogger} - The configured logger instance.
 */
export const getLogger = (): ILogger => {
  const service: string = getEnvVar("SERVICE_NAME");
  const env: string = getEnvVar("TSID_ENVIRONMENT");

  const logger = new CenterLogger(service, "");

  logger.set("env", env);

  return logger;
};

/**
 * Fetches the value of an environment variable.
 *
 * @param {string} varName - The name of the environment variable.
 * @returns {string} - The value of the environment variable.
 * @throws {Error} - Throws an error if the environment variable is not set.
 *
 * @example
 * const dbPassword = getEnvVar('DB_PASSWORD');
 */
export const getEnvVar = (varName: string): string => {
  const value = process.env[varName];
  if (value === undefined || value === "") {
    throw new Error(`Environment variable '${varName}' is not set.`);
  }

  return value;
};

/**
 * Gets the context with env and region needed for instantiating dynamo db.
 *
 * @param {string} logger - logger passed into context.
 * @returns {string} - The context.
 * @throws {Error} - Throws an error if the environment variable is not set.
 *
 */
export const getCtxWithBaseValues = (logger: ILogger): IContext => {
  const env: string = getEnvVar("ENV");
  const region: string = getEnvVar("REGION");

  const cfg: IConfig = {
    region: region ?? "us-west-2",
    env: Env[env.toLowerCase()],
  };

  const ctx = getCtx(undefined, logger, cfg);

  return ctx;
};
