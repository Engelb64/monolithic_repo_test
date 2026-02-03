import type aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx/classic";
import type pulumi from "@pulumi/pulumi";

import type { CloudResourceConfig, MetricConfig } from "../types";
import type { DynamodbMetricGenerator } from "./dynamodb";
import type { LambdaMetricGenerator } from "./lambda";
import type { SqsMetricChange, SqsMetricGenerator } from "./sqs";

/**
 * The `WidgetType` type is used to define the type of widget which can be used
 * within AWS CloudWatch dashboard.
 * - 'metric': A widget that displays the metrics associated with the function.
 * - 'text': A widget that displays a specified text.
 * - 'log': A widget that displays the logs associated with the function.
 * - 'alarm': A widget that displays the alarms associated with the function.
 * - 'space': A widget that provides a space between other widgets.
 */
export type WidgetType =
  | typeof WIDGET_TYPE_METRIC
  | typeof WIDGET_TYPE_TEXT
  | typeof WIDGET_TYPE_LOG
  | typeof WIDGET_TYPE_ALARM
  | typeof WIDGET_TYPE_SPACE;

export const WIDGET_TYPE_METRIC = "metric";
export const WIDGET_TYPE_TEXT = "text";
export const WIDGET_TYPE_LOG = "log";
export const WIDGET_TYPE_ALARM = "alarm";
export const WIDGET_TYPE_SPACE = "space";

/**
 * The `MetricStatistic` type is used to define the statistic of a metric.
 * - 'SampleCount': The count of samples used for the metric.
 * - 'Average': The average of the metric.
 * - 'Sum': The sum of the metric.
 * - 'Minimum': The minimum value of the metric.
 * - 'Maximum': The maximum value of the metric.
 */
export type MetricStatistic =
  | typeof METRIC_STATISTIC_SAMPLE_COUNT
  | typeof METRIC_STATISTIC_AVERAGE
  | typeof METRIC_STATISTIC_SUM
  | typeof METRIC_STATISTIC_MINIMUM
  | typeof METRIC_STATISTIC_MAXIMUM;

export const METRIC_STATISTIC_SAMPLE_COUNT = "SampleCount";
export const METRIC_STATISTIC_AVERAGE = "Average";
export const METRIC_STATISTIC_SUM = "Sum";
export const METRIC_STATISTIC_MINIMUM = "Minimum";
export const METRIC_STATISTIC_MAXIMUM = "Maximum";

/**
 * The `ExtendedStatistic` type is used to define the extended statistic of a metric.
 * - 'P90': The 90th percentile of the metric.
 * - 'P95': The 95th percentile of the metric.
 * - 'P98': The 98th percentile of the metric.
 * - 'P99': The 98th percentile of the metric.
 */
export type ExtendedStatistic =
  | typeof EXTENDED_STATISTIC_PERCENTILE_P90
  | typeof EXTENDED_STATISTIC_PERCENTILE_P95
  | typeof EXTENDED_STATISTIC_PERCENTILE_P98
  | typeof EXTENDED_STATISTIC_PERCENTILE_P99;

export const EXTENDED_STATISTIC_PERCENTILE_P90 = 90;
export const EXTENDED_STATISTIC_PERCENTILE_P95 = 95;
export const EXTENDED_STATISTIC_PERCENTILE_P98 = 98;
export const EXTENDED_STATISTIC_PERCENTILE_P99 = 99;

/**
 * The `WidgetView` type is used to specify how the query results are displayed.
 * - 'table': View the results as a table.
 * - 'timeSeries': Display this metric as a line graph.
 * - 'bar': Display it as a bar graph.
 * - 'pie': Display it as a pie graph.
 */
export type WidgetView =
  | typeof WIDGET_VIEW_TABLE
  | typeof WIDGET_VIEW_TIMESERIES
  | typeof WIDGET_VIEW_BAR
  | typeof WIDGET_VIEW_PIE;

