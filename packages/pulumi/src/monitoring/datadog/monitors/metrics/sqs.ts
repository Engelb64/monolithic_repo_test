import type { EnvironmentName } from "../../../../shared";
import { METRIC_UNIT_COUNT, METRIC_UNIT_SECONDS, type MetricUnit } from "../../../types";
import type { DatadogMetricType, MonitorThresholds } from "../types";
import { getDatadogQueryFilterTags, throwUnsupportedMetricTypeError } from "../utils";

// Constants for time in seconds
const ONE_DAY_IN_SECONDS = 24 * 60 * 60;
const ONE_WEEK_IN_SECONDS = 7 * ONE_DAY_IN_SECONDS;

/**
 * The `DatadogSQSMetricType` type defines the type of metric for monitoring various aspects
 * of an AWS SQS queue's performance and usage in DataDog. It includes the following types:
 *
 * - 'NUMBER OF VISIBLE MESSAGES': A metric that represents the total number of messages in the SQS queue that are visible.
 * - 'AGE OF OLDEST MESSAGE': A metric indicating the approximate age of the oldest message in the queue,
 *   useful for understanding and managing queue processing efficiency.
 *
 * These metric types are used to create and configure monitors in DataDog for specific aspects
 * of SQS queue performance and message management.
 */
export type DatadogSQSMetricType = "NUMBER OF VISIBLE MESSAGES" | "AGE OF OLDEST MESSAGE";

export const DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES = "NUMBER OF VISIBLE MESSAGES";
export const DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE = "AGE OF OLDEST MESSAGE";

/**
 * A list of default DataDog SQS metric types that are enabled for monitoring.
 *
 * This array specifies which SQS metrics are monitored by default in DataDog. It includes
 * key metrics for monitoring the performance and usage of AWS SQS queues, providing insights
 * into message processing and queue health.
 *
 * The default set of enabled SQS monitors includes:
 * - `DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES`: Monitors the total number of visible messages in the SQS queue.
 * - `DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE`: Tracks the age of the oldest message in the SQS queue, indicating processing delays.
 */
export const DEFAULT_ENABLED_SQS_MONITORS: DatadogSQSMetricType[] = [
  DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES,
  DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE,
];

/**
 * Checks if a given metric type belongs to the set of SQS metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogSQSMetricType`. It checks against the `DEFAULT_ENABLED_SQS_MONITORS`
 * array, which contains a list of supported SQS metric types. This ensures that the metric type
 * is correctly identified as an SQS-specific metric type, aiding in type-safe operations and logic.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogSQSMetricType`.
 */
export const isSQSMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogSQSMetricType =>
  DEFAULT_ENABLED_SQS_MONITORS.includes(metricType as DatadogSQSMetricType);

/**
 * Retrieves the measurement unit associated with a specified DataDog SQS metric type.
 *
 * This function maps different types of DataDog SQS metrics to their corresponding measurement units.
 * The unit is determined based on the metric type provided as input. Each metric type has a predefined
 * unit that aids in accurately interpreting the metric values.
 *
 * @param {DatadogMetricType} metricType - The type of SQS metric for which to retrieve the unit.
 *   The metric type should be one of the predefined `DatadogSQSMetricType` values.
 *
 * @returns {MetricUnit} The measurement unit associated with the specified metric type. If the metric type
 *   is not recognized, it defaults to 'count' (METRIC_UNIT_COUNT).
 */
