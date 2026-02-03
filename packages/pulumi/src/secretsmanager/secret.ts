import * as aws from "@pulumi/aws";

import type { CloudDashboardBuilder } from "../monitoring";

/**
 * Type definition for properties required to create a secret.
 * @property {string} name - The name of the secret. Required.
 * @property {string} env - The environment (ex. dev). Required.
 * @property {string} region - The AWS region where the secret is to be deployed. Required.
 * @property {string} accountId - The AWS account ID where the secret is to be deployed. Required.
 * @property {CloudDashboardBuilder} cloudDashboardBuilder - The CloudDashboardBuilder instance to add the secret to CloudDasboard. Optional.
 */
export type CreateCloudSecretProps = {
  accountId: string;
  env: string;
  name: string;
  region: string;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  recoveryWindowInDays?: number;
};

/**
 * Type definition for a secret.
 * @property {aws.secretsmanager.Secret} secret - The AWS Secrets Manager secret. Required.
 * @property {aws.secretsmanager.SecretVersion} secretVersion - The version of the secret. Required.
 * @property {string} shortName - The short name of the secret. Required.
 * @property {string} fullName - The full name of the secret. Required.
 * @property {string} arn - The Amazon Resource Name (ARN) of the secret. Required.
 */
export type CloudSecret = {
  arn: string;
  fullName: string;
  secret: aws.secretsmanager.Secret;
  shortName: string;
};

// Default recovery window in days
const DEFAULT_RECOVERY_WINDOW_IN_DAYS = 7;

/**
 * Function to create a secret. The secret's version (containing the value) should be set manually.
 * @param props - Properties required to create a secret.
 * @returns A secret.
 */
export const createCloudSecret = (props: CreateCloudSecretProps): CloudSecret => {
  const {
    name,
    env,
    region,
    accountId,
    recoveryWindowInDays = DEFAULT_RECOVERY_WINDOW_IN_DAYS,
  } = props;

  const fullName = `${name}_${env}`;
  const arn = `arn:aws:secretsmanager:${region}:${accountId}:secret:${fullName}`;

  const secret = new aws.secretsmanager.Secret(fullName, {
    name: fullName,
    recoveryWindowInDays,
  });

  const result: CloudSecret = { shortName: name, fullName, arn, secret };

  return result;
};
