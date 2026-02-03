import * as aws from "@pulumi/aws";
import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";
import * as pulumi from "@pulumi/pulumi";

import { formatToPascalCase } from "../widgets";
import {
  ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL,
  DEFAULT_ALARM_FROM_METRIC_PROPS,
  DEFAULT_GENERIC_ALARM_PROPS,
  type GenericMetricAlarmConfig,
  type LogMetricFilterConfig,
} from "./types";

/**
 * Creates a CloudWatch metric alarm using the provided alarm configuration.
 *
 * @param alarmConfig The configuration required to create the alarm.
 * @returns The created metric alarm.
 */
export const createGenericMetricAlarm = (
  alarmConfig: GenericMetricAlarmConfig,
): aws.cloudwatch.MetricAlarm =>
  new aws.cloudwatch.MetricAlarm(alarmConfig.name, {
    ...DEFAULT_GENERIC_ALARM_PROPS,
    ...alarmConfig,
  });

/**
 * Creates a CloudWatch log metric filter using the provided filter configuration.
 *
 * @param filterConfig The configuration required to create the log metric filter.
 * @returns The created log metric filter.
 */
const createLogMetricFilter = (
  filterConfig: LogMetricFilterConfig,
): aws.cloudwatch.LogMetricFilter | null =>
  typeof filterConfig.name === "string"
    ? new aws.cloudwatch.LogMetricFilter(filterConfig.name.toString(), filterConfig)
    : null;

/**
 * Creates a CloudWatch metric alarm based on a log metric filter and alarm configuration.
 *
 * @param logAlarmConfig The configuration that contains filter configuration and alarm settings.
 * @returns The created metric alarm.
 */
export const createLogFilterAlarm = (logAlarmConfig: {
  alarmConfig: GenericMetricAlarmConfig;
  filterConfig: LogMetricFilterConfig;
}): aws.cloudwatch.MetricAlarm => {
  const { filterConfig, alarmConfig } = logAlarmConfig;

  // Create a metric filter to monitor for a specific pattern in the logs
  const metricFilter = createLogMetricFilter(filterConfig);

  return createGenericMetricAlarm({
    alarmActions: alarmConfig.alarmActions,
    ...alarmConfig,
    comparisonOperator: ALARM_COMPARISON_OPERATOR_GREATER_OR_EQUAL,
    metricName: metricFilter?.metricTransformation.name,
    namespace: metricFilter?.metricTransformation.namespace,
  });
};

/**
 * Retrieves an array of ARNs from an array of CloudWatch MetricAlarms.
 *
 * @param {aws.cloudwatch.MetricAlarm[]} alarms - An array of CloudWatch MetricAlarms.
 * @returns {pulumi.Output<string>[]} - An array of ARNs corresponding to the provided alarms.
 */
export const getAlarmARNs = (alarms: aws.cloudwatch.MetricAlarm[]): pulumi.Output<string>[] => {
  return alarms.map((alarm) => alarm.arn);
};

/**
 * Builds a generic alarm configuration object for a specified metric on an AWS Resource.
 *
 * @param {pulumi.Input<string>} resourceName - The name of the AWS Resource for which the alarm is being created.
 * @param {pulumi.Input<string>} metricName - The name of the metric to alarm on.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The alarm arguments including actions, threshold, description, evaluation periods, and datapoints to alarm.
 * @returns {GenericMetricAlarmConfig} The configuration object for creating the alarm with defaults filled in for unspecified properties.
 */
export const buildAlarmConfigFromExistingMetric = (
  resourceName: string,
  metricName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  const formattedMetricName = formatToPascalCase(metricName.toString());
  const threshold = typeof alarmArgs.threshold === "number" ? alarmArgs.threshold : undefined;

  return {
    ...alarmArgs,
    name: `${resourceName} ${formattedMetricName}`,
    alarmDescription:
      alarmArgs.alarmDescription ?? `Alarm for ${resourceName}: ${metricName} is >= ${threshold}`,
    evaluationPeriods:
      alarmArgs.evaluationPeriods ?? DEFAULT_ALARM_FROM_METRIC_PROPS.evaluationPeriods,
    datapointsToAlarm:
      alarmArgs.datapointsToAlarm ?? DEFAULT_ALARM_FROM_METRIC_PROPS.datapointsToAlarm,
    threshold: alarmArgs.threshold ?? DEFAULT_ALARM_FROM_METRIC_PROPS.threshold,
    comparisonOperator:
      alarmArgs.comparisonOperator ?? DEFAULT_ALARM_FROM_METRIC_PROPS.comparisonOperator ?? "",
    actionsEnabled: alarmArgs.actionsEnabled ?? DEFAULT_ALARM_FROM_METRIC_PROPS.actionsEnabled,
  };
};

/**
 * Merges additional actions into an existing alarm configuration if actions are enabled.
 * @param alarmConfig - The alarm configuration to which additional actions should be added.
 * @param addlActions - An array of additional actions to merge into the alarm configuration.
 */
export const mergeAlarmActions = (
  alarmConfig: MetricAlarmArgs,
  addlActions: pulumi.Input<string>[],
) => {
  if (alarmConfig?.actionsEnabled && addlActions.length > 0) {
    alarmConfig.alarmActions = pulumi
      .all([alarmConfig.alarmActions, addlActions])
      .apply(([metricActions, generalActions]) => [...(metricActions ?? []), ...generalActions]);
  }
};
