import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/cost-centers/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const importBucket = cfg.get("importBucket")!;
const sftpServerUrl = cfg.get("sftpServerUrl")!;
const sftpRole = cfg.get("sftpRole")!;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "cost-centers",
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
    },
  });

  new aws.iam.RolePolicy(`${serviceName}-lambda-invoke-users`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-dev:stable`],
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
  new aws.iam.RolePolicy("costcenters-read-write-test-orgs-bucket", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject"],
          Resource: ["arn:aws:s3:::test-orgs-bucket/*"],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-get-feature-toggles-policy", {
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
          Resource: [
            `arn:aws:s3:::${importBucket}`,
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f/*`,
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
  new aws.iam.RolePolicy("sns-publish-cost-center-update-spenders", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-spenders-${environment}`,
          ],
        },
      ],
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
  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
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
  new aws.sns.TopicSubscription("sns-subscription-update-integration-info", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-updateintegrationinfo-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-integration-info-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-updateintegrationinfo-${environment}`,
  });
};
