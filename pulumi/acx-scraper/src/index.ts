import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

const cfg = new pulumi.Config();
const stack = pulumi.getStack();
const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

const s3Stack = new pulumi.StackReference(`center/S3/${stack}`);

export = async () => {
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
    code: "acx-scraper",
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      FEATURE_FLAGS_SDK_KEY,
    },
    slot: env.PULUMI_STAGE,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    swagger: null,
  });

  const creditStatementsBucket = (await s3Stack.getOutputValue("cidCreditStatementsBucket")).id;

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("statements-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${creditStatementsBucket}`,
            `arn:aws:s3:::${creditStatementsBucket}/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-config-files-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/feature-toggles.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-publish-to-expense-acx-level-2-topic-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${region}:${accountId}:expense-acx-level2-${environment}`,
            `arn:aws:sns:${region}:${accountId}:expense-acx-verification-${environment}`,
            `arn:aws:sns:${region}:${accountId}:credit-statement-arrived-${environment}`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sqs-policy", {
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
          Resource: [
            `arn:aws:sqs:${region}:${accountId}:cid-${environment}-level2-data-processor.fifo`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("get-secrets-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["secretsmanager:GetSecretValue"],
          Resource: [`arn:aws:secretsmanager:${region}:${accountId}:secret:*`],
        },
      ],
    },
  });

  const lambdaPermissionStatementPut = new aws.lambda.Permission(
    "lambda-permission-statement-put",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:s3:::${creditStatementsBucket}`,
    },
  );

  new aws.lambda.Permission("lambda-permission-s3-statement-put", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "s3.amazonaws.com",
    sourceArn: `arn:aws:s3:::${creditStatementsBucket}`,
  });

  new aws.s3.BucketNotification(
    "statements-bucket-event-notification",
    {
      bucket: creditStatementsBucket,
      lambdaFunctions: [
        {
          events: ["s3:ObjectCreated:Put"],
          filterPrefix: "ac29/",
          lambdaFunctionArn: lambda.arn.apply((v) => `${v}:stable`),
        },
        {
          events: ["s3:ObjectCreated:Put"],
          filterPrefix: "pdf/",
          lambdaFunctionArn: lambda.arn.apply((v) => `${v}:stable`),
        },
      ],
    },
    {
      dependsOn: [lambdaPermissionStatementPut],
    },
  );
};
