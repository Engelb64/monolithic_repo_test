import type aws from "@pulumi/aws";
import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";
import type awsx from "@pulumi/awsx/classic";
import type pulumi from "@pulumi/pulumi";

import { METRIC_UNIT_COUNT } from "../types";
import { METRIC_STATISTIC_MAXIMUM } from "../widgets";

/**
 * The `AlarmComparisonOperatorType` type is used to define the type of comparison operator for alarms.
 * - 'GreaterThanOrEqualToThreshold': A comparison operator type that represents GreaterThanOrEqualToThreshold.
 * - 'GreaterThanThreshold': A comparison operator type that represents GreaterThanThreshold.
 * - 'LessThanThreshold': A comparison operator type that represents LessThanThreshold.
 * - 'LessThanOrEqualToThreshold': A comparison operator type that represents LessThanOrEqualToThreshold.
 */
export type AlarmComparisonOperatorType =
  | typeof ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL
  | typeof ALARM_COMPARISON_OPERATOR_GREATER
  | typeof ALARM_COMPARISON_OPERATOR_LESS
  | typeof ALARM_COMPARISON_OPERATOR_LESS_OR_EQUAL;

export const ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL = "GreaterThanOrEqualToThreshold";
export const ALARM_COMPARISON_OPERATOR_GREATER = "GreaterThanThreshold";
export const ALARM_COMPARISON_OPERATOR_LESS = "LessThanThreshold";
export const ALARM_COMPARISON_OPERATOR_LESS_OR_EQUAL = "LessThanOrEqualToThreshold";

/**
 * Default properties for a metric alarm. These properties will be used as the base for all metric alarms.
 * - period: The period over which the specified statistic is applied. The default is 300.
 * - evaluationPeriods: The number of periods over which data is compared to the specified threshold. The default is 1.
 * - statistic: The statistic to apply to the alarm's associated metric. The default is METRIC_STATISTIC_MAXIMUM.
 * - comparisonOperator: The comparison operator to use when comparing the specified statistic and threshold. The default is ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL.
 */
export const DEFAULT_GENERIC_ALARM_PROPS: aws.cloudwatch.MetricAlarmArgs = {
  period: 300,
  evaluationPeriods: 1,
  datapointsToAlarm: 1,
  statistic: METRIC_STATISTIC_MAXIMUM,
  comparisonOperator: ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL,
};

/**
 * Default properties for an alarm from a metric. These properties will be used as the base for all alarms from metrics.
 * - evaluationPeriods: The number of periods over which data is compared to the specified threshold. The default is 3.
 * - datapointsToAlarm: The number of datapoints to alarm. The default is 1.
 * - threshold: The threshold for the alarm. The default is 1.
 * - comparisonOperator: The comparison operator to use when comparing the specified statistic and threshold. The default is ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL.
 * - actionsEnabled: Indicates whether or not actions should be executed during any changes to the alarm's state.
 */
export const DEFAULT_ALARM_FROM_METRIC_PROPS: awsx.cloudwatch.AlarmArgs = {
  evaluationPeriods: 1,
  datapointsToAlarm: 1,
  threshold: 3,
  comparisonOperator: ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL,
  actionsEnabled: true,
};

/**
 * The name of the default log errors metric.
 */
export const DEFAULT_LOG_ERRORS_METRIC_NAME = "ErrorCount";

/**
 * The namespace of the default log errors metric.
 */
export const DEFAULT_LOG_ERRORS_METRIC_NAMESPACE = "LogMetrics";

/**
 * The filter pattern of the default log errors metric.
 */
export const DEFAULT_LOG_ERRORS_METRIC_FILTER_PATTERN = '{ $.logLevel = "ERROR" }';

/**
 * Default properties for a log metric transformation. These properties will be used as the base for all log metric transformations.
 * - name: The name of the metric. The default is 'ErrorCount'.
 * - namespace: The namespace for the metric. The default is 'LogMetrics'.
 * - value: The value to publish to the metric when a filter pattern matches a log event. The default is '1'.
 * - defaultValue: The value to publish to the metric when a filter pattern does not match a log event. The default is '0'.
 * - unit: The unit of the metric. The default is METRIC_UNIT_COUNT.
 */
export const DEFAULT_LOG_ERRORS_METRIC_TRANSFORMATION_PROPS: aws.types.input.cloudwatch.LogMetricFilterMetricTransformation =
  {
    name: DEFAULT_LOG_ERRORS_METRIC_NAME,
    namespace: DEFAULT_LOG_ERRORS_METRIC_NAMESPACE,
    value: "1",
    defaultValue: "0",
    unit: METRIC_UNIT_COUNT,
  };

