import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { env } from "@core/pulumi";

import { createAuthorizerResources, type AuthorizerProps } from "./authorizer";
import {
  createPreTokenGenerationResources,
  type PreTokenGenerationProps,
} from "./pretokengeneration";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}
const { region } = aws.config;
const slot = env.PULUMI_STAGE;
const code = "auth";
const accountId = cfg.require("accountId") as string;
const devServiceAccountId = cfg.get("devServiceAccountId")!;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const serviceName = cfg.require("serviceName") as string;

const stack = pulumi.getStack();
const cognitoStack = new pulumi.StackReference(`center/Cognito/${stack}`);

export = async () => {
  const authorizerConfig: AuthorizerProps = {
    region,
    accountId,
    code,
    devServiceAccountId,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    cognitoStack,
  };

  const { authorizerArn } = await createAuthorizerResources(authorizerConfig);

  const preTokenGenerationConfig: PreTokenGenerationProps = {
    region,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    timeout: 900,
    tracingConfig: {
      mode: "PassThrough",
    },
    cognitoStack,
  };

  const { preTokenGenerationLambdaArn, preTokenGenerationLambdaName } =
    await createPreTokenGenerationResources(preTokenGenerationConfig);

  return {
    authorizerArn,
    preTokenGenerationLambdaArn,
    preTokenGenerationLambdaName,
  };
};
