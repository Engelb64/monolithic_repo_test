import type * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx/classic";
import type { AlarmArgs } from "@pulumi/awsx/classic/cloudwatch";
import * as pulumi from "@pulumi/pulumi";

import type { MetricConfig, MetricType, ResourceWidgets } from "../types";
import {
  ExtendedLogWidget,
  type ExtendedLogWidgetArgs,
  type GeneratCloudResourceWidgetsProps,
} from "./types";

/**
 * Default properties for a text widget. These properties will be used as the base for all text widgets.
 * - width: The width of the widget in grid units (in a 24-column grid). The default is 24.
 * - height: The height of the widget in grid units. The default is 3.
 */
const DEFAULT_TEXT_WIDGET_PROPS: awsx.cloudwatch.SimpleWidgetArgs = {
  width: 24,
  height: 1,
};

/**
 * Default properties for an alarm widget. These properties will be used as the base for all alarm widgets.
 * - width: The width of the widget in grid units (in a 24-column grid). The default is 24.
 */
const DEFAULT_ALARM_WIDGET_PROPS: awsx.cloudwatch.SimpleWidgetArgs = {
  width: 24,
  height: 2,
};

/**
 * Default properties for a log widget. These properties will be used as the base for all log widgets.
 * - width: The width of the widget in grid units (in a 24-column grid). The default is 24.
 */
const DEFAULT_LOG_WIDGET_PROPS: awsx.cloudwatch.SimpleWidgetArgs = {
  width: 24,
  height: 6,
};

/**
 * Default properties for a metric widget. These properties will be used as the base for all metric widgets.
 * - width: The width of the widget in grid units (in a 24-column grid). The default is 8.
 * - height: The height of the widget in grid units. The default is 6.
 */
const DEFAULT_METRIC_WIDGET_PROPS: awsx.cloudwatch.MetricWidgetArgs = {
  width: 8,
  height: 6,
};

/**
 * The name of the default error log widget.
 */
export const DEFAULT_ERROR_LOG_WIDGET_NAME = "Errors 5XX";

/**
 * Generates a text widget with the given properties.
 * @param props The properties for the text widget.
 * @returns A text widget.
 */
export const generateTextWidget = (
  props: awsx.cloudwatch.TextWidgetArgs,
): awsx.cloudwatch.TextWidget => {
  const mergedProps: awsx.cloudwatch.TextWidgetArgs = {
    ...DEFAULT_TEXT_WIDGET_PROPS,
    ...props,
  };

  return new awsx.cloudwatch.TextWidget(mergedProps);
};

/**
 * Generates an alarm widget with the given properties.
 * @param props The properties for the alarm widget.
 * @returns An alarm widget.
 */
export const generateAlarmWidget = (
  props: awsx.cloudwatch.AlarmWidgetArgs,
): awsx.cloudwatch.AlarmWidget =>
  new awsx.cloudwatch.AlarmWidget({
    ...DEFAULT_ALARM_WIDGET_PROPS,
    ...props,
  });

/**
 * Generates a log widget with the given properties.
 * @param props The properties for the log widget.
 * @returns A log widget.
 */
export const generateLogWidget = (props: ExtendedLogWidgetArgs): ExtendedLogWidget => {
  const mergedProps: ExtendedLogWidgetArgs = {
    ...DEFAULT_LOG_WIDGET_PROPS,
    ...props,
  };

  return new ExtendedLogWidget(mergedProps);
};

/**
 * Generates a CloudWatch Logs Insights query to filter error logs from specific log groups.
 *
 * The function constructs a query that fetches logs where the logLevel is "ERROR"
 * or any message contains the word "ERROR", from the provided list of log group names.
 *
 * @param {pulumi.Output<string>[]} logGroupNames - A list of log group names to filter logs from.
 * @returns {string} - The generated CloudWatch Logs Insights query.
 */
export const generateErrorLogsQueryForLogGroups = (
  ...logGroupNames: pulumi.Output<string>[]
): pulumi.Output<string> => {
  return pulumi.all(logGroupNames).apply((allNames) => {
    const sources = allNames.map((logGroupName) => `SOURCE '${logGroupName}'`).join(" | ");

    return `${sources}
| fields @timestamp, @message
# Filter logs with logLevel 'ERROR' or logs that contain the term 'error', disregarding case sensitivity
| filter (logLevel = 'ERROR' or @message like /ERROR/ or @message like /(?i)Error/)
| sort @timestamp desc
| limit 50
`;
  });
};

