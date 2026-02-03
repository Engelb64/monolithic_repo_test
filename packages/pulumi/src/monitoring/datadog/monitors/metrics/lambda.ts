import type { EnvironmentName } from "../../../../shared";
import {
  METRIC_UNIT_COUNT,
  METRIC_UNIT_PERCENT,
  METRIC_UNIT_SECONDS,
  type MetricUnit,
} from "../../../types";
import type { DatadogMetricType, MonitorThresholds } from "../types";
import { getDatadogQueryFilterTags, throwUnsupportedMetricTypeError } from "../utils";

/**
 * The `DatadogLambdaMetricType` type defines the type of metric for monitoring various aspects
 * of an AWS Lambda function's performance and usage in DataDog. It includes the following types:
 *
 * - 'NUMBER OF INVOCATIONS': A metric that represents the total number of times the Lambda function has been invoked.
 * - 'NUMBER OF ERRORS': A metric that indicates the total number of invocations that resulted in an error.
 * - 'P95 DURATION': A metric representing the 95th percentile of the function's execution duration,
 *    indicating how long the function runs in 95% of its invocations.
 * - 'NUMBER OF THROTTLES': A metric that shows the number of Lambda function invocation attempts
 *    that were throttled due to concurrency limits.
 * - 'NUMBER OF CONCURRENT EXECUTIONS': A metric that displays the sum of concurrent executions
 *    for a given function at a given point in time, useful for understanding and managing concurrency usage.
 * - 'OUT OF MEMORY EXECUTIONS': A metric that shows the number of times the function runs out of memory.
 *
 * These metric types are used to create and configure monitors in DataDog for specific aspects
 * of Lambda function performance and reliability.
 */
export type DatadogLambdaMetricType =
  | "NUMBER OF ERRORS"
  | "PERCENTAGE OF ERRORS"
  | "P95 DURATION"
  | "NUMBER OF THROTTLES"
  | "NUMBER OF CONCURRENT EXECUTIONS"
  | "OUT OF MEMORY EXECUTIONS";

export const DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS = "NUMBER OF ERRORS";
export const DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS = "PERCENTAGE OF ERRORS";
export const DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95 = "P95 DURATION";
export const DATADOG_LAMBDA_METRIC_TYPE_THROTTLES = "NUMBER OF THROTTLES";
export const DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS = "NUMBER OF CONCURRENT EXECUTIONS";
export const DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY = "OUT OF MEMORY EXECUTIONS";

/**
 * A list of default DataDog Lambda metric types that are enabled for monitoring.
 *
 * This array specifies which Lambda metrics are monitored by default in DataDog. It includes
 * a selection of key performance indicators for AWS Lambda functions, helping to track
 * various aspects of their execution and performance.
 *
 * The default set of enabled Lambda monitors includes:
 * - `DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS`: Monitors the number of errors in Lambda function invocations.
 * - `DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS`: Tracks the percentage of Lambda invocations that result in errors.
 * - `DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95`: Monitors the 95th percentile of execution duration for Lambda functions.
 * - `DATADOG_LAMBDA_METRIC_TYPE_THROTTLES`: Tracks the number of throttle events in Lambda function invocations.
 * - `DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS`: Monitors the number of concurrent executions for Lambda functions.
 * - `DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY`: Monitors the number of times Lambda functions runs of out of memory..
 */
export const DEFAULT_ENABLED_LAMBDA_MONITORS: DatadogLambdaMetricType[] = [
  DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS,
  DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS,
  DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95,
  DATADOG_LAMBDA_METRIC_TYPE_THROTTLES,
  DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS,
  DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY,
];

/**
 * Checks if a given metric type belongs to the set of Lambda metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogLambdaMetricType`. It checks against the `DEFAULT_ENABLED_LAMBDA_MONITORS`
 * array, which contains a list of supported Lambda metric types. This ensures that the metric type
 * is correctly identified as a Lambda-specific metric type, aiding in type-safe operations and logic.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogLambdaMetricType`.
 */
export const isLambdaMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogLambdaMetricType =>
  DEFAULT_ENABLED_LAMBDA_MONITORS.includes(metricType as DatadogLambdaMetricType);

/**
 * Retrieves the measurement unit associated with a specified DataDog Lambda metric type.
 *
 * This function maps different types of DataDog Lambda metrics to their corresponding measurement units.
 * The unit is determined based on the metric type provided as input. Each metric type has a predefined
 * unit such as percent, count, or seconds, which helps in interpreting the metric values accurately.
 *
 * @param {DatadogMetricType} metricType - The type of Lambda metric for which to retrieve the unit.
 *   The metric type should be one of the predefined `DatadogLambdaMetricType` values.
 *
 * @returns {MetricUnit} The measurement unit associated with the specified metric type. If the metric type
 *   is not recognized, it defaults to 'count' (METRIC_UNIT_COUNT).
 */
