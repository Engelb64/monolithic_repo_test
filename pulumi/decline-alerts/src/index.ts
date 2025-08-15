import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { FEATURE_FLAGS_SDK_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    swagger: null,
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      FEATURE_FLAGS_SDK_KEY,
    },
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "decline-alerts",
    lambdaMemorySize: 512,
    lambdaTimeout: 60,
  });

  new aws.sns.TopicSubscription("sns-subscription-decline-topic", {
    topic: `arn:aws:sns:${region}:${accountId}:card-transaction-declined-${environment}`,
    protocol: "lambda",
    redrivePolicy: JSON.stringify({
      deadLetterTargetArn: `arn:aws:sqs:${region}:${accountId}:card-transaction-declined-${environment}-dlq`,
    }),
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:card-transaction-declined-${environment}`,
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
            `arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:emails-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:notifications-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:communicationpreferences-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-templates-from-s3-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:ListBucket"],
          Resource: [`arn:aws:s3:::${configBucket}/decline-alerts-templates/*`],
        },
      ],
    },
  });
};
