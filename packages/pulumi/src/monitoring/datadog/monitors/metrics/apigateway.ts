import type { EnvironmentName } from "../../../../shared";
import {
  METRIC_UNIT_COUNT,
  METRIC_UNIT_MILLISECONDS,
  METRIC_UNIT_PERCENT,
  type MetricUnit,
} from "../../../types";
import type { DatadogMetricType, MonitorThresholds } from "../types";
import { getDatadogQueryFilterTags, throwUnsupportedMetricTypeError } from "../utils";

/**
 * The `DatadogApiGatewayMetricType` type defines the type of metric for monitoring various aspects
 * of an AWS API Gateway's performance and usage in DataDog. It includes the following types:
 *
 * - 'LATENCY': A metric that represents the time between when a request is sent to API Gateway and when a response is received.
 * - 'PERCENTAGE OF 5XX ERRORS': A metric that indicates the percentage of server error responses (status codes 500-599) returned by API Gateway.
 * - 'PERCENTAGE OF 4XX ERRORS': A metric that indicates the percentage of client error responses (status codes 400-499) returned by API Gateway.
 *
 * These metric types are used to create and configure monitors in DataDog for specific aspects
 * of API Gateway performance and reliability.
 */
export type DatadogApiGatewayMetricType =
  | "LATENCY"
  | "PERCENTAGE OF 5XX ERRORS"
  | "PERCENTAGE OF 4XX ERRORS";

export const DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY = "LATENCY";
export const DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS = "PERCENTAGE OF 5XX ERRORS";
export const DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS = "PERCENTAGE OF 4XX ERRORS";

/**
 * A list of default DataDog API Gateway metric types that are enabled for monitoring.
 *
 * This array specifies which API Gateway metrics are monitored by default in DataDog. It includes
 * a selection of key performance indicators for AWS API Gateway, helping to track
 * various aspects of its performance and reliability.
 *
 * The default set of enabled API Gateway monitors includes:
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY`: Monitors the latency of API Gateway responses.
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS`: Tracks the percentage of server error (5xx) responses from API Gateway.
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS`: Monitors the percentage of client error (4xx) responses from API Gateway.
 */
export const DEFAULT_ENABLED_API_GATEWAY_MONITORS: DatadogApiGatewayMetricType[] = [
  DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY,
  DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS,
  DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS,
];

/**
 * Checks if a given metric type belongs to the set of API Gateway metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogApiGatewayMetricType`. It checks against the `DEFAULT_ENABLED_API_GATEWAY_MONITORS`
 * array, which contains a list of supported API Gateway metric types. This ensures that the metric type
 * is correctly identified as an API Gateway-specific metric type, aiding in type-safe operations and logic.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogApiGatewayMetricType`.
 */
export const isApiGatewayMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogApiGatewayMetricType =>
  DEFAULT_ENABLED_API_GATEWAY_MONITORS.includes(metricType as DatadogApiGatewayMetricType);

/**
 * Retrieves the measurement unit associated with a specified DataDog API Gateway metric type.
 *
 * This function maps different types of DataDog API Gateway metrics to their corresponding measurement units.
 * The unit is determined based on the metric type provided as input. The unit for latency is milliseconds,
 * while the units for error percentage metrics are in percent, which helps in interpreting the metric values accurately.
 *
 * @param {DatadogMetricType} metricType - The type of API Gateway metric for which to retrieve the unit.
 *   The metric type should be one of the predefined `DatadogApiGatewayMetricType` values.
 *
 * @returns {MetricUnit} The measurement unit associated with the specified metric type. If the metric type
 *   is not recognized, it defaults to 'percent' (METRIC_UNIT_PERCENT) for percentage metrics or 'milliseconds' (METRIC_UNIT_MILLISECONDS) for latency.
 */
export const getApiGatewayMonitorUnitByMetric = (metricType: DatadogMetricType): MetricUnit => {
  if (!isApiGatewayMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const units: Record<DatadogApiGatewayMetricType, MetricUnit> = {
    [DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY]: METRIC_UNIT_MILLISECONDS,
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS]: METRIC_UNIT_PERCENT,
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS]: METRIC_UNIT_PERCENT,
  };

  return units[metricType] || METRIC_UNIT_COUNT;
};

