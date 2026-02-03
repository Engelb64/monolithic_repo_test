import * as aws from "@pulumi/aws";

import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import type { CloudStateMachine } from "../stepfunction";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Action to invoke a lambda.
 */
export const LAMBDA_INVOKE = "lambda:InvokeFunction";

/**
 * Type for the properties required to grant SNS topic permissions.
 * @property {CloudLambda} topic - The SNS topic. Required.
 * @property {string} policyName - The name of the policy. Required.
 * @property {aws.iam.Role} role - The IAM role to which the policy will be attached. Required.
 * @property {string[]} actions - The actions. Required.
 */
export type InvokeLambdaPermissionProps = {
  lambdaArn: string;
  policyName: string;
  role: aws.iam.Role;
  effect?: PolicyEffect;
};

/**
 * Function to grant a Lambda function permissions to an SNS topic.
 * @param {InvokeLambdaPermissionProps} props - The properties required to grant the permissions. Required.
 */
export const invokeLambdaPermission = (props: InvokeLambdaPermissionProps) => {
  const { policyName, role, lambdaArn, effect = POLICY_EFFECT_ALLOW } = props;

  new aws.iam.RolePolicy(policyName, {
    role: role.name,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: LAMBDA_INVOKE,
          Resource: [lambdaArn, `${lambdaArn}:*`],
        },
      ],
    },
  });
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to an SNS topic.
 * @param {CloudLambda} topic - The SNS topic. Required.
 * @param {string[]} actions - The actions. Required.
 * @returns {Function} A function that takes a CloudLambda instance and grants it permissions to the SNS topic. Optional.
 */
export const stateMachineInvokeLambdaPermission = (
  lambda: CloudLambda,
): AttachmentFunc<CloudStateMachine> => {
  return (sm: CloudStateMachine) => {
    invokeLambdaPermission({
      lambdaArn: lambda.arn,
      policyName: `${sm.shortName}-${lambda.fullName}-invoke-policy`,
      role: sm.role,
    });
  };
};
