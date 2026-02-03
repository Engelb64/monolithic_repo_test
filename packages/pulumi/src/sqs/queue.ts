import * as aws from "@pulumi/aws";
import type pulumi from "@pulumi/pulumi";

import {
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  createDatadogSQSMetricMonitors,
  type CloudDashboardBuilder,
  type DatadogMonitorArgs,
  type MetricConfig,
} from "../monitoring";
import type { AttachFunc, AttachmentFunc } from "../shared";

/**
 * Type for the properties required to create a CloudQueue.
 * @property {string} name - The name of the queue (ex. semaphoreUpdated) Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} environment - The environment (ex. dev) Required.
 * @property {boolean} skipDLQ - Whether to skip creating a Dead Letter Queue.
 * @property {DatadogMonitorArgs} datadogMonitors - The configuration for specific SQS monitor types, such as its query, thresholds, and additional arguments. Optional.
 * @property {DLQProps} dlqProps - The properties for the Dead Letter Queue.
 * @property {CloudTopic} topic - The topic to subscribe the queue to.
 * @property {CloudDashboardBuilder} cloudDashboardBuilder - The CloudDashboardBuilder instance to add Lambda to CloudDasboard. Optional.
 * @property {MetricConfig[]} [metrics] - Custom minitoring metrics configurations. (Optional)
 */
export type CreateCloudQueueProps = {
  accountId: string;
  environment: string;
  name: string;
  region: string;
  serviceName: string;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  datadogMonitors?: DatadogMonitorArgs;
  dlqProps?: DLQProps;
  fifoQueue?: boolean;
  metrics?: MetricConfig[];
  skipDLQ?: boolean;
  visibilityTimeoutSeconds?: number;
};

/**
 * Type for the properties of a Dead Letter Queue.
 * @property {number} retryCount - The number of times to retry before moving the message to the Dead Letter Queue.
 */
export type DLQProps = {
  retryCount?: number;
};

/**
 * Type for a CloudQueue.
 * @property {aws.sqs.Queue} queue - The SQS Queue. Required.
 * @property {string} name - The name of the queue (ex. semaphoreUpdated) Required.
 * @property {string} serviceName - The name of the service (ex. espenses) Required.
 * @property {string} fullName - The full name of the queue (ex. expenses-semaphoreUpdated_dev) Required.
 * @property {string} shortName - The short name of the queue (ex. expenses-semaphoreUpdated) Required.
 * @property {string} environment - The environment (ex. dev) Required.
 * @property {(...funcs: ((cloudQueue: CloudQueue) => void)[]) => CloudQueue} attach - The function to attach integrations. Required.
 * @property {string} url - The url for SQS Queue. Required
 * @property {aws.sqs.Queue} dlq - The Dead Letter Queue associated with the SQS Queue. Optional.
 */
export type CloudQueue = {
  arn: string;
  attach: AttachFunc<CloudQueue>;
  environment: string;
  fullName: string;
  name: string;
  queue: aws.sqs.Queue;
  serviceName: string;
  shortName: string;
  url: string;
  dlq?: aws.sqs.Queue;
};

const DEFAULT_RETRY_COUNT = 5;

const DEFAULT_DLQ_PROPS = {
  retryCount: DEFAULT_RETRY_COUNT,
};

/**
 * Function to create a CloudQueue.
 * @param {CreateCloudQueueProps} props - The properties required to create a CloudQueue.
 * @returns {CloudQueue} - The created CloudQueue.
 */
export const createCloudQueue = (props: CreateCloudQueueProps): CloudQueue => {
  const {
    name,
    serviceName,
    environment,
    region,
    accountId,
    cloudDashboardBuilder,
    datadogMonitors,
    fifoQueue = false,
    metrics = [],
    skipDLQ = false,
    visibilityTimeoutSeconds = 300,
  } = props;

  const shortName = `${serviceName}-${name}`;
  const fullName = `${shortName}_${environment}` + (fifoQueue ? ".fifo" : "");

  const dlqProps = { ...DEFAULT_DLQ_PROPS, ...props.dlqProps };

  let dlq: aws.sqs.Queue;
  let redrivePolicy: pulumi.Output<string> | undefined = undefined;

  if (!skipDLQ) {
    const dlqShortName = `${shortName}-dlq`;
    const dlqFullName = `${dlqShortName}_${environment}`;

    const dlqArgs: aws.sqs.QueueArgs = { name: dlqFullName };
    dlq = new aws.sqs.Queue(dlqShortName, dlqArgs);

    redrivePolicy = dlq.arn.apply((dlqArn) =>
      JSON.stringify({
        maxReceiveCount: dlqProps.retryCount,
        deadLetterTargetArn: dlqArn,
      }),
    );

    // If a CloudDashboardBuilder instance is provided, add the DLQ to the CloudWatch dashboard.
    if (cloudDashboardBuilder) {
      cloudDashboardBuilder.addCloudResource({
        resourceType: CLOUD_RESOURCE_TYPE_SQS_DLQ,
        resourceName: dlq.name,
        resource: dlq,
        metrics,
      });
    }

    // Set up DataDog monitoring for the SQS.
    // The function will use default monitor configurations unless specific monitorArgs are provided.
    createDatadogSQSMetricMonitors({
      accountId,
      environment,
      serviceName,
      resourceName: dlqFullName,
      monitors: datadogMonitors,
    });
  }

  const queueArgs: aws.sqs.QueueArgs = {
    name: fullName,
    fifoQueue,
    redrivePolicy,
    visibilityTimeoutSeconds,
  };
  const queue = new aws.sqs.Queue(`${shortName}-queue`, queueArgs);

  const attach: AttachFunc<CloudQueue> = (...funcs: AttachmentFunc<CloudQueue>[]): CloudQueue => {
    funcs.forEach((func) => {
      func(result);
    });

    return result;
  };

  const url = `https://sqs.${region}.amazonaws.com/${accountId}/${fullName}`;

  const arn = `arn:aws:sqs:${region}:${accountId}:${fullName}`;

  const result: CloudQueue = {
    arn,
    name,
    serviceName,
    fullName,
    shortName,
    queue,
    // @ts-expect-error TS2454
    dlq,
    environment,
    attach,
    url,
  };

  return result;
};
