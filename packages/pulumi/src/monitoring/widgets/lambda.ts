import * as awsx from "@pulumi/awsx/classic";

import type { CloudResourceConfig, MetricConfig, ResourceWidgets } from "../types";
import {
  ALARM_METRIC_COLOR,
  EXTENDED_STATISTIC_PERCENTILE_P98,
  METRIC_STATISTIC_MAXIMUM,
  METRIC_STATISTIC_SUM,
} from "./types";
import { generatCloudResourceWidgets } from "./utils";

/**
 * The `LambdaMetricType` type is used to define the type of metric for monitoring various metrics
 * associated with an AWS Lambda function.
 * - 'INVOCATIONS': A metric that displays the number of times the function has been invoked.
 * - 'ERRORS': A metric that displays the number of invocations that resulted in an error.
 * - 'DEAD_LETTER_ERRORS': A metric that displays the number of failed event payloads that Lambda was unable to write to configured Dead Letter Queues.
 * - 'DURATION': A metric that displays the elapsed wall clock time from when the function code starts executing as a result of an invocation to when it stops.
 * - 'THROTTLES': A metric that displays the number of Lambda function invocation attempts that were throttled.
 * - 'CONCURRENT_EXECUTIONS': A metric that displays the sum of concurrent executions for a given function at a given point in time.
 * - 'ITERATOR_AGE': A metric showing the age of the last event record, indicating the time between its receipt by the stream and its processing by the function.
 */
export type LambdaMetricType =
  | typeof LAMBDA_METRIC_TYPE_INVOCATIONS
  | typeof LAMBDA_METRIC_TYPE_ERRORS
  | typeof LAMBDA_METRIC_TYPE_DEAD_LETTER_ERRORS
  | typeof LAMBDA_METRIC_TYPE_DURATION
  | typeof LAMBDA_METRIC_TYPE_THROTTLES
  | typeof LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS
  | typeof LAMBDA_METRIC_TYPE_ITERATOR_AGE;

export const LAMBDA_METRIC_TYPE_INVOCATIONS = "INVOCATIONS";
export const LAMBDA_METRIC_TYPE_ERRORS = "ERRORS";
export const LAMBDA_METRIC_TYPE_DEAD_LETTER_ERRORS = "DEAD_LETTER_ERRORS";
export const LAMBDA_METRIC_TYPE_DURATION = "DURATION";
export const LAMBDA_METRIC_TYPE_THROTTLES = "THROTTLES";
export const LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS = "CONCURRENT_EXECUTIONS";
export const LAMBDA_METRIC_TYPE_ITERATOR_AGE = "ITERATOR_AGE";

/**
 * `DEFAULT_LAMBDA_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS Lambda functions.
 * Each `MetricConfig` object includes the metric type, period, and statistic.
 * - 'metricType': The type of metric (e.g., 'INVOCATIONS', 'ERRORS', 'DURATION', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', 'AVERAGE', etc.)
 */
const DEFAULT_LAMBDA_METRICS: MetricConfig[] = [
  {
    metricType: LAMBDA_METRIC_TYPE_INVOCATIONS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: LAMBDA_METRIC_TYPE_DURATION,
    period: 60,
    extendedStatistic: EXTENDED_STATISTIC_PERCENTILE_P98,
  },
  {
    metricType: LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS,
    period: 60,
    statistic: METRIC_STATISTIC_MAXIMUM,
  },
  {
    metricType: LAMBDA_METRIC_TYPE_THROTTLES,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: LAMBDA_METRIC_TYPE_ERRORS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: LAMBDA_METRIC_TYPE_DEAD_LETTER_ERRORS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
];

/**
 * `LambdaMetricGenerator` is a type that represents a function which generates a CloudWatch lambda metric.
 * The function takes an optional parameter of type `awsx.lambda.metrics.LambdaMetricChange`.
 * It returns a `awsx.cloudwatch.Metric` object.
 */
export type LambdaMetricGenerator = (
  change?: awsx.lambda.metrics.LambdaMetricChange,
) => awsx.cloudwatch.Metric;

/**
 * `metricMethodMap` is a Map object that maps `LambdaMetricType` to `LambdaMetricGenerator`.
 * It provides a way to generate specific CloudWatch lambda metrics based on the metric type.
 */
const metricMethodMap = new Map<string, LambdaMetricGenerator>([
  [LAMBDA_METRIC_TYPE_INVOCATIONS, awsx.lambda.metrics.invocations],
  [LAMBDA_METRIC_TYPE_ERRORS, awsx.lambda.metrics.errors],
  [LAMBDA_METRIC_TYPE_DEAD_LETTER_ERRORS, awsx.lambda.metrics.deadLetterErrors],
  [LAMBDA_METRIC_TYPE_DURATION, awsx.lambda.metrics.duration],
  [LAMBDA_METRIC_TYPE_THROTTLES, awsx.lambda.metrics.throttles],
  [LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS, awsx.lambda.metrics.concurrentExecutions],
  [LAMBDA_METRIC_TYPE_ITERATOR_AGE, awsx.lambda.metrics.iteratorAge],
]);

/**
 * Generates an array of CloudWatch widgets for a given AWS Lambda resource.
 *
 * @param {CloudResourceConfig} props - The configuration for the AWS Lambda resource,
 *   including its name, resource object, and metrics (if any).
 * @returns {ResourceWidgets} An object containing two arrays:
 *   - `widgets`: The CloudWatch widgets generated for the Lambda function.
 *   - `alarms`: The CloudWatch Alarms generated based on the metric alarm configurations.
 */
export const generateLambdaWidgets = (props: CloudResourceConfig): ResourceWidgets =>
  generatCloudResourceWidgets({
    resourceConfig: props,
    defaultMetrics: DEFAULT_LAMBDA_METRICS,
    metricResource: {
      function: props.resource as awsx.lambda.metrics.LambdaMetricChange["function"],
    },
    metricMethodMap,
  });
