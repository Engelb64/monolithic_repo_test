import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/image-converter/src/swagger.json";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const receiptsBucket = cfg.require("receiptsBucket") as string;
const screenshotsBucket = cfg.require("screenshotsBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

const stack = pulumi.getStack();
const layerStackName = stack.split("-").shift();
const layersStack = new pulumi.StackReference(`center/LambdaLayers/${layerStackName}`);
const imageMagickLayerArn = layersStack
  .requireOutput("imageMagickLayer")
  .apply((v) => v.arn) as unknown as string;
const ghostscriptLayerArn = layersStack
  .requireOutput("ghostscriptLayer")
  .apply((v) => v.arn) as unknown as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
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
    code: "image-converter",
    lambdaArch: "x86_64",
    lambdaMemorySize: 2048,
    lambdaLayers: [imageMagickLayerArn, ghostscriptLayerArn],
    lambdaTimeout: 60,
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

  new aws.iam.RolePolicy("lambda-get-default-pdf-image-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/defaultPDF.png`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-buckets-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:ListBucket", "s3:PutObject", "s3:DeleteObject"],
          Resource: [
            `arn:aws:s3:::${receiptsBucket}`,
            `arn:aws:s3:::${receiptsBucket}/*`,
            `arn:aws:s3:::${screenshotsBucket}`,
            `arn:aws:s3:::${screenshotsBucket}/*`,
          ],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-receipt-add", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-add-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-image-converter-receipt-add", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-add-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-receipt-remove", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-remove-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-image-converter-receipt-remove", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-remove-${environment}`,
  });
};
