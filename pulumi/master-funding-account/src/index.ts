import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/master-funding-account/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    code: "master-funding-account",
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    lambdaMemorySize: 1024,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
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
    restConfig: {
      apiKeySource: "HEADER",
      endpointConfiguration: {
        types: "EDGE",
      },
      minimumCompressionSize: "500",
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-org-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-geti-2-c-proxy-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/i2c-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/comdata-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/comdata-config.json`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-database-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:BatchGetItem", "dynamodb:GetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/i2cNotifications`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/i2cNotifications/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Cards_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Cards_${environment}/index/*`,
          ],
        },
      ],
    },
  });
};
