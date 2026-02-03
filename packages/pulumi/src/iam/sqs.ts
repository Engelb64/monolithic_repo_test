import * as aws from "@pulumi/aws";

import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import type { CloudTopic } from "../sns";
import type { CloudQueue } from "../sqs";
import type { CloudStateMachine } from "../stepfunction";
import { AWS_PRINCIPAL_ALL_ACCOUNTS, POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Action to receive a message from an SQS queue.
 */
export const SQS_ACTION_RECEIVE_MESSAGE = "sqs:ReceiveMessage";

/**
 * Action to delete a message from an SQS queue.
 */
export const SQS_ACTION_DELETE_MESSAGE = "sqs:DeleteMessage";

/**
 * Action to change the visibility of a message in an SQS queue.
 */
export const SQS_ACTION_CHANGE_MESSAGE_VISIBILITY = "sqs:ChangeMessageVisibility";

/**
 * Action to get the attributes of an SQS queue.
 */
export const SQS_ACTION_GET_QUEUE_ATTRIBUTES = "sqs:GetQueueAttributes";

/**
 * Action to send a message to an SQS queue.
 */
export const SQS_ACTION_SEND_MESSAGE = "sqs:SendMessage";

/**
 * Action to get an SQS queue's URL.
 */
export const SQS_ACTION_GET_QUEUE_URL = "sqs:GetQueueUrl";

/**
 * Default actions for an SQS queue.
 */
export const SQS_DEFAULT_ACTIONS = [
  SQS_ACTION_DELETE_MESSAGE,
  SQS_ACTION_GET_QUEUE_ATTRIBUTES,
  SQS_ACTION_RECEIVE_MESSAGE,
];

/**
 * Actions that allow publishing to an SQS queue.
 */
export const SQS_PUBLISH_ACTIONS = [
  SQS_ACTION_GET_QUEUE_ATTRIBUTES,
  SQS_ACTION_GET_QUEUE_URL,
  SQS_ACTION_SEND_MESSAGE,
];

/**
 * Type for the properties required to grant SQS queue permissions.
 * @property {CloudQueue} queue - The SQS queue. Required.
 * @property {aws.iam.Role} role - The IAM role to which the policy will be attached. Required.
 * @property {string} policyName - The name of the policy. Required.
 * @property {string[] | string[][]} actions - The actions. Optional.
 */
export type SqsQueuePermissionProps = {
  policyName: string;
  queue: CloudQueue;
  role: aws.iam.Role;
  actions?: string[];
  effect?: PolicyEffect;
};

/**
 * Type for the properties required to grant SQS queue permissions for an SNS topic.
 * @property {CloudQueue} queue - The SQS queue to which the permissions will be granted.
 * @property {string[]} [actions=['sqs:SendMessage']] - A list of SQS actions that the Lambda function is allowed to perform.
 *        Defaults to allowing only 'sqs:SendMessage'.
 * @property {aws.iam.Conditions} [conditions] - Conditions for when the policy should be applied.
 * @property {aws.iam.Principal} [principal] - The principal entity that is allowed or denied access to a resource.
 *        The principal is defined by the AWS service or entity type (e.g., AWS account, AWS user, AWS role, etc.),
 *        and the specific entity that the policy applies to.
 */
export type TopicSqsQueuePermissionProps = {
  queue: CloudQueue;
  actions?: string[];
  conditions?: aws.iam.Conditions;
  principal?: aws.iam.Principal;
};

/**
 * Type representing the properties required to create a resource-based policy for an SQS queue.
 * A resource-based policy is a policy that is directly associated with a resource, such as an SQS queue,
 * and specifies who (in terms of AWS accounts, users, roles, or other resources) is allowed or denied access to that resource.
 *
 * @property {CloudQueue} queue - The SQS queue to which the policy will be attached. This is a required field.
 * @property {string} policyName - The name of the policy. This is used to uniquely identify the policy within AWS and is a required field.
 * @property {string[]} [actions=['sqs:SendMessage']] - An array of strings representing the AWS SQS actions that are allowed or denied by the policy.
 *        This is an optional field. If not provided, a default set of actions (typically allowing only 'sqs:SendMessage') will be used.
 * @property {PolicyEffect} [effect='Allow'] - The effect of the policy, determining whether the specified actions are allowed or denied.
 *        This is an optional field, with 'Allow' as the default value.
 * @property {aws.iam.Principal} [principal] - The principal entity (user, role, AWS service, etc.) that is allowed or denied access to the SQS queue.
 *        This is an optional field. If not provided, the policy will apply to all principals.
 * @property {aws.iam.Conditions} [conditions] - Conditions specifying when the policy is in effect.
 *        This is an optional field. If not provided, the policy will not have any conditions and will always be in effect.
 */
export type SqsQueueResourceBasedPolicyProps = {
  policyName: string;
  queue: CloudQueue;
  actions?: string[];
  conditions?: aws.iam.Conditions;
  effect?: PolicyEffect;
  principal?: aws.iam.Principal;
};

/**
 * Function to grant a Lambda function permissions to an SQS queue.
 * @param {SqsQueuePermissionProps} props - The properties required to grant the permissions. Required.
 */
export const sqsQueuePermission = (props: SqsQueuePermissionProps) => {
  const {
    policyName,
    role,
    queue,
    actions = SQS_DEFAULT_ACTIONS,
    effect = POLICY_EFFECT_ALLOW,
  } = props;

  return new aws.iam.RolePolicy(policyName, {
    role: role.name,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: actions,
          Resource: queue.queue.arn,
        },
      ],
    },
  });
};