export const getLambdaMonitorUnitByMetric = (metricType: DatadogMetricType): MetricUnit => {
  if (!isLambdaMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const units: Record<DatadogLambdaMetricType, MetricUnit> = {
    [DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS]: METRIC_UNIT_PERCENT,
    [DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS]: METRIC_UNIT_COUNT,
    [DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95]: METRIC_UNIT_SECONDS,
    [DATADOG_LAMBDA_METRIC_TYPE_THROTTLES]: METRIC_UNIT_COUNT,
    [DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS]: METRIC_UNIT_COUNT,
    [DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY]: METRIC_UNIT_COUNT,
  };

  return units[metricType] || METRIC_UNIT_COUNT;
};

/**
 * Retrieves default monitoring thresholds for a specified DataDog Lambda metric type.
 *
 * This function provides the predefined critical and warning thresholds for various Lambda metrics in DataDog.
 * It returns these thresholds based on the provided metric type, aiding in setting up appropriate monitoring alerts.
 *
 * @param {DatadogMetricType} metricType - The type of Lambda metric for which to retrieve thresholds.
 *   The metric type should be one of the predefined `DatadogLambdaMetricType` values.
 *
 * @returns {MonitorThresholds} An object containing the critical and warning thresholds for the specified metric type.
 *   If the metric type is not recognized, an empty string is returned.
 *
 * Supported metric types and their threshold characteristics:
 * - `DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS`: Percentage thresholds for error rates in Lambda invocations.
 * - `DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS`: Numerical count thresholds for errors in Lambda invocations.
 * - `DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95`: Duration thresholds in seconds for the 95th percentile of Lambda execution times.
 * - `DATADOG_LAMBDA_METRIC_TYPE_THROTTLES`: Numerical count thresholds for throttle events in Lambda invocations.
 * - `DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS`: Numerical count thresholds for concurrent executions of Lambda functions.
 * - `DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY`:  Numerical count thresholds for out of memory Lambda invocations.
 */
export const getLambdaMonitorThresholdsByMetric = (
  metricType: DatadogMetricType,
): MonitorThresholds => {
  if (!isLambdaMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const thresholds: Record<DatadogLambdaMetricType, MonitorThresholds> = {
    [DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS]: { critical: "20", warning: "10" },
    [DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS]: { critical: "3", warning: "1" },
    [DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95]: { critical: "300", warning: "200" },
    [DATADOG_LAMBDA_METRIC_TYPE_THROTTLES]: { critical: "3", warning: "1" },
    [DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS]: { critical: "1000", warning: "700" },
    [DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY]: { critical: "3", warning: "1" },
  };

  return thresholds[metricType] || {};
};

/**
 * Generates a set of default tags for use in Lambda monitor queries within DataDog.
 *
 * This function constructs a standard set of query tags for Lambda monitoring based on the provided environment and Lambda function name.
 * These tags are typically used to filter and categorize DataDog monitor queries specifically for AWS Lambda functions.
 *
 * @param {EnvironmentName} environment - The deployment environment (e.g., 'prod', 'dev', 'stage') of the Lambda function.
 * @param {string} resourceName - The name of the AWS Lambda function.
 *
 * @returns {Record<string, string>} An object containing key-value pairs of default tags for the Lambda monitor.
 *   Includes 'env' for the environment and 'functionname' for the Lambda function name.
 */
export const getDefaultLambdaMonitorQueryTags = (
  environment: EnvironmentName,
  resourceName: string,
): Record<string, string> => {
  return {
    env: environment,
    functionname: resourceName,
  };
};

/**
 * Constructs a DataDog monitor query string based on the specified metric type and other parameters.
 *
 * This function maps different types of DataDog Lambda metrics to their corresponding monitor query strings.
 * It uses the provided metric type, environment, resource name, and threshold values to generate
 * a specific DataDog query for monitoring purposes.
 *
 * @param {CreateMonitorProps} params - Parameters for creating the monitor query.
 *
 * @returns {string} The DataDog monitor query string specific to the given metric type.
 * If the metric type does not match any predefined query, an empty string is returned.
 */
export const getLambdaMonitorQueryByMetric = (
  metricType: DatadogMetricType,
  { critical, warning }: MonitorThresholds,
  tags: Record<string, string> = {},
): string => {
  if (!isLambdaMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  if (critical == "" || warning == "") {
    throw new Error(`Monitor Thresholds not provided for the monitor: ${metricType}.`);
  }

  const formattedTags = getDatadogQueryFilterTags(tags);

  const queries: Record<DatadogLambdaMetricType, string> = {
    [DATADOG_LAMBDA_METRIC_TYPE_DURATION_P95]: `percentile(last_5m):p95:aws.lambda.enhanced.duration{${formattedTags}} > ${critical}`,
    [DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS]: `max(last_5m):max:aws.lambda.concurrent_executions.maximum{${formattedTags}} > ${critical}`,
    [DATADOG_LAMBDA_METRIC_TYPE_NUMBER_OF_ERRORS]: `sum(last_5m):sum:aws.lambda.enhanced.errors{${formattedTags}}.as_count() > ${critical}`,
    [DATADOG_LAMBDA_METRIC_TYPE_THROTTLES]: `sum(last_5m):sum:aws.lambda.throttles{${formattedTags}}.as_count() > ${critical}`,
    [DATADOG_LAMBDA_METRIC_TYPE_PERCENTAGE_OF_ERRORS]: `sum(last_5m):sum:aws.lambda.enhanced.errors{${formattedTags}}.as_count() / sum:aws.lambda.enhanced.invocations{${formattedTags}}.as_count() * 100 > ${critical}`,
    [DATADOG_LAMBDA_METRIC_TYPE_OUT_OF_MEMORY]: `sum(last_5m):sum:aws.lambda.enhanced.out_of_memory{${formattedTags}}.as_count() > ${critical}`,
  };

  return queries[metricType] || "";
};
