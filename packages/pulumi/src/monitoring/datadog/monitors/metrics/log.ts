import type { EnvironmentName } from "../../../../shared";
import type { DatadogMetricType, MonitorThresholds } from "../types";
import { throwUnsupportedMetricTypeError } from "../utils";

/**
 * The `DatadogLogsMetricType` type defines the type of metric for monitoring anomalies across various
 * aspects of an application and infrastructure in DataDog. It includes the following types:
 *
 * - 'NUMBER OF LOG ERRORS': A metric that counts the number of log errors recorded over a specified period,
 *   helping to monitor and track the frequency of errors in application logs.
 *
 * This metric type is used to create and configure monitors in DataDog for tracking the occurrence
 * of log errors in an application's log data.
 */
export type DatadogLogsMetricType = "NUMBER OF LOG ERRORS";

export const DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS = "NUMBER OF LOG ERRORS";

/**
 * Checks if a given metric type belongs to the set of Logs metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogLogsMetricType`.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogLogsMetricType`.
 */
export const isLogsMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogLogsMetricType =>
  [DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS].includes(metricType);

/**
 * Retrieves default monitoring thresholds for a specified DataDog Logs metric type.
 *
 * This function provides the predefined critical and warning thresholds for various Logs metrics in DataDog.
 * It returns these thresholds based on the provided metric type, aiding in setting up appropriate monitoring alerts.
 *
 * @param {DatadogMetricType} metricType - The type of Logs metric for which to retrieve thresholds.
 *   The metric type should be one of the predefined `DatadogLogsMetricType` values.
 *
 * @returns {MonitorThresholds} An object containing the critical and warning thresholds for the specified metric type.
 *   If the metric type is not recognized, an empty object is returned.
 *
 * Supported metric types and their threshold characteristics:
 * - `DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS`: Thresholds for the number of log errors recorded over a specified period.
 */
export const getLogsMonitorThresholdsByMetric = (
  metricType: DatadogMetricType,
): MonitorThresholds => {
  if (!isLogsMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const thresholds: Record<DatadogLogsMetricType, MonitorThresholds> = {
    [DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS]: { critical: "3", warning: "1" },
  };

  return thresholds[metricType] || {};
};

export type LogsMonitorQueryProps = {
  environment: EnvironmentName;
  metricType: DatadogMetricType;
  serviceName: string;
  thresholds: MonitorThresholds;
  searchQuery?: string;
};

/**
 * Constructs a DataDog monitor query string based on the specified metric type, environment, and monitor thresholds.
 *
 * This function generates a specific DataDog query for monitoring purposes based on the provided metric type, environment, and monitor thresholds. It constructs a query string that filters logs based on the specified metric type, environment, and optional search query, and sets conditions for triggering alerts based on the provided critical and warning thresholds.
 *
 * @param {LogsMonitorQueryProps} props - The properties used to generate the monitor query.
 *
 * @returns {string} The DataDog monitor query string specific to the given metric type, environment, and thresholds. If the metric type does not match any predefined query, an empty string is returned.
 *
 * Supported metric types and their corresponding monitor queries:
 * - `DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS`: Query for monitoring log errors matching the specified search query. The query checks for logs with an error status in the specified environment and applies the provided critical threshold for alerting. If no search query is provided, it monitors all log errors in the environment.
 *
 * @throws {Error} Thrown if the metric type is not supported or if monitor thresholds are not provided.
 */
export const getLogsMonitorQueryByMetric = (
  metricType: DatadogMetricType,
  thresholds: MonitorThresholds,
  searchQuery?: string,
): string => {
  if (!isLogsMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const { critical, warning } = thresholds;

  if (critical == "" || warning == "") {
    throw new Error(`Monitor thresholds not provided for the monitor: ${metricType}.`);
  }

  const queries: Record<DatadogLogsMetricType, string> = {
    [DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS]: `logs("status:error ${searchQuery}").index("*").rollup("count").last("5m") > ${critical}`,
  };

  return queries[metricType] || "";
};
