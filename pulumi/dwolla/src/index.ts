import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/dwolla/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const reimbursementBatchEnabled = cfg.getBoolean("reimbursementBatchEnabled");
const reimbursementScheduleExpression = cfg.get("reimbursementScheduleExpression")!;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      DWOLLA_TRANSFER_POLLING_TIME: 11,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "dwolla",
    lambdaMemorySize: 2048,
    restConfig: {
      apiKeySource: "HEADER",
      endpointConfiguration: {
        types: "EDGE",
      },
      minimumCompressionSize: "500",
    },
    stageConfig: {
      cacheTtlInSeconds: 300,
      dataTraceEnabled: true,
      loggingLevel: "INFO",
      requireAuthorizationForCacheControl: true,
      throttlingBurstLimit: 5000,
      throttlingRateLimit: 10000,
      unauthorizedCacheControlHeaderStrategy: "SUCCEED_WITH_RESPONSE_HEADER",
      metricsEnabled: environment === "prod",
    },
  });

  new aws.lambda.EventSourceMapping("dwolla-org-sub-batch-queue-event-stream-listener", {
    batchSize: 1,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-org-sub-batch`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.EventSourceMapping("dwolla-transfer-queue-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-transfer`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.iam.RolePolicy("sqs-policy", {
    role: lambdaRole.id,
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
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-transfer-dlq`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-transfer`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-org-sub-batch-dlq`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-org-sub-batch`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sns-publish-dwolla-event", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:dwolla-event-${environment}`],
        },
      ],
    },
  });

  const dailyReimbursementBatchEventRule = new aws.cloudwatch.EventRule(
    "daily-reimbursement-batch-event-bridge-event",
    {
      isEnabled: reimbursementBatchEnabled,
      name: `dwolla-v3-0-${environment}-DailyReimbursementBatchEventBridgeEvent`,
      scheduleExpression: reimbursementScheduleExpression,
    },
  );

  new aws.lambda.Permission("invoke-daily-reimbursement-batch-event", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: dailyReimbursementBatchEventRule.arn,
  });

  new aws.cloudwatch.EventTarget("daily-reimbursement-batch-event-rule-target", {
    rule: dailyReimbursementBatchEventRule.name,
    input: JSON.stringify({ action: "dwollaReimbursementBatchEvent", source: "EventBridge" }),
    arn: lambda.arn.apply((v) => `${v}:stable`),
    targetId: `dwolla-reimbursement-batch-event-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-expenses-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sns-publish-dwolla-event-fifo", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:dwolla-event-${environment}.fifo`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("secrets-manager-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["secretsmanager:*"],
          Resource: [
            `arn:aws:secretsmanager:${awsRegion}:${accountId}:secret:${environment}-dwolla-api-*`,
          ],
        },
      ],
    },
  });
};
