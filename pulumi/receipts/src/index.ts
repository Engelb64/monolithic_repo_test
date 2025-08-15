import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  createCloudQueue,
  createDynamoTable,
  createServiceLambdaResources,
  dynamoDBPermission,
  env,
} from "@core/pulumi";

import swagger from "../../../apps/receipts/src/swagger.json";

const cfg = new pulumi.Config();
const current = aws.getCallerIdentity({});

const { region } = aws.config;
const devServiceAccountId = cfg.require("devServiceAccountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const receiptsBucketName = cfg.get("receiptsBucketName")!;
const mapScreenshotsBucketName = cfg.get("mapScreenshotsBucketName")!;
const RECEIPTS_AUTOMATION_DYNAMODB_TABLE = "automation"; // receipts-automation
const RECEIPTS_LAMBDA_NAME = `${serviceName}-v3-0-${environment}`;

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
  // create resources
  const accountId = await current.then((current) => current.accountId);

  const { FEATURE_FLAGS_SDK_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      MAP_SCREENSHOTS_BUCKET: mapScreenshotsBucketName,
      CID_ALLOW_SNS_REDIRECT: true,
      RECEIPTS_BUCKET: receiptsBucketName,
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "receipts",
    lambdaArch: "x86_64",
    configBucket,
    baseDomain,
    slotDomain,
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
    lambdaMemorySize: 2048,
    lambdaLayers: [chromiumLayerArn],
  });

  const ReceiptsGeneratorQueue = createCloudQueue({
    name: "automation-generator",
    serviceName,
    environment,
    region: region!,
    accountId,
    skipDLQ: false,
  });

  // permission for receipts lambda to read from receipts generator queue
  new aws.iam.RolePolicy("sqs-receipts-automation-policy", {
    role: lambdaRole.id,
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
          Resource: [`arn:aws:sqs:${region}:${accountId}:${ReceiptsGeneratorQueue.fullName}`],
        },
      ],
    },
  });

  // Create a new event source mapping for receipts for receipt generator queue
  new aws.lambda.EventSourceMapping(
    `${RECEIPTS_LAMBDA_NAME}-${ReceiptsGeneratorQueue.name}-event-source-mapping`,
    {
      eventSourceArn: ReceiptsGeneratorQueue.arn,
      functionName: lambda.arn.apply((v) => `${v}:stable`),
      enabled: true,
      batchSize: 2,
    },
  );

  // DynamoDB
  const ReceiptsAutomationTable = createDynamoTable({
    region: region!,
    accountId,
    serviceName,
    environment,
    name: RECEIPTS_AUTOMATION_DYNAMODB_TABLE,
    streamEnabled: true,
  });

  // permit service lambda to write to Expense Summary table
  dynamoDBPermission({
    policyName: "receipts-automation-table-policy",
    roleId: lambdaRole.id,
    table: ReceiptsAutomationTable,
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
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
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
            `arn:aws:dynamodb:${region}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-expenses-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${region}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-users-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.s3.Bucket(`${serviceName}-bucket`, {
    bucket: receiptsBucketName,
  });

  new aws.iam.RolePolicy(`${serviceName}-bucket-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${receiptsBucketName}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [`arn:aws:s3:::${receiptsBucketName}`, `arn:aws:s3:::${receiptsBucketName}/*`],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-receipt-add", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-add-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-receipts-receipt-add", {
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

  new aws.lambda.Permission("sns-lambda-invoke-permission-receipts-receipt-remove", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-remove-${environment}`,
  });

  new aws.iam.RolePolicy("map-screenshots-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${mapScreenshotsBucketName}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [
            `arn:aws:s3:::${mapScreenshotsBucketName}`,
            `arn:aws:s3:::${mapScreenshotsBucketName}/*`,
          ],
        },
      ],
    },
  });

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });
};