export const WIDGET_VIEW_TABLE = "table";
export const WIDGET_VIEW_TIMESERIES = "timeSeries";
export const WIDGET_VIEW_BAR = "bar";
export const WIDGET_VIEW_PIE = "pie";

/**
 * The `ALARM_METRIC_COLOR` constant is used to define the color of the alarm metric.
 * - '#d13212': The red color code for the alarm metric.
 */
export const ALARM_METRIC_COLOR = "#d13212";

/**
 * The `MetricChange` type is a union type for all the metric changes of specific AWS resources.
 */
type MetricChange =
  | SqsMetricChange
  | awsx.lambda.metrics.LambdaMetricChange
  | awsx.dynamodb.metrics.DynamodbMetricChange;

/**
 * The `MetricGenerator` type is a union type for all the metric generators of specific AWS resources.
 */
type MetricGenerator = SqsMetricGenerator | LambdaMetricGenerator | DynamodbMetricGenerator;

/**
 * The `GeneratCloudResourceWidgetsProps` type is used to define the properties for generating cloud resource widgets.
 * @property {CloudResourceConfig} resourceConfig - The configuration for the cloud resource.
 * @property {MetricConfig[]} defaultMetrics - The default metrics for the cloud resource.
 * @property {MetricChange} metricResource - The metric resource for the cloud resource.
 * @property {Map<string, MetricGenerator>} metricMethodMap - The map of metric methods for the cloud resource.
 */
export type GeneratCloudResourceWidgetsProps = {
  defaultMetrics: MetricConfig[];
  metricMethodMap: Map<string, MetricGenerator>;
  metricResource: MetricChange;
  resourceConfig: CloudResourceConfig;
  alarmActions?: pulumi.Input<string>[];
};

/**
 * ExtendedLogWidgetArgs extends the base LogWidgetArgs to add additional properties.
 *
 * @param view - The view mode for the log widget. Optional.
 * @param stacked - A boolean indicating whether the data series should be stacked. Optional.
 */
export type ExtendedLogWidgetArgs = {
  stacked?: boolean;
  view?: WidgetView;
} & awsx.cloudwatch.LogWidgetArgs;

/**
 * ExtendedLogWidget is an extension of SimpleWidget that allows for the creation of log widgets with additional configurations.
 */
export class ExtendedLogWidget extends awsx.cloudwatch.SimpleWidget {
  private readonly logArgs: ExtendedLogWidgetArgs;

  /**
   * Creates an instance of ExtendedLogWidget.
   *
   * @param args - The configuration options for the widget.
   */
  constructor(args: ExtendedLogWidgetArgs) {
    super(args);
    this.logArgs = args;
  }

  /**
   * Gets the height of the widget.
   *
   * @returns The height of the widget, defaults to 6 if not specified.
   */
  height(): number {
    return this.logArgs.height === undefined ? 6 : this.logArgs.height;
  }

  /**
   * Determines if the widget's data should be displayed as a stacked graph.
   *
   * @returns True if the data should be displayed as a stacked graph, false otherwise.
   */
  protected computedStacked(): boolean {
    return this.logArgs.stacked === undefined ? false : this.logArgs.stacked;
  }

  /**
   * Computes the view type of the widget.
   *
   * @returns The view type of the widget, defaults to 'table' if not specified.
   */
  protected computeView(): WidgetView {
    return this.logArgs.view === undefined ? WIDGET_VIEW_TABLE : this.logArgs.view;
  }

  /**
   * Computes the type of the widget.
   *
   * @returns The type of the widget, which is 'log'.
   */
  protected computeType(): string {
    return WIDGET_TYPE_LOG;
  }

  /**
   * Computes the properties of the widget.
   *
   * @param region - The AWS region.
   * @returns The computed properties of the widget.
   */
  protected computeProperties(region: aws.Region): ExtendedLogWidgetArgs {
    return {
      query: this.logArgs.query,
      title: this.logArgs.title,
      region: this.logArgs.region === undefined ? region : this.logArgs.region,
      view: this.computeView(),
      stacked: this.computedStacked(),
    };
  }
}
