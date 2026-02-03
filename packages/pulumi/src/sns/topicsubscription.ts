import * as aws from "@pulumi/aws";
import type pulumi from "@pulumi/pulumi";

import {
  lambdaSnsTopicPermission,
  SNS_ACTION_SUBSCRIBE,
  sourceArnPolicyCondition,
  SQS_ACTION_SEND_MESSAGE,
  topicSqsQueuePermission,
} from "../iam";
import { manyTopicSqsQueuePermission } from "../iam/sqs";
import type { CloudLambda } from "../lambda/cloudlambda";
import { type CloudTopic } from "../sns/topic";
import type { CloudQueue } from "../sqs";

export const SNS_TOPIC_PROTOCOL_HTTP = "http";
export const SNS_TOPIC_PROTOCOL_HTTPS = "https";
export const SNS_TOPIC_PROTOCOL_EMAIL = "email";
export const SNS_TOPIC_PROTOCOL_EMAIL_JSON = "email-json";
export const SNS_TOPIC_PROTOCOL_SMS = "sms";
export const SNS_TOPIC_PROTOCOL_SQS = "sqs";
export const SNS_TOPIC_PROTOCOL_APPLICATION = "application";
export const SNS_TOPIC_PROTOCOL_LAMBDA = "lambda";

export type SnsTopicProtocol =
  | typeof SNS_TOPIC_PROTOCOL_HTTP
  | typeof SNS_TOPIC_PROTOCOL_HTTPS
  | typeof SNS_TOPIC_PROTOCOL_EMAIL
  | typeof SNS_TOPIC_PROTOCOL_EMAIL_JSON
  | typeof SNS_TOPIC_PROTOCOL_SMS
  | typeof SNS_TOPIC_PROTOCOL_SQS
  | typeof SNS_TOPIC_PROTOCOL_APPLICATION
  | typeof SNS_TOPIC_PROTOCOL_LAMBDA;

/**
 * SNS topic subscription props shared by multiple methods
 */
export type BaseSnsTopicSubscriptionProps = {
  /** See https://docs.aws.amazon.com/sns/latest/dg/sns-subscription-filter-policies.html */
  filterPolicy?: Record<string, unknown>;
  /** Defaults to MessageAttributes */
  filterPolicyScope?: "MessageAttributes" | "MessageBody";
};

/**
 * Type for the properties required to create a SNS Topic Subscription.
 * @property {CloudTopic} topic - The CloudTopic to subscribe to.
 * @property {string} subscriptionName - The name of the SNS Topic Subscription.
 * @property {CloudLambda} lambda - The CloudLambda instance (optional).
 */
export type SnsTopicSubscriptionProps = BaseSnsTopicSubscriptionProps & {
  arn: string | pulumi.Output<string>;
  protocol: SnsTopicProtocol;
  subscriptionName: string;
  topicArn: string | pulumi.Output<string>;
};

export type LambdaTopicSubscriptionProps = BaseSnsTopicSubscriptionProps & {
  topic: CloudTopic;
};

export type QueueTopicSubscriptionProps = BaseSnsTopicSubscriptionProps & {
  topic: Pick<CloudTopic, "arn" | "name">;
};

/**
 * Function to create a SNS Topic Subscription.
 * @param {SnsTopicSubscriptionProps} props - The properties required to create a SNS Topic Subscription.
 */
export const topicSubscription = (props: SnsTopicSubscriptionProps) => {
  const { subscriptionName, topicArn, arn, protocol, filterPolicy, filterPolicyScope } = props;

  new aws.sns.TopicSubscription(subscriptionName, {
    topic: topicArn,
    endpoint: arn,
    filterPolicy: filterPolicy ? JSON.stringify(filterPolicy) : undefined,
    filterPolicyScope,
    protocol,
  });
};

/**
 * Function to create a lambda function subscription to a SNS Topic.
 * @param {CloudTopic} topic - The CloudTopic to subscribe the lambda function to.
 * @returns {Function} - A function that takes a CloudLambda and subscribes it to the topic.
 */
