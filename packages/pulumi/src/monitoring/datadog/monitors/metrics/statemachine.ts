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
 * The `DatadogStateMachineMetricType` type defines the type of metric for monitoring various aspects
 * of an AWS Step Functions State Machine's performance and usage in DataDog. It includes the following types:
 *
 * - 'EXECUTIONS FAILED': A metric that represents the total number of failed executions of the state machine.
 * - 'EXECUTIONS FAILED PERCENTAGE': A metric that indicates the percentage of executions that resulted in a failure.
 * - 'EXECUTION TIME': A metric representing the time interval, between execution started and it ended.
 *
 * These metric types are used to create and configure monitors in DataDog for specific aspects
 * of State Machine performance and reliability.
 */
export type DatadogStateMachineMetricType =
  | "EXECUTIONS FAILED"
  | "EXECUTIONS FAILED PERCENTAGE"
  | "EXECUTION TIME";

export const DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED = "EXECUTIONS FAILED";
export const DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE =
  "EXECUTIONS FAILED PERCENTAGE";
export const DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME = "EXECUTION TIME";

/**
 * A list of default DataDog State Machine metric types that are enabled for monitoring.
 *
 * This array specifies which State Machine metrics are monitored by default in DataDog. It includes
 * key metrics for monitoring the performance and reliability of AWS Step Functions State Machines,
 * helping to track various aspects of their execution.
 *
 * The default set of enabled State Machine monitors includes:
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED`: Monitors the number of failed executions of the state machine.
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE`: Tracks the percentage of state machine executions that result in failures.
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME`: Monitors the time interval, between execution started and it ended.
 */
export const DEFAULT_ENABLED_STATE_MACHINE_MONITORS: DatadogStateMachineMetricType[] = [
  DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED,
  DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE,
  DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME,
];

/**
 * Checks if a given metric type belongs to the set of State Machine metric types.
 *
 * This function acts as a type guard, determining if the provided `metricType` is one of the
 * predefined `DatadogStateMachineMetricType`. It checks against the `DEFAULT_ENABLED_STATE_MACHINE_MONITORS`
 * array, which contains a list of supported State Machine metric types. This ensures that the metric type
 * is correctly identified as a State Machine-specific metric type, aiding in type-safe operations and logic.
 *
 * @param metricType - The metric type to check, of type `DatadogMetricType`.
 * @returns A boolean value indicating whether `metricType` is a `DatadogStateMachineMetricType`.
 */
export const isStateMachineMetricType = (
  metricType: DatadogMetricType,
): metricType is DatadogStateMachineMetricType =>
  DEFAULT_ENABLED_STATE_MACHINE_MONITORS.includes(metricType as DatadogStateMachineMetricType);

/**
 * Retrieves the measurement unit associated with a specified DataDog State Machine metric type.
 *
 * This function maps different types of DataDog State Machine metrics to their corresponding measurement units.
 * The unit is determined based on the metric type provided as input. Each metric type has a predefined
 * unit such as percent, count, or milliseconds, which helps in interpreting the metric values accurately.
 *
 * @param {DatadogMetricType} metricType - The type of State Machine metric for which to retrieve the unit.
 *   The metric type should be one of the predefined `DatadogStateMachineMetricType` values.
 *
 * @returns {MetricUnit} The measurement unit associated with the specified metric type. If the metric type
 *   is not recognized, it defaults to 'count' (METRIC_UNIT_COUNT).
 */
export const getStateMachineMonitorUnitByMetric = (metricType: DatadogMetricType): MetricUnit => {
  if (!isStateMachineMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const units: Record<DatadogStateMachineMetricType, MetricUnit> = {
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED]: METRIC_UNIT_COUNT,
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE]: METRIC_UNIT_PERCENT,
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME]: METRIC_UNIT_MILLISECONDS,
  };

  return units[metricType] || METRIC_UNIT_COUNT;
};

