import type aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx/classic";

import {
  CLOUD_RESOURCE_TYPE_SQS,
  type CloudResourceConfig,
  type MetricConfig,
  type ResourceWidgets,
} from "../types";
import {
  ALARM_METRIC_COLOR,
  METRIC_STATISTIC_AVERAGE,
  METRIC_STATISTIC_MAXIMUM,
  METRIC_STATISTIC_SUM,
} from "./types";
import { generatCloudResourceWidgets } from "./utils";

/**
 * The `SqsMetricType` type is used to define the type of metric for monitoring various metrics
 * associated with an AWS SQS queue.
 * - 'APPROXIMATE_AGE_OF_OLDEST_MESSAGE': A metric that displays the approximate age of the oldest message in the queue.
 * - 'APPROXIMATE_NUMBER_OF_MESSAGES_DELAYED': A metric that displays the number of messages in the queue that are delayed and not available for reading immediately.
 * - 'APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE': A metric that displays the number of messages in the queue that are not visible.
 * - 'APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE': A metric that displays the number of messages in the queue that are visible.
 * - 'NUMBER_OF_EMPTY_RECEIVES': A metric that displays the number of ReceiveMessage API calls that did not return a message.
 * - 'NUMBER_OF_MESSAGES_DELETED': A metric that displays the number of messages deleted from the queue.
 * - 'NUMBER_OF_MESSAGES_RECEIVED': A metric that displays the number of messages returned by calls to the ReceiveMessage API action.
 * - 'NUMBER_OF_MESSAGES_SENT': A metric that displays the number of messages added to a queue.
 * - 'SENT_MESSAGE_SIZE': A metric that displays the size of messages added to a queue.
 */
export type SqsMetricType =
  | typeof SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE
  | typeof SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_DELAYED
  | typeof SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE
  | typeof SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE
  | typeof SQS_METRIC_TYPE_NUMBER_OF_EMPTY_RECEIVES
  | typeof SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_DELETED
  | typeof SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_RECEIVED
  | typeof SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_SENT
  | typeof SQS_METRIC_TYPE_SENT_MESSAGE_SIZE;

export const SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE =
  "APPROXIMATE_AGE_OF_OLDEST_MESSAGE";
export const SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_DELAYED =
  "APPROXIMATE_NUMBER_OF_MESSAGES_DELAYED";
export const SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE =
  "APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE";
export const SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE =
  "APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE";
export const SQS_METRIC_TYPE_NUMBER_OF_EMPTY_RECEIVES = "NUMBER_OF_EMPTY_RECEIVES";
export const SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_DELETED = "NUMBER_OF_MESSAGES_DELETED";
export const SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_RECEIVED = "NUMBER_OF_MESSAGES_RECEIVED";
export const SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_SENT = "NUMBER_OF_MESSAGES_SENT";
export const SQS_METRIC_TYPE_SENT_MESSAGE_SIZE = "SENT_MESSAGE_SIZE";

/**
 * `DEFAULT_SQS_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS SQS queues.
 * Each `MetricConfig` object includes the metric type, period, and statistic.
 * - 'metricType': The type of metric (e.g., 'APPROXIMATE_AGE_OF_OLDEST_MESSAGE', 'APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', 'MAXIMUM', etc.)
 */
