import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createCloudLambda, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/analytics/src/swagger.json";

const cfg = new pulumi.Config();

const code = "analytics";
const slot = env.PULUMI_STAGE;
const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { TINYBIRD_BASE_URL, TINYBIRD_TOKEN } = process.env;
  if (!TINYBIRD_BASE_URL) {
    throw new Error(
      "TINYBIRD_BASE_URL environment variable is not set. This should come from doppler",
    );
  }
  if (!TINYBIRD_TOKEN) {
    throw new Error(
      "TINYBIRD_TOKEN environment variable is not set. This should come from doppler",
    );
  }

  const { lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      TINYBIRD_TOKEN,
      TINYBIRD_BASE_URL,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot,
    code,
    isSwaggerV3: true,
  });

  const { id: lambdaRoleId } = lambdaRole;

  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
      ],
    },
  });

  const tinyBirdDLQ = new aws.sqs.Queue("tinybird-dlq", {
    name: `cid-${environment}-tinybird-dlq`,
    visibilityTimeoutSeconds: 300,
  });

  const tinyBirdExpenseQueue = new aws.sqs.Queue("tinybird-expenses-queue", {
    name: `cid-${environment}-tinybird-expenses-queue`,
    visibilityTimeoutSeconds: 300,
    redrivePolicy: tinyBirdDLQ.arn.apply((arn) =>
      JSON.stringify({
        deadLetterTargetArn: arn,
        maxReceiveCount: 5,
      }),
    ),
  });

  new aws.sqs.QueuePolicy("tinybird-expenses-queue-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [tinyBirdExpenseQueue.arn],
        },
      ],
    },
    queueUrl: tinyBirdExpenseQueue.url,
  });

  const { lambda: tinyBirdExpenseSQSHandler, role: tinyBirdExpenseSQSHandlerLambdaRole } =
    await createCloudLambda({
      code,
      codePath: "functions/tinybird-expenses",
      environmentVariables: {
        TINYBIRD_TOKEN,
        TINYBIRD_BASE_URL,
      },
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      handler: "index.handler",
      name: "tinybird-expenses",
      serviceName: "analytics",
      slot,
      slotsCount,
    });

  const rolePolicy = new aws.iam.RolePolicy("sqs-policy", {
    role: tinyBirdExpenseSQSHandlerLambdaRole.name,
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
          Resource: [tinyBirdExpenseQueue.arn],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "tinybird-expenses-queue-event-stream-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: tinyBirdExpenseQueue.arn,
      functionName: tinyBirdExpenseSQSHandler.arn.apply((v: string) => `${v}:stable`),
    },
    {
      dependsOn: [tinyBirdExpenseSQSHandler, rolePolicy],
    },
  );
};
