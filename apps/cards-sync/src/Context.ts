import { SQS } from "aws-sdk";

import {
  Env,
  getCtx,
  loadConfig,
  Services,
  type IContext,
  type IDependencies,
  type IUser,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { CenterLogger as Logger } from "@core/logger";
import { QueueType, SQSClient } from "@core/sqs";

import packageJSON from "../package.json";
import type { Dependency } from "./types";

const appName = "scheduled-job-runner-app";
const jobRunnerConfigFile = "job-runner-config.json";

export const getContext = async (): Promise<IContext> => {
  const env = process.env.TSID_ENVIRONMENT ?? Env.stage;
  const logger = getLogger(env);
  const dependencies = getDependencies();
  const config = loadConfig(env);

  const ctx = getCtx(undefined, logger, config, dependencies);

  ctx.user = {
    ID: "CARDS_SYNC_SERVICE",
    loginID: "cards-sync@centerid.com",
    roles: ["CR"],
  } as unknown as IUser;

  ctx.logger.info(`Config file ${ctx.config?.buckets?.config}`, ctx.config);

  if (ctx.config) {
    ctx.config["jobRunner"] = await getJobRunnerConfig(ctx);
  }

  return ctx;
};

const getLogger = (env: string): Logger => {
  const name = `${packageJSON.name}:${appName}`;
  const logger = new Logger(name, packageJSON.version);

  logger.set("env", env);
  logger.set("service", name);

  return logger;
};

const getJobRunnerConfig = async (ctx: IContext): Promise<unknown> => {
  try {
    if (!ctx.queryConfig) {
      return;
    }

    const jobRunnerConfig: unknown = await ctx.queryConfig(jobRunnerConfigFile);

    ctx.logger.info(`Job runner config file ${jobRunnerConfigFile}`, jobRunnerConfig);

    return jobRunnerConfig;
  } catch (err) {
    ctx.logger.error(`Failed to load job runner config file ${jobRunnerConfigFile}`, err);
    throw err;
  }
};

const getDependencies = (): IDependencies => {
  return {
    SQS,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    dbClient: new DynamoDBClient(),
    featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
    EmailProcessorQueueClient: new SQSClient({
      type: QueueType.EmailsProcessor,
      name: "email-processor",
      overrideName: `emails-processor_${process.env.TSID_ENVIRONMENT}`,
    }),
    NotificationsProcessorQueueClient: new SQSClient({
      type: QueueType.EmailsProcessor,
      name: "notification-processor",
      overrideName: `notifications-processor_${process.env.TSID_ENVIRONMENT}`,
    }),
  };
};