const DEFAULT_SQS_METRICS: MetricConfig[] = [
  {
    metricType: SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE,
    period: 300,
    statistic: METRIC_STATISTIC_MAXIMUM,
  },
  {
    metricType: SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE,
    period: 300,
    statistic: METRIC_STATISTIC_AVERAGE,
  },
  {
    metricType: SQS_METRIC_TYPE_SENT_MESSAGE_SIZE,
    period: 300,
    statistic: METRIC_STATISTIC_MAXIMUM,
  },
  {
    metricType: SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_RECEIVED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_SENT,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SQS_METRIC_TYPE_NUMBER_OF_EMPTY_RECEIVES,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
];

/**
 * `DEFAULT_SQS_DLQ_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS SQS DeadLetter queues.
 * Each `MetricConfig` object includes the metric type, period, and statistic.
 * - 'metricType': The type of metric (e.g., 'APPROXIMATE_AGE_OF_OLDEST_MESSAGE', 'APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', 'MAXIMUM', etc.)
 */
const DEFAULT_SQS_DLQ_METRICS: MetricConfig[] = [
  {
    metricType: SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE,
    period: 300,
    statistic: METRIC_STATISTIC_MAXIMUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE,
    period: 60,
    statistic: METRIC_STATISTIC_MAXIMUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_DELETED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
];

/**
 * `SqsMetricChange` is an interface that represents the changes in SQS metrics.
 * It extends the `awsx.cloudwatch.MetricChange` interface and includes an optional `queue` property.
 * - 'queue': An optional property that represents an AWS SQS Queue.
 */
export type SqsMetricChange = {
  queue?: aws.sqs.Queue;
} & awsx.cloudwatch.MetricChange;

/**
 * `SqsMetricGenerator` is a type that represents a function which generates a CloudWatch SQS metric.
 * The function takes an optional parameter of type `awsx.lambda.metrics.SqsMetricChange`.
 * It returns a `awsx.cloudwatch.Metric` object.
 */
export type SqsMetricGenerator = typeof awsx.sqs.metrics.approximateAgeOfOldestMessage;

/**
 * `metricMethodMap` is a Map object that maps `SqsMetricType` to `SqsMetricGenerator`.
 * It provides a way to generate specific CloudWatch SQS metrics based on the metric type.
 */
const metricMethodMap = new Map<string, SqsMetricGenerator>([
  [
    SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE,
    awsx.sqs.metrics.approximateAgeOfOldestMessage,
  ],
  [
    SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_DELAYED,
    awsx.sqs.metrics.approximateNumberOfMessagesDelayed,
  ],
  [
    SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE,
    awsx.sqs.metrics.approximateNumberOfMessagesNotVisible,
  ],
  [
    SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE,
    awsx.sqs.metrics.approximateNumberOfMessagesVisible,
  ],
  [SQS_METRIC_TYPE_NUMBER_OF_EMPTY_RECEIVES, awsx.sqs.metrics.numberOfEmptyReceives],
  [SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_DELETED, awsx.sqs.metrics.numberOfMessagesDeleted],
  [SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_RECEIVED, awsx.sqs.metrics.numberOfMessagesReceived],
  [SQS_METRIC_TYPE_NUMBER_OF_MESSAGES_SENT, awsx.sqs.metrics.numberOfMessagesSent],
  [SQS_METRIC_TYPE_SENT_MESSAGE_SIZE, awsx.sqs.metrics.sentMessageSize],
]);

/**
 * `generateSqsWidgets` is a function that generates an array of CloudWatch widgets for a given AWS SQS resource.
 *
 * @param {CloudResourceConfig} props - The configuration for the AWS SQS resource,
 *   including its name, resource object, and metrics (if any).
 * @returns {ResourceWidgets} An object containing two arrays:
 *   - `widgets`: The CloudWatch widgets generated for the SQS queue.
 *   - `alarms`: The CloudWatch Alarms generated based on the metric alarm configurations.
 */
export const generateSqsWidgets = (props: CloudResourceConfig): ResourceWidgets => {
  const metricResource: SqsMetricChange = {
    queue: props.resource as aws.sqs.Queue,
  };

  const deafultMetrics: MetricConfig[] =
    props.resourceType === CLOUD_RESOURCE_TYPE_SQS ? DEFAULT_SQS_METRICS : DEFAULT_SQS_DLQ_METRICS;

  return generatCloudResourceWidgets({
    resourceConfig: props,
    defaultMetrics: deafultMetrics,
    metricResource,
    metricMethodMap,
  });
};
