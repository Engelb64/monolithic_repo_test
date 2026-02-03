import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createCloudLambda, env } from "@core/pulumi";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);

export = async () => {
  const { lambda, role } = await createCloudLambda({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    configBucket,
    code: "expense-verifier",
    handler: "index.handler",
    name: "v3-0",
    slot: env.PULUMI_STAGE,
    slotsCount,
    useLegacyName: true,
  });

  new aws.cloudwatch.LogSubscriptionFilter("log-filter", {
    logGroup: `/aws/lambda/${serviceName}-v3-0-${environment}`,
    filterPattern: "",
    destinationArn: `arn:aws:lambda:${awsRegion}:${accountId}:function:log-filter-v3-0-${environment}`,
  });

  new aws.sns.TopicSubscription("subscribe-tp-a-cx-scraper-a-cx-verify-event", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:expense-acx-verification-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-expense-a-cx-verify-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn.apply((v) => `${v}:stable`),
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:expense-acx-verification-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-expenses-lambda-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-config-file-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/expense-to-elastic-config.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("read-config-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:Query",
            "dynamodb:PutItem",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Config_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Config_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("api-allow-logging-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
          Resource: "*",
        },
      ],
    },
  });

  new aws.iam.RolePolicy("query-web-hook-transactions-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Scan", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/WebHookTransaction_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/WebHookTransaction_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-read-feature-toggles-policy", {
    role: role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:BatchGetItem", "dynamodb:GetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
  });
};
