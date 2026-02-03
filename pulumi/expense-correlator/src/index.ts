import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createCloudLambda, env } from "@core/pulumi";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);

export = async () => {
  const { lambda, role } = await createCloudLambda({
    region: awsRegion,
    accountId,
    environment,
    configBucket,
    code: "expense-correlator",
    slotsCount,
    handler: "index.handler",
    serviceName,
    name: "expense-correlator",
    slot: env.PULUMI_STAGE,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
    },
    useLegacyName: true,
  });

  new aws.cloudwatch.LogSubscriptionFilter("log-filter", {
    logGroup: `/aws/lambda/${serviceName}-v3-0-${environment}`,
    filterPattern: "",
    destinationArn: `arn:aws:lambda:${awsRegion}:${accountId}:function:log-filter-v3-0-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-expenses-lambda-policy", {
    role: role.id,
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

  new aws.iam.RolePolicy("api-allow-logging-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
          Resource: "*",
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping("sqs-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-level2-data-processor.fifo`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.iam.RolePolicy("sqs-policy", {
    role: role.id,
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
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-level2-data-processor.fifo`,
          ],
        },
      ],
    },
  });

  const receiptsQueue = new aws.sqs.Queue("receipts-automation-data-processor", {
    // name: `receipts-automation-data-processor_${environment}`,
    name: `receipts-automation-data-processor_${environment}`,
    visibilityTimeoutSeconds: 300,
  });

  // new aws.lambda.EventSourceMapping(
  //   "receipts-automation-data-processor-sqs-event-stream-listener",
  //   {
  //     batchSize: 5,
  //     enabled: true,
  //     functionResponseTypes: ["ReportBatchItemFailures"],
  //     eventSourceArn: receiptsQueue.arn,
  //     functionName: lambda.arn.apply((v) => `${v}:stable`),
  //   },
  // );

  new aws.sqs.QueuePolicy("receipts-automation-data-processor-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [receiptsQueue.arn],
        },
      ],
    },
    queueUrl: receiptsQueue.url,
  });

  new aws.iam.RolePolicy("receipts-automation-data-processor-sqs-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"],
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:receipts-automation-data-processor_${environment}`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("event-bus-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [`arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}`],
        },
        {
          Effect: "Allow",
          Action: ["dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("query-web-hook-transactions-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Scan", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/WebHookTransaction_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/WebHookTransaction_${environment}/index/*`,
          ],
        },
      ],
    },
  });
};
