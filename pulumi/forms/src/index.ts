import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, dopplerValue, env } from "@core/pulumi";

import swagger from "../../../apps/forms/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const devServiceAccountId = cfg.require("devServiceAccountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const importBucket = cfg.require("importBucket") as string;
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
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "forms",
    lambdaTimeout: 600,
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

  new aws.iam.RolePolicy("invoke-travel-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:travel-v3-0-${environment}*`,
          ],
        },
      ],
    },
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
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}/index/*`,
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

  new aws.iam.RolePolicy("invoke-organizations-lambdas-policy", {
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

  new aws.iam.RolePolicy("invoke-users-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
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
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-cost-centers-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:costcenters-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-policies-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:policies-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-general-ledger-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:generalledger-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("forms-tables-policy", {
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
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FormsFields_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FormsFields_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sftp-bucket-policy", {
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

  new aws.iam.RolePolicy("forms-read-write-test-orgs-bucket", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: ["arn:aws:s3:::test-orgs-bucket"],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: ["arn:aws:s3:::test-orgs-bucket", "arn:aws:s3:::test-orgs-bucket/*"],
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
          Resource: [`arn:aws:s3:::${importBucket}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [`arn:aws:s3:::${importBucket}`, `arn:aws:s3:::${importBucket}/*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-elastic-config-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/elastic/listitem-to-elastic-config.json`,
            `arn:aws:s3:::${configBucket}/elastic/actions-multiset-elastic-config.json`,
          ],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-form-activate", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-form-activate-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("form-activate-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-form-activate-${environment}`,
  });

  new aws.iam.RolePolicy("sns-publish-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:eventbus-form-activate-${environment}`],
        },
      ],
    },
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

  new aws.iam.RolePolicy("sns-publish-list-item-update", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${awsRegion}:${accountId}:eventbus-listitem-update-${environment}`,
          ],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-create-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("create-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-update-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-update-${environment}`,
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

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });

  new aws.iam.RolePolicy("secret-manager-access", {
    role: lambdaRole.id,
    policy: {
      Statement: [
        {
          Action: ["secretsmanager:GetSecretValue"],
          Effect: "Allow",
          Resource: [`arn:aws:secretsmanager:${awsRegion}:${accountId}:secret:*`],
        },
      ],
      Version: "2012-10-17",
    },
  });
};