/**
 * Retrieves default monitoring thresholds for a specified DataDog API Gateway metric type.
 *
 * This function provides the predefined critical and warning thresholds for various API Gateway metrics in DataDog.
 * It returns these thresholds based on the provided metric type, aiding in setting up appropriate monitoring alerts.
 *
 * @param {DatadogMetricType} metricType - The type of API Gateway metric for which to retrieve thresholds.
 *   The metric type should be one of the predefined `DatadogApiGatewayMetricType` values.
 *
 * @returns {MonitorThresholds} An object containing the critical and warning thresholds for the specified metric type.
 *   If the metric type is not recognized, an empty object is returned.
 *
 * Supported metric types and their threshold characteristics:
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY`: Latency thresholds in milliseconds.
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS`: Percentage thresholds for 5xx errors.
 * - `DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS`: Percentage thresholds for 4xx errors.
 */
export const getApiGatewayMonitorThresholdsByMetric = (
  metricType: DatadogMetricType,
): MonitorThresholds => {
  if (!isApiGatewayMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const thresholds: Record<DatadogApiGatewayMetricType, MonitorThresholds> = {
    [DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY]: { critical: "3000", warning: "1000" },
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS]: { critical: "20", warning: "10" },
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS]: { critical: "20", warning: "10" },
  };

  return thresholds[metricType] || {};
};

/**
 * Generates a set of default tags for use in API Gateway monitor queries within DataDog.
 *
 * This function constructs a standard set of query tags for API Gateway monitoring based on the provided environment and API Gateway name.
 * These tags are typically used to filter and categorize DataDog monitor queries specifically for AWS API Gateway.
 *
 * @param {EnvironmentName} environment - The deployment environment (e.g., 'prod', 'dev', 'stage') of the API Gateway.
 * @param {string} resourceName - The name of the AWS API Gateway.
 *
 * @returns {Record<string, string>} An object containing key-value pairs of default tags for the API Gateway monitor.
 *   Includes 'env' for the environment and 'apiname' for the API Gateway name.
 */
export const getDefaultApiGatewayMonitorQueryTags = (
  environment: EnvironmentName,
  resourceName: string,
): Record<string, string> => {
  return {
    env: environment,
    apiname: resourceName,
  };
};

/**
 * Constructs a DataDog monitor query string based on the specified API Gateway metric type and other parameters.
 *
 * This function maps different types of DataDog API Gateway metrics to their corresponding monitor query strings.
 * It uses the provided metric type, environment, API name, and threshold values to generate
 * a specific DataDog query for monitoring purposes.
 *
 * @param {DatadogMetricType} metricType - The type of API Gateway metric for which to create the query.
 * @param {MonitorThresholds} monitorThresholds - The critical and warning thresholds for the monitor.
 * @param {Record<string, string>} tags - Additional tags to include in the query.
 *
 * @returns {string} The DataDog monitor query string specific to the given API Gateway metric type.
 * If the metric type does not match any predefined query, an empty string is returned.
 */
export const getApiGatewayMonitorQueryByMetric = (
  metricType: DatadogMetricType,
  { critical, warning }: MonitorThresholds,
  tags: Record<string, string> = {},
): string => {
  if (!isApiGatewayMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  if (critical == "" || warning == "") {
    throw new Error(`Monitor Thresholds not provided for the monitor: ${metricType}.`);
  }

  const formattedTags = getDatadogQueryFilterTags(tags);

  const queries: Record<DatadogApiGatewayMetricType, string> = {
    [DATADOG_API_GATEWAY_METRIC_TYPE_LATENCY]: `min(last_1m):avg:aws.apigateway.latency{${formattedTags}} > ${critical}`,
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_5XX_ERRORS]: `min(last_1m):avg:aws.apigateway.5xxerror{${formattedTags}} / avg:aws.apigateway.count{${formattedTags}} * 100 > ${critical}`,
    [DATADOG_API_GATEWAY_METRIC_TYPE_PERCENTAGE_OF_4XX_ERRORS]: `min(last_1m):avg:aws.apigateway.4xxerror{${formattedTags}} / avg:aws.apigateway.count{${formattedTags}} * 100 > ${critical}`,
  };

  return queries[metricType] || "";
};
