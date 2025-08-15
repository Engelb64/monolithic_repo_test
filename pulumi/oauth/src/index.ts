import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/oauth/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const { region } = aws.config;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const stack = pulumi.getStack();
const cognitoStack = new pulumi.StackReference(`center/Cognito/${stack}`);

export = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    FRONTEGG_BASE_URL,
    FRONTEGG_API_CLIENT_ID,
    FRONTEGG_JWT_PUBLIC_KEY,
    FRONTEGG_API_KEY,
    FRONTEGG_API_GATEWAY_URL,
  } = process.env;

  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  if (
    !FRONTEGG_BASE_URL ||
    !FRONTEGG_API_CLIENT_ID ||
    !FRONTEGG_JWT_PUBLIC_KEY ||
    !FRONTEGG_API_GATEWAY_URL ||
    !FRONTEGG_API_KEY
  ) {
    throw new Error(
      "FRONTEGG_BASE_URL, FRONTEGG_API_CLIENT_ID, FRONTEGG_JWT_PUBLIC_KEY, FRONTEGG_API_GATEWAY_URL, FRONTEGG_API_KEY environment variables are not set. These should come from doppler",
    );
  }

  const { lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      FEATURE_FLAGS_SDK_KEY,
      FRONTEGG_BASE_URL,
      FRONTEGG_API_CLIENT_ID,
      FRONTEGG_JWT_PUBLIC_KEY,
      FRONTEGG_API_GATEWAY_URL,
      FRONTEGG_API_KEY,
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "oauth",
    configBucket,
    baseDomain,
    slotDomain,
    lambdaMemorySize: 2048,
  });

  new aws.iam.RolePolicy(`${serviceName}-query-users-table-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("cognito-userpool-access", {
    role: lambdaRole.id,
    policy: {
      Statement: [
        {
          Action: [
            "cognito-idp:AdminCreateUser",
            "cognito-idp:AdminSetUserPassword",
            "cognito-idp:AdminInitiateAuth",
            "cognito-idp:AdminRespondToAuthChallenge",
            "cognito-idp:AdminGetUser",
            "cognito-idp:AdminConfirmSignUp",
            "cognito-idp:AdminDisableUser",
            "cognito-idp:AdminEnableUser",
            "cognito-idp:AdminUpdateUserAttributes",
            "cognito-idp:AdminDeleteUser",
          ],
          Effect: "Allow",
          Resource: [cognitoStack.getOutput("userPoolArn")],
        },
      ],
      Version: "2012-10-17",
    },
  });

  new aws.iam.RolePolicy("secret-manager-access", {
    role: lambdaRole.id,
    policy: {
      Statement: [
        {
          Action: ["secretsmanager:GetSecretValue"],
          Effect: "Allow",
          Resource: [
            `arn:aws:secretsmanager:${region}:${accountId}:secret:tmc-signing-key.${environment}.*`,
          ],
        },
      ],
      Version: "2012-10-17",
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
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
      ],
    },
  });
};
