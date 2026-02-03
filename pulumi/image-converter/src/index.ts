import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  awsRegion,
  createServiceLambdaResources,
  env,
  ProjectName,
  requireOutput,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import swagger from "../../../apps/image-converter/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const receiptsBucket = cfg.require("receiptsBucket") as string;
const screenshotsBucket = cfg.require("screenshotsBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const lambdaLayers = requireOutput<TSharedResourcesOutputs["lambdaLayers"]>(
    ProjectName.shared,
    "lambdaLayers",
    {
      stackEnv: "prod",
    },
  );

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
    code: "image-converter",
    lambdaArch: "x86_64",
    lambdaMemorySize: 2048,
    lambdaLayers: [lambdaLayers.imageMagickLayer, lambdaLayers.ghostscriptLayer],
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
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-receipt-add-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-image-converter-receipt-add", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-receipt-add-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-receipt-remove", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-receipt-remove-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-image-converter-receipt-remove", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-receipt-remove-${environment}`,
  });
};
