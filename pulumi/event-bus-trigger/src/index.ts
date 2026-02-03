import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/event-bus-trigger/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const eventStoreStream = cfg.require("eventStoreStream") as string;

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
    code: "event-bus-trigger",
    lambdaMemorySize: 1024,
  });

  new aws.iam.RolePolicy("lambda-database-policy", {
    role: lambdaRole.id,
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
            "dynamodb:DescribeStream",
            "dynamodb:GetRecords",
            "dynamodb:GetShardIterator",
            "dynamodb:ListStreams",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}/stream/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-sns-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sns:CreateTopic", "sns:ListTopics", "sns:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:*`],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping("data-table-stream", {
    batchSize: 1,
    enabled: true,
    maximumRecordAgeInSeconds: -1,
    maximumRetryAttempts: -1,
    parallelizationFactor: 1,
    startingPosition: "LATEST",
    eventSourceArn: eventStoreStream,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
};
