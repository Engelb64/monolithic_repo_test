import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/sandboxes/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const { region } = aws.config;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "sandboxes",
    configBucket,
    baseDomain,
    slotDomain,
    lambdaMemorySize: 1024,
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

  new aws.iam.RolePolicy("lambda-get-config-file-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/template-config.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-other-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
};
