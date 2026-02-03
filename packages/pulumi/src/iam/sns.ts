import * as aws from "@pulumi/aws";

import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import type { CloudTopic } from "../sns/topic";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Action to publish to an SNS topic.
 */
export const SNS_ACTION_PUBLISH = "sns:Publish";

/**
 * Action to subscribe to an SNS topic.
 */
export const SNS_ACTION_SUBSCRIBE = "sns:Subscribe";

/**
 * Type for the properties required to grant SNS topic permissions.
 * @property {CloudTopic} topic - The SNS topic. Required.
 * @property {string} policyName - The name of the policy. Required.
 * @property {aws.iam.Role} role - The IAM role to which the policy will be attached. Required.
 * @property {string[]} actions - The actions. Required.
 */
export type SnsTopicPermissionProps = {
  actions: string[];
  policyName: string;
  role: aws.iam.Role;
  topic: CloudTopic;
  effect?: PolicyEffect;
};

/**
 * Function to grant a Lambda function permissions to an SNS topic.
 * @param {SnsTopicPermissionProps} props - The properties required to grant the permissions. Required.
 */
export const snsTopicPermission = (props: SnsTopicPermissionProps) => {
  const { policyName, role, actions, topic, effect = POLICY_EFFECT_ALLOW } = props;

  new aws.iam.RolePolicy(policyName, {
    role: role.name,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: actions,
          Resource: topic.arn,
        },
      ],
    },
  });
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to an SNS topic.
 * @param {CloudTopic} topic - The SNS topic. Required.
 * @param {string[]} actions - The actions. Required.
 * @returns {Function} A function that takes a CloudLambda instance and grants it permissions to the SNS topic. Optional.
 */
export const lambdaSnsTopicPermission = (
  topic: CloudTopic,
  actions: string[],
): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) => {
    snsTopicPermission({
      topic,
      actions,
      policyName: `${lambda.fullName}-sns-${topic.name}-policy`,
      role: lambda.role,
    });
  };
};