/**
 * Generates a line graph metric widget with the given properties.
 * @param props The properties for the line graph metric widget.
 * @returns A line graph metric widget.
 */
export const generateLineGraphMetricWidget = (
  props: awsx.cloudwatch.GraphMetricWidgetArgs,
): awsx.cloudwatch.LineGraphMetricWidget => {
  const mergedProps: awsx.cloudwatch.GraphMetricWidgetArgs = {
    ...DEFAULT_METRIC_WIDGET_PROPS,
    ...props,
  };

  return new awsx.cloudwatch.LineGraphMetricWidget(mergedProps);
};

/**
 * Generates a stacked area graph metric widget with the given properties.
 * @param props The properties for the stacked area graph metric widget.
 * @returns A stacked area graph metric widget.
 */
export const generateStakedAreaGraphMetricWidget = (
  props: awsx.cloudwatch.GraphMetricWidgetArgs,
): awsx.cloudwatch.StackedAreaGraphMetricWidget => {
  const mergedProps: awsx.cloudwatch.GraphMetricWidgetArgs = {
    ...DEFAULT_METRIC_WIDGET_PROPS,
    ...props,
  };

  return new awsx.cloudwatch.StackedAreaGraphMetricWidget(mergedProps);
};

/**
 * Generates a single number metric widget with the given properties.
 * @param props The properties for the single number metric widget.
 * @returns A single number metric widget.
 */
export const generateSingleNumberMetricWidget = (
  props: awsx.cloudwatch.MetricWidgetArgs,
): awsx.cloudwatch.SingleNumberMetricWidget =>
  new awsx.cloudwatch.SingleNumberMetricWidget({
    ...DEFAULT_METRIC_WIDGET_PROPS,
    ...props,
  });

/**
 * Formats the widget title based on the metric configuration.
 *
 * The function takes a metric configuration object containing a metric type
 * (expected in snake_case), a statistic, and an extended statistic.
 * It then returns a formatted title where the metric type is converted to Title Case
 * and the statistic or extended statistic is appended. If the statistic is a number,
 * it's prefixed with 'p'.
 *
 * @param config The metric configuration object.
 * @returns The formatted title (e.g., "Cpu Utilization: Average" or "Cpu Utilization: p95").
 */
export const formatWidgetTitle = (config: MetricConfig): string => {
  const titleWords = config.metricType
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());

  const title = titleWords.join(" ");
  let stat: string | number | undefined;

  if (config.extendedStatistic !== undefined) {
    stat =
      typeof config.extendedStatistic === "number" ? `p${config.extendedStatistic}` : undefined;
  } else if (config.statistic !== undefined) {
    stat = config.statistic as string;
  }

  return stat ? `${title}: ${stat}` : title;
};

/**
 * Transforms a given string into a PascalCase format without spaces or special characters.
 *
 * @param {string} input - The input string to be transformed.
 * @returns {string} The transformed string in PascalCase format.
 *
 * @example
 *
 * const result = formatToPascalCase("execution time"); // Expected output: "ExecutionTime"
 * console.log(result); // ExecutionTime
 */
