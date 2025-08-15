import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/erp-connectors/src/swagger.json";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const changeListBucket = cfg.get("changeListBucket")!;

export = async () => {
  const { FEATURE_FLAGS_SDK_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { lambdaRole } = await createServiceLambdaResources({
    region,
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
    code: "erp-connectors",
    lambdaMemorySize: 1024,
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

  new aws.iam.RolePolicy("dynamo-tables-policy", {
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
            "dynamodb:Scan",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/Connectors_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/Connectors_${environment}/index/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/ConnectorInstances_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/ConnectorInstances_${environment}/index/*`,
          ],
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
          Resource: [`arn:aws:s3:::${configBucket}/template-config.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("read-cache-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [changeListBucket, `${changeListBucket}/*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-other-lambdas-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:costcenters-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:expenses-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:generalledger-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:forms-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}*`,
            `arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("connector-credentials-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["secretsmanager:*"],
          Resource: [`arn:aws:secretsmanager:${region}:${accountId}:secret:connector.*`],
        },
      ],
    },
  });
};