/**
 * AlarmConfigType: type is a union type for all the supported alarm types.
 *
 * 'aws.cloudwatch.MetricAlarm': Configuration for an metric alarm.
 * 'GenericMetricAlarmConfig': Configuration for an alarm based on an existing metric.
 * 'LogAlarmConfig': Configuration for creating an alarm based on Log Metric Filter.
 */
export type AlarmConfigType =
  | aws.cloudwatch.MetricAlarm
  | GenericMetricAlarmConfig
  | LogAlarmConfig;

/**
 * The `GenericMetricAlarmConfig` interface is used to define the configuration for creating an alarm
 * from an existing metric. It extends the `awsx.cloudwatch.AlarmArgs` interface and includes a `name` property.
 *
 * @property {string} name - The logical name of the alarm. This name is required when using Pulumi to ensure uniqueness.
 */
export type GenericMetricAlarmConfig = {
  name: string;
} & MetricAlarmArgs;

/**
 * `LogMetricFilterConfig` represents the configuration for creating
 * a CloudWatch Log Metric Filter, which allows for monitoring and alarming
 * on specific patterns in logs.
 *
 * @extends aws.cloudwatch.LogMetricFilterArgs
 *
 * @param {pulumi.Input<string>} name - The name for the log metric filter. This name is required to uniquely identity resource in AWS. (Required)
 * @param {...aws.cloudwatch.LogMetricFilterArgs} - Other CloudWatch Log Metric Filter arguments.
 */
export type LogMetricFilterConfig = {
  name: pulumi.Input<string>;
} & aws.cloudwatch.LogMetricFilterArgs;

/**
 * `LogMetricFilterWithOptLogGroupConfig` represents a version of
 * `LogMetricFilterConfig` where the `logGroupName` property is optional.
 *
 * `LogMetricFilterWithOptLogGroupConfig` derives from `LogMetricFilterConfig` but with an optional `logGroupName`.
 * It utilizes TypeScript's `Omit` utility type to exclude the 'logGroupName' from the base type, and then
 * reintroduces it as an optional property. The `Omit` utility type constructs a type by picking all properties
 * from a given type and then removing specified keys.
 *
 * This is particularly useful in scenarios where a derived configuration type needs to make certain properties
 * optional, which are required in the base configuration.
 *
 * @extends {LogMetricFilterConfig}
 *
 * @param {pulumi.Input<string>} [logGroupName] - The name of the log group. (Optional)
 * @param {...Omit<LogMetricFilterConfig, 'logGroupName'>} - Other properties excluding `logGroupName`.
 */
export type LogMetricFilterWithOptLogGroupConfig = {
  logGroupName?: pulumi.Input<string>;
} & Omit<LogMetricFilterConfig, "logGroupName">;

/**
 * `LogAlarmConfig` defines the configuration for creating
 * an alarm based on a log metric filter.
 *
 * @param {LogMetricFilterConfig} filterConfig - The configuration for the log metric filter. (Required)
 * @param {GenericMetricAlarmConfig} alarmConfig - The configuration for creating an alarm for the provided log metric filter. (Required)
 */
export type LogAlarmConfig = {
  alarmConfig: GenericMetricAlarmConfig;
  filterConfig: LogMetricFilterConfig;
};

/**
 * `LogAlarmWithOptLogGroupConfig` defines the configuration for creating
 * an alarm based on a log metric filter with an optional `logGroupName`.
 *
 * This type is particularly useful in scenarios where the log group is created
 * within specific cloud resource modules, like `CloudLambda` or `CloudStepFunction`,
 * and its name is known only within that module. By making the `logGroupName` optional,
 * it allows for more flexible configurations that accommodate these module-centric
 * design patterns.
 *
 * @param {LogMetricFilterWithOptLogGroupConfig} filterConfig - The configuration for the log metric filter with an optional `logGroupName`. This accommodates scenarios where the log group name might be determined dynamically within cloud resource modules. (Required)
 * @param {GenericMetricAlarmConfig} alarmConfig - The configuration for creating an alarm from an existing metric. (Required)
 */
export type LogAlarmWithOptLogGroupConfig = {
  alarmConfig: GenericMetricAlarmConfig;
  filterConfig: LogMetricFilterWithOptLogGroupConfig;
};
