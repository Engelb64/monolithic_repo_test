import * as aws from "@pulumi/aws";
import { interpolate } from "@pulumi/pulumi";

import { AWS_API_VERSION } from "../shared";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Constant representing the AWS IAM action for reading a secret value from AWS Secrets Manager.
 */
export const SECRETS_MANAGER_READ_VALUE = "secretsmanager:GetSecretValue";

/**
 * Type definition for the properties required to grant a Lambda function permission to read a secret from AWS Secrets Manager.
 */
export type SecretsManagerPermissionProps = {
  policyName: string;
  role: aws.iam.Role;
  secretArn: string;
  effect?: PolicyEffect;
};

/**
 * Function to grant a Lambda function permission to read a secret from AWS Secrets Manager.
 * @param {SecretsManagerPermissionProps} props - The properties required to grant the permissions.
 */
export const secretsManagerGetValuePermission = (props: SecretsManagerPermissionProps) => {
  const { policyName, role, secretArn, effect = POLICY_EFFECT_ALLOW } = props;

  new aws.iam.RolePolicy(policyName, {
    role: role.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: SECRETS_MANAGER_READ_VALUE,
          Resource: interpolate`${secretArn}`,
        },
      ],
    },
  });
};
