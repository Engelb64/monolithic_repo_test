import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createCloudLambda, createCloudQueue, env } from "@core/pulumi";

import swagger from "../../../apps/metrics/src/swagger.json";
import { createAPIAndSQSResources } from "./api";
import { AMPLITUDE_URL, METRICS_QUEUE } from "./consts";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}

const METRICS_LAMBDA_FILE_CODE_PATH = "";

const accountId = cfg.require("accountId");
const { region } = aws.config;
const slot = env.PULUMI_STAGE;
const code = "metrics";
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env", { allowedValues: ["stage", "prod"] });
const configBucket = cfg.require("configBucket");
const slotsCount = cfg.requireNumber("slotsCount", { min: 1, max: 25 });
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");
const devServiceAccountId = cfg.require("devServiceAccountId", { minLength: 12 });

export = async () => {
  const { FEATURE_FLAGS_SDK_KEY, METRICS_API_KEY } = process.env;

  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  if (!METRICS_API_KEY) {
    throw new Error(
      "METRICS_API_KEY environment variable is not set. This should come from doppler",
    );
  }

  const metricsQueue = createCloudQueue({
    accountId,
    environment,
    region,
    serviceName,
    name: METRICS_QUEUE,
  });

  const { lambda, lambdaRole } = await createAPIAndSQSResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
      FEATURE_FLAGS_SDK_KEY,
      SERVICE_NAME: serviceName,
      ENV: environment,
      AMPLITUDE_URL,
      METRICS_API_KEY,
    },
    swagger,
    slot,
    slotsCount,
    code,
    configBucket,
    baseDomain,
    slotDomain,
    queue: metricsQueue.queue,
    lambdaMemorySize: 1024,
    codePath: METRICS_LAMBDA_FILE_CODE_PATH,
    isSwaggerV3: true,
  });

  const { lambda: amplitudeSQSHandler, role: amplitudeSQSHandlerLambdaRole } =
    await createCloudLambda({
      code,
      codePath: "functions/metricsevents",
      environmentVariables: {
        AMPLITUDE_URL,
        METRICS_API_KEY,
      },
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      handler: "index.handler",
      name: "metrics-events",
      serviceName,
      slot,
      slotsCount,
    });

  new aws.iam.RolePolicy(`${serviceName}-service-lambda-get-feature-toggles-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/emails/domains-to-ignore.json`,
            `arn:aws:s3:::${configBucket}/emails/usebouncer-config.json`,
            `arn:aws:s3:::${configBucket}/comdata-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/auth0-config.json`,
            `arn:aws:s3:::${configBucket}/comdata-config.json`,
          ],
        },
        {
          Sid: "",
          Effect: "Allow",
          Action: ["sqs:*"],
          Resource: [metricsQueue.arn],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(`${serviceName}LambdaEventSourceMapping`, {
    eventSourceArn: metricsQueue.arn,
    functionName: amplitudeSQSHandler.arn,
    batchSize: 100,
    maximumBatchingWindowInSeconds: 30,
  });

  new aws.iam.RolePolicy(`${serviceName}-sqs-policy`, {
    role: amplitudeSQSHandlerLambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: metricsQueue.arn,
        },
      ],
    },
  });

  new aws.lambda.Permission(`${serviceName}-dev-services-invoke-permission`, {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });
};