/**
 * Attaches a resource-based policy to an SQS queue.
 *
 * This function creates an AWS SQS Queue Policy and attaches it to the specified
 * SQS queue. The policy controls who can send messages to the queue and under what conditions.
 *
 * @param {SqsQueueResourceBasedPolicyProps} props - The properties required to grant the permissions. Required.
 */
export const sqsResourceBasedPolicy = (props: SqsQueueResourceBasedPolicyProps) => {
  const {
    policyName,
    queue,
    conditions,
    actions = SQS_DEFAULT_ACTIONS,
    effect = POLICY_EFFECT_ALLOW,
    principal = AWS_PRINCIPAL_ALL_ACCOUNTS,
  } = props;

  new aws.sqs.QueuePolicy(policyName, {
    queueUrl: queue.url,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Principal: principal,
          Action: actions,
          Resource: queue.queue.arn,
          Condition: conditions,
        },
      ],
    },
  });
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to an SQS queue.
 * @param {CloudQueue} queue - The SQS queue. Required.
 * @param {string[]} actions - The actions. Required.
 * @returns {Function} A function that takes a CloudLambda instance and grants it permissions to the SQS queue. Optional.
 */
export const lambdaSqsQueuePermission = (
  queue: CloudQueue,
  actions?: string[],
): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) => {
    sqsQueuePermission({
      queue,
      actions,
      policyName: `${lambda.fullName}-sqs-${queue.name}-policy`,
      role: lambda.role,
    });
  };
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to an SQS queue.
 * @param {CloudQueue} queue - The SQS queue. Required.
 * @param {string[]} actions - The actions. Required.
 * @returns {Function} A function that takes a CloudStateMachine instance and grants it permissions to the SQS queue. Optional.
 */
export const stateMachineSqsQueuePermission = (
  queue: CloudQueue,
  actions?: string[],
): AttachmentFunc<CloudStateMachine> => {
  return (sm: CloudStateMachine) => {
    sqsQueuePermission({
      queue,
      actions,
      policyName: `${sm.shortName}-sqs-${queue.name}-policy`,
      role: sm.role,
    });
  };
};

/**
 * This function generates a function that, when provided with an instance of CloudTopic,
 * will attach a resource-based policy to the specified SQS queue. This policy allows the Lambda function,
 * associated with the provided CloudTopic, to perform specified actions on the SQS queue.
 *
 * @param {TopicSqsQueuePermissionProps} - The properties to configure the queue permission. Required
 * @returns {Function} - A function that, when called with an instance of Pick<CloudTopic, "name">, attaches the resource-based policy
 *        to the SQS queue, granting the specified permissions.
 */
export const topicSqsQueuePermission = ({
  queue,
  actions,
  conditions,
  principal,
}: TopicSqsQueuePermissionProps): AttachmentFunc<Pick<CloudTopic, "name">> => {
  return (topic: Pick<CloudTopic, "name">) => {
    sqsResourceBasedPolicy({
      queue,
      actions,
      conditions,
      principal,
      policyName: `${topic.name}-sqs-${queue.name}-policy`,
    });
  };
};

/**
 * This function generates a function that, when provided with an instance of CloudTopic,
 * will attach a resource-based policy to the specified SQS queue. This policy allows the Lambda function,
 * associated with the provided CloudTopic, to perform specified actions on the SQS queue.
 *
 * @param {TopicSqsQueuePermissionProps} - The properties to configure the queue permission. Required
 * @returns {Function} - A function that, when called with an instance of Pick<CloudTopic, "name">, attaches the resource-based policy
 *        to the SQS queue, granting the specified permissions.
 */
export const manyTopicSqsQueuePermission = ({
  queue,
  actions,
  conditions,
  principal,
}: TopicSqsQueuePermissionProps): AttachmentFunc<string> => {
  return (topicName: string) => {
    sqsResourceBasedPolicy({
      queue,
      actions,
      conditions,
      principal,
      policyName: `${topicName}-sqs-${queue.name}-policy`,
    });
  };
};