/**
 * Retrieves default monitoring thresholds for a specified DataDog State Machine metric type.
 *
 * This function provides the predefined critical and warning thresholds for various State Machine metrics in DataDog.
 * It returns these thresholds based on the provided metric type, aiding in setting up appropriate monitoring alerts.
 *
 * @param {DatadogMetricType} metricType - The type of State Machine metric for which to retrieve thresholds.
 *   The metric type should be one of the predefined `DatadogStateMachineMetricType` values.
 *
 * @returns {MonitorThresholds} An object containing the critical and warning thresholds for the specified metric type.
 *   If the metric type is not recognized, an empty object is returned.
 *
 * Supported metric types and their threshold characteristics:
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED`: Numerical count thresholds for failed state machine executions.
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE`: Percentage thresholds for the rate of failed state machine executions.
 * - `DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME`: Duration thresholds in milliseconds for the time interval, between execution started and it ended.
 */
export const getStateMachineMonitorThresholdsByMetric = (
  metricType: DatadogMetricType,
): MonitorThresholds => {
  if (!isStateMachineMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  const thresholds: Record<DatadogStateMachineMetricType, MonitorThresholds> = {
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED]: { critical: "3", warning: "1" },
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE]: {
      critical: "20",
      warning: "10",
    },
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME]: { critical: "150000", warning: "100000" },
  };

  return thresholds[metricType] || {};
};

/**
 * Generates a set of default tags for use in State Machine monitor queries within DataDog.
 *
 * This function constructs a standard set of query tags for State Machine monitoring based on the provided environment and State Machine name.
 * These tags are typically used to filter and categorize DataDog monitor queries specifically for AWS Step Functions (State Machines).
 *
 * @param {EnvironmentName} environment - The deployment environment (e.g., 'prod', 'dev', 'stage') of the State Machine.
 * @param {string} resourceName - The name of the AWS Step Functions State Machine.
 *
 * @returns {Record<string, string>} An object containing key-value pairs of default tags for the State Machine monitor.
 *   Includes 'env' for the environment and 'statemachinename' for the State Machine name.
 */
export const getDefaultStateMachineMonitorQueryTags = (
  environment: EnvironmentName,
  resourceName: string,
): Record<string, string> => {
  return {
    env: environment,
    statemachinename: resourceName,
  };
};

/**
 * Constructs a DataDog monitor query string based on the specified State Machine metric type and other parameters.
 *
 * This function maps different types of DataDog State Machine metrics to their corresponding monitor query strings.
 * It uses the provided metric type, environment, state machine name, and threshold values to generate
 * a specific DataDog query for monitoring purposes.
 *
 * @param {DatadogMetricType} metricType - The type of State Machine metric for which to construct the query.
 * @param {MonitorThresholds} monitorThresholds - The critical and warning threshold values for the monitor.
 * @param {Record<string, string>} tags - Optional. Additional tags to include in the query.
 *
 * @returns {string} The DataDog monitor query string specific to the given metric type.
 * If the metric type does not match any predefined query, an empty string is returned.
 */
export const getStateMachineMonitorQueryByMetric = (
  metricType: DatadogMetricType,
  { critical, warning }: MonitorThresholds,
  tags: Record<string, string> = {},
): string => {
  if (!isStateMachineMetricType(metricType)) throwUnsupportedMetricTypeError(metricType);

  if (!critical || !warning) {
    throw new Error(`Monitor Thresholds not provided for the monitor: ${metricType}.`);
  }

  const formattedTags = getDatadogQueryFilterTags(tags);

  const queries: Record<DatadogStateMachineMetricType, string> = {
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED]: `sum(last_5m):sum:aws.states.enhanced.execution.failed{${formattedTags}}.as_count() > ${critical}`,
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTIONS_FAILED_PERCENTAGE]: `sum(last_5m):sum:aws.states.enhanced.execution.failed{${formattedTags}}.as_count() / sum:aws.states.enhanced.execution.started{${formattedTags}}.as_count() * 100 > ${critical}`,
    [DATADOG_STATE_MACHINE_METRIC_TYPE_EXECUTION_TIME]: `avg(last_5m):avg:aws.states.enhanced.execution.execution_time{${formattedTags}} > ${critical}`,
  };

  return queries[metricType] || "";
};
