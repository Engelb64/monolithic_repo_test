import { DynamoDB, S3 } from "aws-sdk";
import _ from "lodash";

import { getCtx, loadConfig, type IContext, type IDependencies } from "@core/common";
import { LambdaServiceRequest } from "@core/common/src/namespaces/Services";
import { CenterLogger, type ILogger } from "@core/logger";
import * as Processor from "@core/processor-client";
import { QueueType } from "@core/sqs";

import packageJSON from "../package.json";
import { CardQueueConsumer } from "./cardQueueConsumer";
import type { QueueConsumerService } from "./queueConsumerService";
import { TransactionQueueConsumer } from "./transactionQueueConsumer";

const getDynamoDBFactory: (ctx: IContext) => DynamoDB = (ctx: IContext) => {
  return new DynamoDB({
    apiVersion: "2012-08-10",
    region: ctx.config?.region,
    httpOptions: { timeout: 10000 },
  });
};

const getDocumentClientFactory: (ctx: IContext) => DynamoDB.DocumentClient = (ctx: IContext) => {
  const dynamoDB = getDynamoDBFactory(ctx);
  return new DynamoDB.DocumentClient({
    service: dynamoDB,
  });
};

const dependencies: IDependencies = {
  Processor,
  S3,
  DocumentClientFactory: getDocumentClientFactory,
  LambdaServiceRequest,
};

// Check that the required environment variables are defined
const getEnvironment = (logger: ILogger): IContext => {
  const neededEnvVariables = [
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_REGION",
    "TSID_ENVIRONMENT",
    "QUEUE_CONSUMER_VARIANT", // this tells us which queue this version is consuming from
  ];

  const success = _.every(neededEnvVariables, (envVarName): boolean => {
    const value = process.env[envVarName];
    // don't log secrets
    if ("AWS_SECRET_ACCESS_KEY" == envVarName) {
      logger.info(`variable ${envVarName}`);
    } else {
      logger.info(`variable ${envVarName}`, value);
    }
    return _.isString(value);
  });

  if (!success) {
    logger.error(`env variables must be provided`, neededEnvVariables);
    process.exit(1);
  }

  const ctx: IContext = getCtx(
    undefined, // use the synthetic user
    new CenterLogger(packageJSON.name, packageJSON.version),
    loadConfig(),
    dependencies,
  );
  return ctx;
};

// support async calls
(async () => {
  const logger: ILogger = new CenterLogger(packageJSON.name, packageJSON.version);

  const ctx = getEnvironment(logger);

  const errorHandler = (error: Error) => {
    ctx.logger.error("queue error", { error });
  };

  const providedType = process.env.QUEUE_CONSUMER_VARIANT as QueueType;
  let service: QueueConsumerService;

  switch (providedType) {
    case QueueType.Card:
      service = new CardQueueConsumer(ctx, errorHandler);
      break;
    case QueueType.Transaction:
      service = new TransactionQueueConsumer(ctx, errorHandler);
      break;
    default:
      logger.error(`Unsupported queue type: ${providedType}. Shutting down`);
      return;
  }

  const go = () => {
    // inspect and react to the env variable on a timer
    service.checkEnabledFlag();

    ctx.logger.verbose(`heartbeat: queue consumer ${providedType} checking enabled flag`);
  };

  // create the sucker
  ctx.logger.verbose(`creating consumer for queue ${providedType} in region ${ctx.config?.region}`);
  setInterval(go, 5000);

  ctx.logger.info(`queue-consumer ${providedType} initiated`);
})();
