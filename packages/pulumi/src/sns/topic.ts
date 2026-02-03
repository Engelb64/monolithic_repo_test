import * as aws from "@pulumi/aws";

import {
  CLOUD_RESOURCE_TYPE_SNS,
  type CloudDashboardBuilder,
  type MetricConfig,
} from "../monitoring";

/**
 * Properties for creating a cloud topic.
 * @property {string} name - The name of the topic.
 * @property {string} serviceName - The name of the service.
 * @property {string} environment - The environment.
 * @property {aws.Region} region - The AWS region.
 * @property {string} accountId - The AWS account ID.
 * @property {string} [description] - The description of the topic.
 * @property {CloudDashboardBuilder} [cloudDashboardBuilder] - The cloud dashboard builder.
 * @property {MetricConfig[]} [metrics] - The metrics configuration.
 */
export type CreateCloudTopicProps = {
  accountId: string;
  environment: string;
  name: string;
  region: aws.Region;
  serviceName: string;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  description?: string;
  metrics?: MetricConfig[];
};

/**
 * Properties for creating a cloud CDC (change data capture) topic.
 * @property {string} name - The name of the database table.
 * @property {string} environment - The environment.
 * @property {aws.Region} region - The AWS region.
 * @property {string} accountId - The AWS account ID.
 * @property {string} [description] - The description of the topic.
 * @property {CloudDashboardBuilder} [cloudDashboardBuilder] - The cloud dashboard builder.
 * @property {MetricConfig[]} [metrics] - The metrics configuration.
 */
export type CreateCDCTopicProps = {
  accountId: string;
  environment: string;
  name: string;
  region: aws.Region;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  description?: string;
  metrics?: MetricConfig[];
};

/**
 * Properties for creating an event bus topic.
 * @property {string} entityType - The entity type.
 * @property {string} eventType - The event type.
 * @property {string} environment - The environment.
 * @property {aws.Region} region - The AWS region.
 * @property {string} accountId - The AWS account ID.
 * @property {string} [description] - The description of the topic.
 * @property {CloudDashboardBuilder} [cloudDashboardBuilder] - The cloud dashboard builder.
 * @property {MetricConfig[]} [metrics] - The metrics configuration.
 */
export type CreateEventBusTopicProps = {
  accountId: string;
  entityType: string;
  environment: string;
  eventType: string;
  region: aws.Region;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  description?: string;
  metrics?: MetricConfig[];
};

/**
 * Properties for creating a topic.
 * @property {string} name - The name of the topic.
 * @property {string} environment - The environment.
 * @property {aws.Region} region - The AWS region.
 * @property {string} accountId - The AWS account ID.
 * @property {string} [description] - The description of the topic.
 * @property {CloudDashboardBuilder} [cloudDashboardBuilder] - The cloud dashboard builder.
 * @property {MetricConfig[]} [metrics] - The metrics configuration.
 */
export type CreateTopicProps = {
  accountId: string;
  environment: string;
  name: string;
  region: aws.Region;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  contentBasedDeduplication?: boolean;
  description?: string;
  fifoTopic?: boolean;
  metrics?: MetricConfig[];
};

/**
 * Represents a cloud topic.
 * @property {aws.sns.Topic} topic - The AWS SNS topic.
 * @property {string} fullName - The full name of the topic.
 * @property {string} name - The name of the topic.
 * @property {string} environment - The environment.
 * @property {string} arn - The Amazon Resource Name (ARN) of the topic.
 */
export type CloudTopic = {
  arn: string;
  environment: string;
  fullName: string;
  name: string;
  topic: aws.sns.Topic;
};

/**
 * Creates a cloud topic.
 * @param {CreateCloudTopicProps} props - The properties for creating a cloud topic.
 * @returns {CloudTopic} The created cloud topic.
 */
export const createCloudTopic = (props: CreateCloudTopicProps): CloudTopic => {
  const { name, serviceName } = props;

  const shortName = `${serviceName}-${name}`;

  return createTopic({ ...props, name: shortName });
};

/**
 * Creates an SNS topic for a CDC (change data capture) event stream..
 * @param {CreateCDCTopicProps} props - The properties for creating a cloud topic.
 * @returns {CloudTopic} The created cloud topic.
 */
export const createCDCTopic = (props: CreateCDCTopicProps): CloudTopic => {
  const { name } = props;

  const shortName = name.startsWith("cdc-") ? name : `cdc-${name}`;

  return createTopic({
    ...props,
    fifoTopic: true,
    contentBasedDeduplication: true,
    name: shortName.toLowerCase(),
  });
};

/**
 * Creates an event bus topic.
 * @param {CreateEventBusTopicProps} props - The properties for creating an event bus topic.
 * @returns {CloudTopic} The created event bus topic.
 */
export const createEventBusTopic = (props: CreateEventBusTopicProps): CloudTopic => {
  const { entityType, eventType } = props;

  const name = `eventbus-${entityType.toLowerCase()}-${eventType.toLowerCase()}`;

  return createTopic({ ...props, name });
};

/**
 * Creates a topic.
 * @param {CreateTopicProps} props - The properties for creating a topic.
 * @returns {CloudTopic} The created topic.
 */
export const createTopic = (props: CreateTopicProps): CloudTopic => {
  const {
    name,
    environment,
    description,
    region,
    accountId,
    cloudDashboardBuilder,
    contentBasedDeduplication,
    metrics,
    fifoTopic,
  } = props;

  const fullName = `${name}-${environment}` + (fifoTopic ? ".fifo" : "");

  const topicArgs: aws.sns.TopicArgs = {
    name: fullName,
    displayName: fullName || description,
    fifoTopic,
    contentBasedDeduplication,
  };

  const topic = new aws.sns.Topic(`${name}-topic`, topicArgs);
  const arn = `arn:aws:sns:${region}:${accountId}:${fullName}`;

  // If a CloudDashboardBuilder instance is provided, add the topic to the CloudWatch dashboard.
  if (cloudDashboardBuilder) {
    cloudDashboardBuilder.addCloudResource({
      resourceType: CLOUD_RESOURCE_TYPE_SNS,
      resourceName: topic.name,
      resource: topic,
      metrics,
    });
  }

  return { topic, name, fullName, environment, arn };
};

/**
 * Generates the SNS Topic ARN for based on provided props.
 *
 * @param {aws.Region} region - The AWS region where the SNS topic is located.
 * @param {string} accountId - The AWS account ID that owns the SNS topic.
 * @param {string} topicName - The name of the SNS topic.
 * @returns {aws.ARN} - The ARN of the SNS topic.
 */
export const getTopicArn = (region: aws.Region, accountId: string, topicName: string): aws.ARN => {
  return `arn:aws:sns:${region}:${accountId}:${topicName}`;
};

/**
 * Extracts the SNS Topic name from the provided ARN.
 *
 * @param {aws.ARN} topicArn - The ARN of the SNS topic.
 * @returns {string} - The name of the SNS topic.
 */
export const getTopicNameFromArn = (topicArn: aws.ARN): string => {
  // SNS ARNs have a specific format: arn:aws:sns:region:account-id:topic-name
  // You can parse the ARN to extract the topic name.
  const arnParts = topicArn.split(":");
  if (arnParts.length >= 6) {
    // @ts-expect-error TS2322
    return arnParts.at(-1);
  } else {
    throw new Error("Invalid ARN format for SNS topic.");
  }
};
