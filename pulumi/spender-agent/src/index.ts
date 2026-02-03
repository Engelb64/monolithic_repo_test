import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/spender-agent/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const receiptsBucket = cfg.require("receiptsBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "spender-agent",
    lambdaMemorySize: 1024,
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

  new aws.iam.RolePolicy("lambda-get-config-file-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/ocr-third-party-config.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("receipts-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:CopyObject", "s3:DeleteObject"],
          Resource: [`arn:aws:s3:::${receiptsBucket}`, `arn:aws:s3:::${receiptsBucket}/*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  const receiptImageTransmissionJob = new aws.cloudwatch.EventRule(
    "receipt-image-transmission-job",
    {
      description: "Asynchronously sends receipt images to 3rd party OCR services to be parsed",
      name: `ReceiptImageTransmissionJob_${environment}`,
      scheduleExpression: "cron(0/1 * * * ? *)",
    },
  );

  new aws.cloudwatch.EventTarget(
    "receipt-image-transmission-target",
    {
      arn: lambda.arn.apply((v) => `${v}:stable`),
      input: JSON.stringify({ action: "transmitReceiptImages" }),
      rule: receiptImageTransmissionJob.name,
      targetId: "ReceiptImageTransmissionJob",
    },
    {
      deleteBeforeReplace: true,
    },
  );

  const receiptDataReceiverJob = new aws.cloudwatch.EventRule("receipt-data-receiver-job", {
    description: "Asynchronously queries 3rd party OCR services for parsed receipt metadata",
    name: `ReceiptDataReceiverJob_${environment}`,
    scheduleExpression: "cron(0/1 * * * ? *)",
  });

  new aws.cloudwatch.EventTarget(
    "receipt-data-receiver-target",
    {
      arn: lambda.arn.apply((v) => `${v}:stable`),
      input: JSON.stringify({ action: "receiveReceiptData" }),
      rule: receiptDataReceiverJob.name,
      targetId: "DataReceiverJob",
    },
    {
      deleteBeforeReplace: true,
    },
  );

  const receiptMatchingJob = new aws.cloudwatch.EventRule("receipt-matching-job", {
    description: "Asynchronously attempts to match receipts with expenses",
    name: `ReceiptMatchingJob_${environment}`,
    scheduleExpression: "cron(0/1 * * * ? *)",
  });

  new aws.cloudwatch.EventTarget(
    "receipt-matching-target",
    {
      arn: lambda.arn.apply((v) => `${v}:stable`),
      input: JSON.stringify({ action: "matchReceipts" }),
      rule: receiptMatchingJob.name,
      targetId: "ReceiptMatchingJob",
    },
    {
      deleteBeforeReplace: true,
    },
  );

  new aws.lambda.Permission("invoke-receipt-image-transmission-job-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: receiptImageTransmissionJob.arn,
  });

  new aws.lambda.Permission("invoke-receipt-data-receiver-job-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: receiptDataReceiverJob.arn,
  });

  new aws.lambda.Permission("invoke-receipt-matching-job-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: receiptMatchingJob.arn,
  });

  new aws.iam.RolePolicy("spend-data-table-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/SpendData_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/SpendData_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sns-publish-to-platform-endpoint-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase_Stage`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase_Dev`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS_STAGE`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS_DEV`,
          ],
        },
      ],
    },
  });
};
