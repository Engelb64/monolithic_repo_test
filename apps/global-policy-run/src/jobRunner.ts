import type * as aws from "aws-sdk";

import { AWSUtils, getCtx, loadConfig, type IContext, type IDependencies } from "@core/common";
import { ENVIRONMENT_VARIABLES, getEnvironmentVariable } from "@core/common/src/classes/Env";
import { CenterLogger as Logger, type ILogger } from "@core/logger";
import { SQSSeeker, type SQSSeekerConfig } from "@core/sqs";

import packageJSON from "../package.json";
import { globalPolicyRunConfigSchema } from "./schemas";
import type { GlobalPolicyRunConfig } from "./types";
import { getServiceUser } from "./utils";
import { Worker } from "./worker";

const jobRunnerName = "scheduled-job-runner-app";

/******************************************************************************************************
 ec2 app that consumes jobs from the scheduled job queue
 ******************************************************************************************************/
export class JobRunner {
  static _configFile = "job-runners/global-policy-run.json";
  static sqs: aws.SQS;
  static heartBeatTimer: number;
  static heartBeatTimeout = 86400000; // 24 hours

  // use distinct loggers so we don"t have shared state to clobber during
  // interleaved server calls
  static getLogger(endpointName?: string, env?: string) {
    const { version } = packageJSON;
    let { name } = packageJSON;

    if (endpointName) {
      name += ":" + endpointName;
    }

    const logger = new Logger(name, version);
    logger.set("env", env ?? process.env.TSID_ENVIRONMENT);
    logger.set("service", name);
    return logger;
  }

  static async getJobRunnerConfig(ctx: IContext): Promise<GlobalPolicyRunConfig> {
    const config = await ctx.queryConfig?.(JobRunner._configFile);

    return globalPolicyRunConfigSchema.parse(config);
  }

  static async getContext(
    name: string,
    params: IDependencies,
    env: string,
  ): Promise<{ config: GlobalPolicyRunConfig; ctx: IContext }> {
    const logger = JobRunner.getLogger(name, env);

    const ctx = getCtx(undefined, logger, loadConfig(env), params);

    ctx.user = getServiceUser();

    ctx.logger.info(`Config file ${ctx.config.buckets?.config}`, ctx.config);

    // merge in the Processor-specific keys
    try {
      const config = await JobRunner.getJobRunnerConfig(ctx);
      ctx.logger.info("Global Policy Runner config:", config);
      if (config.heartBeatTimeout) {
        JobRunner.heartBeatTimeout = config.heartBeatTimeout;
      }

      return {
        ctx,
        config,
      };
    } catch (error) {
      ctx.logger.error("Failed to load job runner config", { error });
      throw error;
    }
  }

  static listenHeartBeat(logger: ILogger) {
    const sinceLastBeat = Date.now() - JobRunner.heartBeatTimer;
    if (sinceLastBeat >= JobRunner.heartBeatTimeout) {
      logger.error(
        `Process is inactive for ${
          JobRunner.heartBeatTimeout / 60000
        } minutes. Killing zombie process...`,
      );

      throw new Error("Process is inactive");
    }

    setTimeout(() => JobRunner.listenHeartBeat(logger), JobRunner.heartBeatTimeout);
  }

  static async start(_parsed: unknown, params: IDependencies) {
    const env = getEnvironmentVariable(ENVIRONMENT_VARIABLES.TSID_ENVIRONMENT);
    console.log(`Starting process... in ${env}`);

    const { ctx, config } = await JobRunner.getContext(jobRunnerName, params, env);

    ctx.logger.info("Starting worker in environment:", env);
    ctx.logger.info("Using SQS:", ctx.config?.queues?.globalPolicyRun);

    JobRunner.sqs = AWSUtils.createSQS(ctx);
    JobRunner.heartBeatTimer = Date.now();

    const onCallback = () => {
      JobRunner.heartBeatTimer = Date.now();
    };

    // Start the queue seeker, which will hand off to the worker when
    // messages arrive in the outbound queue.
    const queueUrl = ctx.config?.queues?.globalPolicyRun;
    if (!queueUrl) {
      throw new Error("Missing globalPolicyRun queue URL");
    }

    const queueConfig: SQSSeekerConfig = {
      QUEUE_URL: queueUrl,
      maxMessagesPerPoll: config.maxMessagesPerPoll,
      visibilityTimeoutSeconds: config.visibilityTimeoutSeconds,
      waitTimeoutSeconds: config.waitTimeoutSeconds,
      hideMessageWhileProcessing: true,
    };

    const worker = new Worker({
      ctx,
      queue: JobRunner.sqs,
      queueURL: queueUrl,
      maxConcurrency: config.maxConcurrency,
    });

    const seeker = new SQSSeeker({
      ctx,
      config: queueConfig,
      queueService: JobRunner.sqs,
      messageProcessingService: worker,
      onFinish: onCallback,
    });

    void seeker.start();
    JobRunner.listenHeartBeat(ctx.logger);
  }
}
