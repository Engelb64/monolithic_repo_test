import * as aws from "@pulumi/aws";
import type pulumi from "@pulumi/pulumi";

export type PolicyEffect = typeof POLICY_EFFECT_ALLOW | typeof POLICY_EFFECT_DENY;

export const POLICY_EFFECT_ALLOW = "Allow";
export const POLICY_EFFECT_DENY = "Deny";

/**
 * A constant representing a wildcard (*) for the AWS principal in an IAM policy.
 * When used in a policy statement, it specifies that the statement applies to all AWS accounts.
 * This wildcard does not include anonymous users, and only authenticated AWS entities will match.
 *
 * const myPolicyStatement = {
 *   Effect: "Allow",
 *   Principal: AWS_PRINCIPAL_ALL_ACCOUNTS,
 *   Action: "s3:GetObject",
 *   Resource: "arn:aws:s3:::my-bucket/*"
 * };
 */
export const AWS_PRINCIPAL_ALL_ACCOUNTS = "*";

/**
 * Generates an AWS IAM policy condition to match a specific source ARN.
 *
 * This function creates a condition object that can be used in an IAM policy
 * to ensure that the policy statement only applies when the specified ARN
 * matches the source ARN of the request.
 *
 * @param {string} arn - The ARN to be matched in the policy condition.
 * @returns {aws.iam.Conditions} An object representing the IAM policy condition.
 */
export const sourceArnPolicyCondition = (arn: string | string[]): aws.iam.Conditions => {
  return { ArnEquals: { "aws:SourceArn": arn } };
};

/**
 * Generates an AWS IAM policy principal object for a specific AWS account.
 *
 * The principal is a required part of an AWS IAM policy and indicates the entity (user, role, account, etc.) that is allowed or denied access to a resource.
 * Using this function with an AWS account ID creates a policy that is scoped to a specific AWS account.
 *
 * @param {string} accountId - The AWS account ID to which the policy will apply.
 * @returns {aws.iam.Principal} An AWS IAM principal object configured with the specified AWS account ID.
 *
 * @example
 * const principal = awsAccountPolicyPrincipal('123456789012');
 * // The `principal` is now { 'AWS': '123456789012' }
 */
export const awsAccountPolicyPrincipal = (accountId: string): aws.iam.Principal => {
  return { AWS: accountId };
};

/**
 * Attaches the specified AWS policy to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 * @param policyArn - The ARN of the AWS policy to attach.
 * @param policyName - The name of the policy attachment.
 */
export const attachPolicyToRole = (
  role: aws.iam.Role,
  policyArn: pulumi.Output<string>,
  policyName: string,
) => {
  role.name.apply((value) => {
    new aws.iam.PolicyAttachment(`${value}-${policyName}`, {
      policyArn,
      roles: [value],
    });
  });
};
