import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/email-importer/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId");
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env");
const configBucket = cfg.require("configBucket");
const slotsCount = cfg.requireNumber("slotsCount");
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");
const expenseEmailsBucket = cfg.require("expenseEmailsBucket");
const puppeteerBucket = cfg.require("puppeteerBucket");
const receiptsBucket = cfg.require("receiptsBucket");

export = async () => {
  const chromiumLayer = new aws.lambda.LayerVersion("chromium-layer", {
    compatibleRuntimes: ["nodejs"],
    description: "Chromium for Serverless platforms",
    layerName: "chromium",
    licenseInfo: "https://github.com/Sparticuz/chromium/blob/master/LICENSE",
    s3Bucket: "chromium-bin",
    s3Key: "chromiumLayers/chromium.zip",
  });

  const chromiumLayerArn = chromiumLayer.arn as unknown as string;

  const { lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      CHROME_BUCKET: puppeteerBucket,
      CHROME_KEY: "headless-chromium",
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "email-importer",
    lambdaArch: "x86_64",
    lambdaMemorySize: 2048,
    lambdaLayers: [chromiumLayerArn],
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

  new aws.iam.RolePolicy("bucket-policies", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "s3:CopyObject",
            "s3:GetObject",
            "s3:PutObject",
            "s3:DeleteObject",
            "s3:ListBucket",
          ],
          Resource: [
            `arn:aws:s3:::${expenseEmailsBucket}`,
            `arn:aws:s3:::${expenseEmailsBucket}/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${puppeteerBucket}/headless-chromium`,
            `arn:aws:s3:::${configBucket}/emails/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:PutObject"],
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
            `arn:aws:lambda:${awsRegion}:${accountId}:function:directory-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:receipts-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:spender-agent-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:emails-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
};
