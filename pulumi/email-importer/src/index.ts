import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/email-importer/src/swagger.json";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const expenseEmailsBucket = cfg.get("expenseEmailsBucket")!;
const puppeteerBucket = cfg.get("puppeteerBucket")!;
const receiptsBucket = cfg.get("receiptsBucket")!;

const stack = pulumi.getStack();
const layerStackName = stack.split("-").shift();
const layersStack = new pulumi.StackReference(`center/LambdaLayers/${layerStackName}`);
const chromeAwsLambdaLayerArn = layersStack
  .requireOutput("chromeAwsLambdaLayer")
  .apply((v) => v.arn) as unknown as string;

const chromiumLayer = new aws.lambda.LayerVersion("chromium-layer", {
  compatibleRuntimes: ["nodejs"],
  description: "Chromium for Serverless platforms",
  layerName: "chromium",
  licenseInfo: "https://github.com/Sparticuz/chromium/blob/master/LICENSE",
  s3Bucket: "chromium-bin",
  s3Key: "chromiumLayers/chromium.zip",
});

const chromiumLayerArn = chromiumLayer.arn as unknown as string;

export = async () => {
  const { lambdaRole } = await createServiceLambdaResources({
    region,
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
    lambdaLayers: [chromeAwsLambdaLayerArn, chromiumLayerArn],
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
          Action: ["s3:CopyObject", "s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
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
            `arn:aws:lambda:${region}:${accountId}:function:directory-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:receipts-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:spender-agent-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:emails-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
};
