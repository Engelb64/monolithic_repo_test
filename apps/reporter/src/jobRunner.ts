import { SQS } from "aws-sdk";

import { CIDError, getCtx, loadConfig, type IContext, type IDependencies } from "@core/common";
import { CenterLogger as Logger, type ILogger } from "@core/logger";
import { SQSSeeker, type SQSSeekerConfig } from "@core/sqs";

import packageJSON from "../package.json";
import { Worker } from "./worker";

const jobRunnerName = "scheduled-job-runner-app";

/******************************************************************************************************
 ec2 app that consumes jobs from the scheduled job queue
 ******************************************************************************************************/
export class JobRunner {
  static _configFile = "job-runners/reporter.json";
  static sqs: SQS;
  static heartBeatTimer: number;
  static heartBeatTimeout = 1500000;

  // use distinct loggers so we don"t have shared state to clobber during
  // interleaved server calls
  static getLogger(endpointName?: string, env?: string) {
    let { name } = packageJSON;
    const { version } = packageJSON;
    if (endpointName) {
      name += ":" + endpointName;
    }

    const logger = new Logger(name, version);
    logger.set("env", env ?? process.env.TSID_ENVIRONMENT);
    logger.set("service", name);
    return logger;
  }

  static async getJobRunnerConfig(ctx: IContext): Promise<any> {
    return ctx.queryConfig(JobRunner._configFile);
  }

  static async getContext(name: string, params: IDependencies, env: string): Promise<IContext> {
    const logger = JobRunner.getLogger(name, env);

    // partial migration to cloud-libs
    // @ts-expect-error TS2345
    const ctx = getCtx(null, logger, loadConfig(env), params) as any;

    // make us useful in the logs
    ctx.user.loginID = "job-runner@centerid.com";
    ctx.logger.info(`AWS_ACCESS_KEY_ID ${process.env.AWS_ACCESS_KEY_ID}`);

    // merge in the Processor-specific keys
    try {
      ctx.config.jobRunner = await JobRunner.getJobRunnerConfig(ctx);
      if (ctx.config.jobRunner.heartBeatTimeout) {
        JobRunner.heartBeatTimeout = ctx.config.jobRunner.heartBeatTimeout;
      }
    } catch (err) {
      ctx.logger.error("Failed to load job runner config", { error: err });
      throw err;
    }

    return ctx;
  }

  static listenHeartBeat(logger: ILogger) {
    const sinceLastBeat = Date.now() - JobRunner.heartBeatTimer;
    if (sinceLastBeat >= JobRunner.heartBeatTimeout) {
      logger.error(
        `Process is inactive for ${
          JobRunner.heartBeatTimeout / 60000
        } minutes. Killing zombie process...`,
      );
      // eslint-disable-next-line unicorn/no-process-exit
      process.exit(1);
    }

    setTimeout(() => JobRunner.listenHeartBeat(logger), JobRunner.heartBeatTimeout);
  }

  static onFinish() {
    JobRunner.heartBeatTimer = Date.now();
  }

  static async start(params: IDependencies) {
    const env = process.env.TSID_ENVIRONMENT ?? "";
    console.log(`Starting process... in ${env}`);

    let ctx: IContext | undefined;
    try {
      ctx = await JobRunner.getContext(jobRunnerName, params, env);

      // Start the queue sucker, which will hand off to the worker when
      // messages arrive in the outbound queue.
      const queueUrl = ctx.config?.queues?.jobIn;
      if (!queueUrl) {
        throw new Error("Missing jobIn queue URL");
      }

      //Load the configuration for this environment and then verify it.
      ctx.logger.info(`Starting worker in environment '${env}', in queue: ${queueUrl}`);

      const sqsClass = ctx.params?.SQS ?? SQS;
      JobRunner.sqs = new sqsClass({ region: ctx.config?.region });

      JobRunner.heartBeatTimer = Date.now();

      const queueConfig: SQSSeekerConfig = {
        QUEUE_URL: queueUrl,
        maxMessagesPerPoll: ctx.config?.["jobRunner"]["maxMessagesPerPoll"],
        visibilityTimeoutSeconds: ctx.config?.["jobRunner"]["visibilityTimeoutSeconds"],
        waitTimeoutSeconds: ctx.config?.["jobRunner"]["waitTimeoutSeconds"],
        hideMessageWhileProcessing: true,
      };

      ctx.logger.verbose("queueConfig", { queueConfig });

      const worker = new Worker(ctx);
      const seeker = new SQSSeeker({
        ctx,
        config: queueConfig,
        queueService: JobRunner.sqs,
        messageProcessingService: worker,
        onFinish: JobRunner.onFinish.bind(JobRunner),
      });

      void seeker.start();
      JobRunner.listenHeartBeat(ctx.logger);
    } catch (err) {
      ctx?.logger.error("Error jobRunner start: ", { error: CIDError.exposeErrorProperties(err) });

      throw err;
    }
  }
}