export const getSQSMonitorUnitByMetric = (metricType: DatadogMetricType): MetricUnit => {
  if (!isSQSMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const units: Record<DatadogSQSMetricType, MetricUnit> = {
    [DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES]: METRIC_UNIT_COUNT,
    [DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE]: METRIC_UNIT_SECONDS,
  };

  return units[metricType] || METRIC_UNIT_COUNT;
};

/**
 * Retrieves default monitoring thresholds for a specified DataDog SQS metric type.
 *
 * This function provides the predefined critical and warning thresholds for various SQS metrics in DataDog.
 * It returns these thresholds based on the provided metric type, aiding in setting up appropriate monitoring alerts.
 *
 * @param {DatadogMetricType} metricType - The type of SQS metric for which to retrieve thresholds.
 *   The metric type should be one of the predefined `DatadogSQSMetricType` values.
 *
 * @returns {MonitorThresholds} An object containing the critical and warning thresholds for the specified metric type.
 *   If the metric type is not recognized, an empty object is returned.
 *
 * Supported metric types and their threshold characteristics:
 * - `DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES`: Numerical count thresholds for the number of visible messages in the queue.
 * - `DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE`: Duration thresholds in seconds for the age of the oldest message in the queue.
 */
export const getSQSMonitorThresholdsByMetric = (
  metricType: DatadogMetricType,
): MonitorThresholds => {
  if (!isSQSMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const thresholds: Record<DatadogSQSMetricType, MonitorThresholds> = {
    [DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES]: { critical: "3", warning: "1" },
    [DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE]: {
      critical: ONE_WEEK_IN_SECONDS.toString(),
      warning: ONE_DAY_IN_SECONDS.toString(),
    },
  };

  return thresholds[metricType] || {};
};

/**
 * Generates a set of default tags for use in SQS monitor queries within DataDog.
 *
 * This function constructs a standard set of query tags for SQS monitoring based on the provided environment and SQS queue name.
 * These tags are typically used to filter and categorize DataDog monitor queries specifically for AWS SQS queues.
 *
 * @param {EnvironmentName} environment - The deployment environment (e.g., 'prod', 'dev', 'stage') of the SQS queue.
 * @param {string} resourceName - The name of the AWS SQS queue.
 *
 * @returns {Record<string, string>} An object containing key-value pairs of default tags for the SQS monitor.
 *   Includes 'env' for the environment and 'queuename' for the SQS queue name.
 */
export const getDefaultSQSMonitorQueryTags = (
  environment: EnvironmentName,
  resourceName: string,
): Record<string, string> => {
  return {
    env: environment,
    queuename: resourceName,
  };
};

/**
 * Constructs a DataDog monitor query string based on the specified AWS SQS metric type and other parameters.
 *
 * This function maps different types of AWS SQS metrics to their corresponding monitor query strings in DataDog.
 * It uses the provided metric type, environment, resource name, and threshold values to generate
 * a specific DataDog query for monitoring purposes.
 *
 * @param {DatadogMetricType} metricType - The type of SQS metric for which to construct the query.
 * @param {MonitorThresholds} monitorThresholds - The critical and warning threshold values for the monitor.
 * @param {Record<string, string>} tags - Optional. Additional tags to include in the query.
 *
 * @returns {string} The DataDog monitor query string specific to the given metric type.
 * If the metric type does not match any predefined query, an empty string is returned.
 */
export const getSQSMonitorQueryByMetric = (
  metricType: DatadogMetricType,
  { critical, warning }: MonitorThresholds,
  tags: Record<string, string> = {},
): string => {
  if (!isSQSMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  if (!critical || !warning) {
    throw new Error(`Monitor Thresholds not provided for the monitor: ${metricType}.`);
  }

  const formattedTags = getDatadogQueryFilterTags(tags);

  const queries: Record<DatadogSQSMetricType, string> = {
    [DATADOG_SQS_METRIC_TYPE_NUMBER_OF_VISIBLE_MESSAGES]: `max(last_10m):max:aws.sqs.approximate_number_of_messages_visible{${formattedTags}} > ${critical}`,
    [DATADOG_SQS_METRIC_TYPE_AGE_OF_OLDEST_MESSAGE]: `max(last_10m):max:aws.sqs.approximate_age_of_oldest_message{${formattedTags}} > ${critical}`,
  };

  return queries[metricType] || "";
};
