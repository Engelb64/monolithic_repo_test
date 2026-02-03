import type { EnvironmentName } from "../../../../shared";
import type { DatadogMetricType } from "../types";
import { throwUnsupportedMetricTypeError } from "../utils";

/**
 * The `DatadogWatchdogMetricType` type defines the type of metric for monitoring anomalies across various
 * aspects of an application and infrastructure in DataDog. It includes the following types:
 *
 * - 'LOGS ANOMALY': A metric that identifies unusual patterns or unexpected changes in log data,
 *    helping to detect issues or anomalies in application behavior or performance.
 * - 'APM ANOMALY': A metric that detects anomalies in application performance metrics,
 *    such as response times and error rates, indicating potential performance issues or outages.
 * - 'INFRASTRUCTURE ANOMALY': A metric that signals anomalies in infrastructure metrics,
 *    such as CPU usage, memory consumption, or network activity, which may indicate underlying
 *    hardware or network issues affecting the application's reliability or performance.
 *
 * These metric types are used to create and configure monitors in DataDog for specific aspects
 * of application performance, log analysis, and infrastructure reliability.
 */
export type DatadogWatchdogMetricType = "LOGS ANOMALY" | "APM ANOMALY" | "INFRASTRUCTURE ANOMALY";

export const DATADOG_WATCHDOG_METRIC_TYPE_LOGS_ANOMALY = "LOGS ANOMALY";
export const DATADOG_WATCHDOG_METRIC_TYPE_APM_ANOMALY = "APM ANOMALY";
export const DATADOG_WATCHDOG_METRIC_TYPE_INFRASTRUCTURE_ANOMALY = "INFRASTRUCTURE ANOMALY";

/**
 * Checks if a given metric type belongs to the set of Watchdog metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogWatchdogMetricType`.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogWatchdogMetricType`.
 */
export const isWatchdogMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogWatchdogMetricType =>
  [
    DATADOG_WATCHDOG_METRIC_TYPE_LOGS_ANOMALY,
    DATADOG_WATCHDOG_METRIC_TYPE_APM_ANOMALY,
    DATADOG_WATCHDOG_METRIC_TYPE_INFRASTRUCTURE_ANOMALY,
  ].includes(metricType);

/**
 * Constructs a DataDog monitor query string based on the specified metric type and environment.
 *
 * This function generates a specific DataDog query for monitoring purposes
 * based on the provided metric type and environment.
 *
 * Supported metric types include logs anomalies, APM anomalies, and infrastructure anomalies.
 *
 * @param {EnvironmentName} environment - The environment name.
 * @param {DatadogMetricType} metricType - The type of DataDog metric.
 * @returns {string} The DataDog monitor query string specific to the given metric type and environment.
 * If the metric type does not match any predefined query, an empty string is returned.
 * @throws {Error} Throws an error if the metric type is not supported.
 */
export const getWatchdogMonitorQueryByMetric = (
  environment: EnvironmentName,
  metricType: DatadogMetricType,
): string => {
  if (!isWatchdogMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const queries: Record<DatadogWatchdogMetricType, string> = {
    [DATADOG_WATCHDOG_METRIC_TYPE_LOGS_ANOMALY]: `events("source:watchdog tags:"story_category:logs" story_type:logs_pattern_anomaly env:${environment}").rollup("count").by("story_key,env,service,log_source").last("30m") > 0`,
    [DATADOG_WATCHDOG_METRIC_TYPE_APM_ANOMALY]: `events("source:watchdog tags:"story_category:apm" env:${environment}").rollup("count").by("story_key,service,resource_name").last("30m") > 0`,
    [DATADOG_WATCHDOG_METRIC_TYPE_INFRASTRUCTURE_ANOMALY]: `events("source:watchdog tags:"story_category:infrastructure" env:${environment}").rollup("count").by("story_key").last("30m") > 0`,
  };

  return queries[metricType] || "";
};
