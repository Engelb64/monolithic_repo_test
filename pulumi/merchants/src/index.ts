import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, dopplerValues, env } from "@core/pulumi";

import swagger from "../../../apps/merchants/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const merchantLogosBucketName = cfg.get("merchantLogosBucketName");

export = async () => {
  const { PLAID_CLIENT_ID, PLAID_SECRET } = dopplerValues("PLAID_CLIENT_ID", "PLAID_SECRET");

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    code: "merchants",
    slot: env.PULUMI_STAGE,
    slotsCount,
    baseDomain,
    slotDomain,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      PLAID_CLIENT_ID,
      PLAID_SECRET,
    },
  });

  new aws.iam.RolePolicy("users-mapping-table-for-authorizer", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("feature-toggles-table-for-authorizer", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:BatchGetItem"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-policies-and-cards-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:policies-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:cards-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-get-elastic-config-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/merchants-elastic-config.json`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("merchant-logos-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${merchantLogosBucketName}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [
            `arn:aws:s3:::${merchantLogosBucketName}`,
            `arn:aws:s3:::${merchantLogosBucketName}/*`,
          ],
        },
      ],
    },
  });

  const queue = new aws.sqs.Queue("merchant-logo-update-queue", {
    name: `cid-${environment}-merchant-logo-update`,
    visibilityTimeoutSeconds: 300,
  });

  new aws.lambda.EventSourceMapping("sqs-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: queue.arn,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sqs.QueuePolicy("merchant-logo-update-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [queue.arn],
        },
      ],
    },
    queueUrl: queue.url,
  });

  new aws.iam.RolePolicy("sqs-policy", {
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
          Resource: [queue.arn],
        },
      ],
    },
  });
};
