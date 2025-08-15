import type aws from "aws-sdk";

import { getCtx, loadConfig, type IContext } from "@core/common";
import { CenterLogger as Logger } from "@core/logger";
import { SQSSeeker } from "@core/sqs";

import packageJSON from "../package.json";
import { Worker } from "./worker";

const jobRunnerName = "scheduled-job-runner-app";

/******************************************************************************************************
 ec2 app that consumes jobs from the scheduled job queue
 ******************************************************************************************************/
export class JobRunner {
  static _configFile = "job-runner-config.json";
  static sqs: aws.SQS;
  static heartBeatTimer: number;
  static heartBeatTimeout = 900000;

  // use distinct loggers so we don"t have shared state to clobber during
  // interleaved server calls
  static getLogger(endpointName?: string, env?: string) {
    let { name } = packageJSON;
    const { version } = packageJSON;
    if (endpointName) {
      name += ":" + endpointName;
    }

    const logger = new Logger(name, version);
    logger.set("env", env ? env : process.env.TSID_ENVIRONMENT);
    logger.set("service", name);
    return logger;
  }

  static async getJobRunnerConfig(ctx: IContext): Promise<any> {
    return ctx.queryConfig(JobRunner._configFile);
  }

  static async getContext(name: string, params: any, env: string): Promise<IContext> {
    const logger = JobRunner.getLogger(name, env);

    // partial migration to cloud-libs
    // @ts-expect-error TS2345
    const ctx = getCtx(null, logger, loadConfig(env), params) as any;

    // make us useful in the logs
    ctx.user.loginID = "job-runner@centerid.com";

    ctx.logger.info(`Config file ${ctx.config.buckets.config}`, ctx.config);

    // merge in the Processor-specific keys
    try {
      ctx.config.jobRunner = await JobRunner.getJobRunnerConfig(ctx);
      ctx.logger.info("Job Runner config:", ctx.config.jobRunner);
      if (ctx.config.jobRunner.heartBeatTimeout) {
        JobRunner.heartBeatTimeout = ctx.config.jobRunner.heartBeatTimeout;
      }
    } catch (err) {
      ctx.logger.error("Failed to load job runner config", err);
      throw err;
    }
    return ctx;
  }

  static listenHeartBeat(logger) {
    const sinceLastBeat = Date.now() - JobRunner.heartBeatTimer;
    if (sinceLastBeat >= JobRunner.heartBeatTimeout) {
      logger.error(
        `Process is inactive for ${
          JobRunner.heartBeatTimeout / 60000
        } minutes. Killing zombie process...`,
      );
      process.exit(1);
    }

    setTimeout(() => JobRunner.listenHeartBeat(logger), JobRunner.heartBeatTimeout);
  }

  static async start(parsed: any, params: any) {
    const env = process.env.TSID_ENVIRONMENT;
    console.log(`Starting process... in ${env}`);

    let ctx;
    try {
      // @ts-expect-error TS2345
      ctx = await JobRunner.getContext(jobRunnerName, params, env);
    } catch (err) {
      console.log("Failed to get context", err);
      return;
    }

    ctx.logger.info("Starting worker in environment:", env);
    ctx.logger.info("Using SQS:", ctx.config.queues.importer);

    JobRunner.sqs = new ctx.params.SQS({ region: ctx.config.region });

    JobRunner.heartBeatTimer = Date.now();

    const onCallback = () => {
      JobRunner.heartBeatTimer = Date.now();
    };

    //Start the queue seeker, which will hand off to the worker when
    //messages arrive in the outbound queue.

    // TODO create new queue
    const queueConfig = {
      QUEUE_URL: ctx.config.queues.importer,
      maxMessagesPerPoll: ctx.config.maxMessagesPerPoll,
      visibilityTimeoutSeconds: ctx.config.visibilityTimeoutSeconds,
      waitTimeoutSeconds: ctx.config.waitTimeoutSeconds,
    };

    const worker = new Worker(ctx);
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

  static resetHeartBeat() {
    JobRunner.heartBeatTimer = Date.now();
  }
}
