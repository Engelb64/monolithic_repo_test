import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, dopplerValue, env } from "@core/pulumi";

import swagger from "../../../apps/policies/src/swagger.json";
import { DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME } from "../../users/src/default-approver/consts";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const devServiceAccountId = cfg.require("devServiceAccountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const sftpServerUrl = cfg.get("sftpServerUrl")!;
const sftpRole = cfg.get("sftpRole")!;

export = async () => {
  const FEATURE_FLAGS_SDK_KEY = dopplerValue("FEATURE_FLAGS_SDK_KEY");

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      CIRCUIT_BREAKER_IDENTICAL_EVENTS_THRESHOLD: 45,
      CIRCUIT_BREAKER_NUMBER_OF_EVENTS: 10,
      CIRCUIT_BREAKER_TIME_PERIOD: 2,
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "policies",
    lambdaMemorySize: 3072,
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

  new aws.iam.RolePolicy("users-mapping-table-for-authorizer", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME}_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME}_${environment}/index/*`,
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
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("expense-policies-table-for-authorizer", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ExpensePolicies_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ExpensePolicies_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("expense-policy-maps-table-for-authorizer", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ExpensePolicyMaps_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ExpensePolicyMaps_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-rule-create", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("rule-create-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-create-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-rule-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("rule-update-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-update-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-rule-delete", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-delete-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-cost-center-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-update", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-${environment}`,
  });

  new aws.lambda.Permission("rule-delete-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-delete-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-list-item-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-listitem-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("update-list-item-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-listitem-update-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-gl-account-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-generalledgeraccount-upsert-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("gl-account-update-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-generalledgeraccount-upsert-${environment}`,
  });

  new aws.iam.RolePolicy("sns-publish-send-notification-to-approver", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-sendnotificationtoapprover-${environment}`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("dwolla-transfer-sqs-policy", {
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
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-dwolla-transfer.fifo`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("policies-tables-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Rules_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Rules_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Policies_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Policies_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sftp-s3-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${sftpServerUrl}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject", "s3:CopyObject"],
          Resource: [`arn:aws:s3:::${sftpServerUrl}`, `arn:aws:s3:::${sftpServerUrl}/*`],
        },
        {
          Effect: "Allow",
          Action: ["iam:PassRole"],
          Resource: [`arn:aws:iam::${accountId}:role/${sftpRole}`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-mongo-config-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/mongodb.json`],
        },
      ],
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
          Resource: [
            `arn:aws:s3:::${configBucket}/expense-to-elastic-config.json`,
            `arn:aws:s3:::${configBucket}/elastic/actions-multiset-elastic-config.json`,
          ],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-update-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-delete-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-delete-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("update-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-update-${environment}`,
  });

  new aws.lambda.Permission("delete-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-delete-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-forms-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:forms-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-users-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-expenses-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-jobs-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:jobs-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("import-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f/*`,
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