export const formatToPascalCase = (input: string): string => {
  // Check if the input is already in PascalCase
  if (/^[A-Z][a-z]*([A-Z][a-z]*)*$/.test(input)) {
    return input;
  }

  return input
    .split(/[\W_]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");
};

/**
 * Merges default and custom metrics configurations.
 *
 * The function merges provided metrics with default metrics. If the metric type already exists in the map, merge properties.
 * If not, this will add the new metric type to the map. Finally, it converts the map back into an array.
 *
 * @param {MetricConfig[]} defaultMetrics - Default metrics that need to be used if custom metrics are not provided.
 * @param {MetricConfig[]} customMetrics - Custom metrics that will be merged with the default metrics.
 * @returns {MetricConfig[]} - Returns an array of merged metrics configurations.
 */
export const mergeMetrics = (
  defaultMetrics: MetricConfig[],
  customMetrics: MetricConfig[] = [],
): MetricConfig[] => {
  if (customMetrics.length === 0) return defaultMetrics;

  // Create a map to hold the merged metrics, using the type as the key
  const mergedMetricsMap = new Map<MetricType, MetricConfig>();

  // Add all default metrics to the map
  defaultMetrics.forEach((metric) => {
    mergedMetricsMap.set(metric.metricType, metric);
  });

  // Merge or overwrite with custom metrics
  customMetrics.forEach((metric) => {
    const { metricType } = metric;

    // If the metric type already exists in the map, merge properties.
    // If not, this will add the new metric type to the map.
    const existingMetric = mergedMetricsMap.get(metricType);
    if (existingMetric) {
      mergedMetricsMap.set(metricType, {
        ...existingMetric,
        ...metric,
      });
    } else {
      mergedMetricsMap.set(metricType, metric);
    }
  });

  // Convert the map back into an array
  return [...mergedMetricsMap.values()];
};

/**
 * Generates Cloud Resource Widgets for monitoring based on the specified resource configuration and metric methods.
 *
 * The function merges provided metrics with default metrics, creates corresponding CloudWatch metric alarms,
 * and if the resource type is a Lambda function, it will also create a log widget for error logs.
 *
 * The function begins by merging the default set of metrics with any additional metrics specified in the `CloudResourceConfig` object.
 * It then proceeds to create widgets for each metric.
 *
 * For each metric:
 * - The appropriate metric generator function is identified from the `metricMethodMap` based on the metric type.
 * - An AWS metric object is then generated using the identified function.
 * - If an alarm configuration is provided in the metric properties, an AWS CloudWatch Alarm is created for the metric.
 *
 * After processing all metrics, if the resource type is a Lambda function, a special CloudWatch Log Widget is also generated to display
 * error logs associated with the Lambda function. This widget uses a CloudWatch Logs Insights query to filter and display error logs.
 *
 * The final return value consists of an array of CloudWatch widgets along with the list of alarms that were created during the process.
 *
 * @param {GeneratCloudResourceWidgetsProps} props - Configuration for generating the widgets.
 * @param {CloudResourceConfig} props.resourceConfig - The configuration of the cloud resource for which to generate widgets.
 * @param {MetricConfig[]} props.defaultMetrics - Default metrics that need to be used if custom metrics are not provided.
 * @property {Record<string, CloudResource>} metricResource - The resource for the MetricChange, e.g., `{ function: AWSLambdaFunction }` or `{ queue: AWSSqsQueue }`. (Required)
 * @param {Map<string, (change?: any) => awsx.cloudwatch.Metric>} props.metricMethodMap - A map of metric methods. (Required)
 *
 * @returns {ResourceWidgets} - Returns an object containing an array of widgets and alarms created for the specified cloud resource.
 */
export const generatCloudResourceWidgets = ({
  resourceConfig,
  defaultMetrics,
  metricResource,
  metricMethodMap,
}: GeneratCloudResourceWidgetsProps): ResourceWidgets => {
  const { metrics, logGroupName } = resourceConfig;

  const mergedMetrics = metrics ? mergeMetrics(defaultMetrics, metrics) : defaultMetrics;
  const alarms: aws.cloudwatch.MetricAlarm[] = [];

  const widgets: awsx.cloudwatch.Widget[] = mergedMetrics.map((metricProps) => {
    const { metricType, alarmConfig } = metricProps;

    const metricGenerator = metricMethodMap.get(metricType);
    if (!metricGenerator) {
      throw new Error(`Unsupported metric type: ${metricType}`);
    }

    const metric = metricGenerator({ ...metricProps, ...metricResource } as any);

    let metricAlarm: aws.cloudwatch.MetricAlarm | undefined;
    if (alarmConfig) {
      metricAlarm = metric.createAlarm(alarmConfig.name, alarmConfig as AlarmArgs);
      alarms.push(metricAlarm);
    }

    return generateLineGraphMetricWidget({
      title: formatWidgetTitle(metricProps),
      metrics: metric,
      annotations:
        alarmConfig && metricAlarm && new awsx.cloudwatch.HorizontalAnnotation(metricAlarm),
    });
  });

  if (logGroupName) {
    const logWidget: ExtendedLogWidget = generateLogWidget({
      title: DEFAULT_ERROR_LOG_WIDGET_NAME,
      query: generateErrorLogsQueryForLogGroups(logGroupName),
    });

    widgets.push(logWidget);
  }

  return { widgets, alarms };
};