export const lambdaTopicSubscription = (
  props: LambdaTopicSubscriptionProps,
): ((lambda: CloudLambda) => void) => {
  const { topic, filterPolicy, filterPolicyScope } = props;

  return (cloudLambda: CloudLambda) => {
    cloudLambda.attach(lambdaSnsTopicPermission(topic, [SNS_ACTION_SUBSCRIBE]));

    topicSubscription({
      topicArn: topic.arn,
      subscriptionName: `${cloudLambda.shortName}-${topic.name}-subscription`,
      arn: cloudLambda.lambda.arn,
      protocol: SNS_TOPIC_PROTOCOL_LAMBDA,
      filterPolicy,
      filterPolicyScope,
    });
  };
};

/**
 * Function to create an SQS subscription to an SNS Topic.
 * @param {CloudTopic} topic - The CloudTopic to subscribe the lambda function to.
 * @returns {Function} - A function that takes a CloudQueue and subscribes it to the topic.
 */
export const queueTopicSubscription = (
  props: QueueTopicSubscriptionProps,
): ((queue: CloudQueue) => void) => {
  const { topic, filterPolicy, filterPolicyScope } = props;

  return (cloudQueue: CloudQueue) => {
    topicSubscription({
      topicArn: topic.arn,
      subscriptionName: `${cloudQueue.name}-${topic.name}-subscription`,
      arn: cloudQueue.queue.arn,
      protocol: SNS_TOPIC_PROTOCOL_SQS,
      filterPolicy,
      filterPolicyScope,
    });

    topicSqsQueuePermission({
      queue: cloudQueue,
      actions: [SQS_ACTION_SEND_MESSAGE],
      conditions: sourceArnPolicyCondition(topic.arn),
    })(topic);
  };
};

/**
 * Function to create an SQS subscription to an SNS Topic.
 * @param {CloudTopic} topic - The CloudTopic to subscribe the lambda function to.
 * @returns {Function} - A function that takes a CloudQueue and subscribes it to the topic.
 */
export const queueManyTopicSubscription = (
  props: QueueTopicSubscriptionProps[],
  topicName: string,
): ((queue: CloudQueue) => void) => {
  return (cloudQueue: CloudQueue) => {
    props.forEach((qtsp) => {
      const { topic, filterPolicy, filterPolicyScope } = qtsp;

      topicSubscription({
        topicArn: topic.arn,
        subscriptionName: `${cloudQueue.name}-${topic.name}-subscription`,
        arn: cloudQueue.queue.arn,
        protocol: SNS_TOPIC_PROTOCOL_SQS,
        filterPolicy,
        filterPolicyScope,
      });
    });

    const topicArns = props.map((prop) => {
      return prop.topic.arn;
    });

    manyTopicSqsQueuePermission({
      queue: cloudQueue,
      actions: [SQS_ACTION_SEND_MESSAGE],
      conditions: sourceArnPolicyCondition(topicArns),
    })(topicName);
  };
};

/**
 * Creates a Chatbot subscription to a SNS Topic.
 *
 * @param {string} topicName - The name of the SNS Topic.
 * @param {string | pulumi.Output<string>} topicArn - The ARN (Amazon Resource Name) of the SNS Topic.
 * @param {string} chatbotName - The name of the Chatbot.
 * @param {string | pulumi.Output<string>} chatbotArn - The ARN (Amazon Resource Name) of the Chatbot.
 */
export const createChatbotTopicSubscription = (
  topicName: string,
  topicArn: string | pulumi.Output<string>,
  chatbotName: string,
  chatbotArn: string | pulumi.Output<string>,
) => {
  topicSubscription({
    topicArn,
    subscriptionName: `${chatbotName}-${topicName}-subscription`,
    arn: chatbotArn,
    protocol: SNS_TOPIC_PROTOCOL_HTTPS,
  });
};
