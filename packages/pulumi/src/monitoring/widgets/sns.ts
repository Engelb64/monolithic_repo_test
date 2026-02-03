import * as awsx from "@pulumi/awsx/classic";

import {
  METRIC_UNIT_BYTES,
  type CloudResourceConfig,
  type MetricConfig,
  type ResourceWidgets,
} from "../types";
import { METRIC_STATISTIC_MAXIMUM, METRIC_STATISTIC_SUM } from "./types";
import { generatCloudResourceWidgets } from "./utils";

/**
 * The `SnsMetricType` type is used to define the type of metric for monitoring various metrics
 * associated with an AWS SNS topic.
 * - 'NUMBER_OF_MESSAGES_PUBLISHED': A metric that displays the number of messages published to your Amazon SNS topics.
 * - 'NUMBER_OF_NOTIFICATIONS_DELIVERED': A metric that displays the number of messages successfully delivered from your Amazon SNS topics to subscribing endpoints.
 * - 'NUMBER_OF_NOTIFICATIONS_FAILED': A metric that displays the number of messages that Amazon SNS failed to deliver.
 * - 'NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_NO_MESSAGE_ATTRIBUTES': A metric that displays the number of messages that were rejected by subscription filter policies because the messages have no attributes.
 * - 'NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_INVALID_ATTRIBUTES': A metric that displays the number of messages that were rejected by subscription filter policies because the messages' attributes are invalid.
 * - 'PUBLISH_SIZE': A metric that displays the number of database connections in use.
 * - 'SMS_MONTH_TO_DATE_SPENT_USD': A metric that displays the charges you have accrued since the start of the current calendar month for sending SMS messages.
 * - 'SMS_SUCCESS_RATE': A metric that displays the rate of successful SMS message deliveries.
 */
export type SnsMetricType =
  | typeof SNS_METRIC_TYPE_NUMBER_OF_MESSAGES_PUBLISHED
  | typeof SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_DELIVERED
  | typeof SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FAILED
  | typeof SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_NO_MESSAGE_ATTRIBUTES
  | typeof SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_INVALID_ATTRIBUTES
  | typeof SNS_METRIC_TYPE_PUBLISH_SIZE
  | typeof SNS_METRIC_TYPE_SMS_MONTH_TO_DATE_SPENT_USD
  | typeof SNS_METRIC_TYPE_SMS_SUCCESS_RATE;

export const SNS_METRIC_TYPE_NUMBER_OF_MESSAGES_PUBLISHED = "NUMBER_OF_MESSAGES_PUBLISHED";
export const SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_DELIVERED =
  "NUMBER_OF_NOTIFICATIONS_DELIVERED";
export const SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FAILED = "NUMBER_OF_NOTIFICATIONS_FAILED";
export const SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_NO_MESSAGE_ATTRIBUTES =
  "NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_NO_MESSAGE_ATTRIBUTES";
export const SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_INVALID_ATTRIBUTES =
  "NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_INVALID_ATTRIBUTES";
export const SNS_METRIC_TYPE_PUBLISH_SIZE = "PUBLISH_SIZE";
export const SNS_METRIC_TYPE_SMS_MONTH_TO_DATE_SPENT_USD = "SMS_MONTH_TO_DATE_SPENT_USD";
export const SNS_METRIC_TYPE_SMS_SUCCESS_RATE = "SMS_SUCCESS_RATE";

/**
 * `DEFAULT_SNS_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS SNS topics.
 * Each `MetricConfig` object includes the metric type, period, statistic and other props from MetricCobfig type.
 * - 'metricType': The type of metric (e.g., 'NUMBER_OF_MESSAGES_PUBLISHED', 'NUMBER_OF_NOTIFICATIONS_DELIVERED', 'NUMBER_OF_NOTIFICATIONS_FAILED', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'unit': The unit of a metric
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', 'AVERAGE', etc.)
 */
const DEFAULT_SNS_METRICS: MetricConfig[] = [
  {
    metricType: SNS_METRIC_TYPE_NUMBER_OF_MESSAGES_PUBLISHED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FAILED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SNS_METRIC_TYPE_PUBLISH_SIZE,
    period: 300,
    unit: METRIC_UNIT_BYTES,
    statistic: METRIC_STATISTIC_MAXIMUM,
  },
];

/**
 * `SnsMetricGenerator` is a type that represents a function which generates a CloudWatch Sns metric.
 * The function takes an optional parameter of type `awsx.sns.metrics.SnsMetricChange`.
 * It returns a `awsx.cloudwatch.Metric` object.
 */
export type SnsMetricGenerator = (
  change?: awsx.sns.metrics.SnsMetricChange,
) => awsx.cloudwatch.Metric;

/**
 * `metricMethodMap` is a Map object that maps `SnsMetricType` to `SnsMetricGenerator`.
 * It provides a way to generate specific CloudWatch SNS metrics based on the metric type.
 */
const metricMethodMap = new Map<SnsMetricType, SnsMetricGenerator>([
  [SNS_METRIC_TYPE_NUMBER_OF_MESSAGES_PUBLISHED, awsx.sns.metrics.numberOfMessagesPublished],
  [
    SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_DELIVERED,
    awsx.sns.metrics.numberOfNotificationsDelivered,
  ],
  [SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FAILED, awsx.sns.metrics.numberOfNotificationsFailed],
  [
    SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_NO_MESSAGE_ATTRIBUTES,
    awsx.sns.metrics.numberOfNotificationsFilteredOut_NoMessageAttributes,
  ],
  [
    SNS_METRIC_TYPE_NUMBER_OF_NOTIFICATIONS_FILTERED_OUT_INVALID_ATTRIBUTES,
    awsx.sns.metrics.numberOfNotificationsFilteredOut_InvalidAttributes,
  ],
  [SNS_METRIC_TYPE_PUBLISH_SIZE, awsx.sns.metrics.publishSize],
  [SNS_METRIC_TYPE_SMS_MONTH_TO_DATE_SPENT_USD, awsx.sns.metrics.smsMonthToDateSpentUSD],
  [SNS_METRIC_TYPE_SMS_SUCCESS_RATE, awsx.sns.metrics.smsSuccessRate],
]);

/**
 * `generateSnsWidgets` is a function that generates an array of CloudWatch widgets for a given AWS SNS resource.
 *
 * @param {CloudResourceConfig} props - The configuration for the AWS SNS resource,
 *   including its name, resource object, and metrics (if any).
 * @returns {ResourceWidgets} An object containing two arrays:
 *   - `widgets`: The CloudWatch widgets generated for the SNS topic.
 *   - `alarms`: The CloudWatch Alarms generated based on the metric alarm configurations.
 */
export const generateSnsWidgets = (props: CloudResourceConfig): ResourceWidgets => {
  const metricResource: awsx.sns.metrics.SnsMetricChange = {
    topic: props.resource as unknown as awsx.sns.metrics.SnsMetricChange["topic"],
  };

  return generatCloudResourceWidgets({
    resourceConfig: props,
    defaultMetrics: DEFAULT_SNS_METRICS,
    metricResource,
    metricMethodMap,
  });
};
