import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  createServiceLambdaResources,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
  getTable,
} from "@core/pulumi";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}

const { region } = aws.config;
const accountId = cfg.require("accountId");
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env");
const configBucket = cfg.require("configBucket");
const slotsCount = Number.parseInt(cfg.require("slotsCount"));
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      accountId,
      CID_ALLOW_SNS_REDIRECT: true,
      // TODO: will remove after resolving FS-286
      CID_LOG_LEVEL: "verbose",
    },
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "receipts-data-processor",
    isSwaggerV3: true,
  });
  new aws.sqs.QueuePolicy("receipt-generator-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [
            `arn:aws:sqs:${region}:${accountId}:receipts-automation-generator_${environment}`,
          ],
        },
      ],
    },
    queueUrl: `https://sqs.${region}.amazonaws.com/${accountId}/receipts-automation-generator_${environment}`,
  });

  new aws.iam.RolePolicy("sqs-receipts-data-processor-policy", {
    role: lambdaRole.name,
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
            `arn:aws:sqs:${region}:${accountId}:receipts-automation-data-processor_${environment}`,
            `arn:aws:sqs:${region}:${accountId}:receipts-automation-generator_${environment}`,
          ],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    `receiptsdata-processor-queue-event-source-mapping_${environment}`,
    {
      eventSourceArn: `arn:aws:sqs:${region}:${accountId}:receipts-automation-data-processor_${environment}`,
      functionName: lambda.arn.apply((v) => `${v}:stable`),
      enabled: true,
      batchSize: 5,
    },
  );

  const DB_ACTION_DELETE = ["dynamodb:DeleteItem"];
  const receiptsAutomationTable = await getTable(
    `receipts-automation_${environment}`,
    "receipts-data-processor",
    region,
    accountId,
    environment,
  );

  dynamoDBPermission({
    policyName: "receipts-automation-table-policy",
    roleId: lambdaRole.id,
    table: receiptsAutomationTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });
};
