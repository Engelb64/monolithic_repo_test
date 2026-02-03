import type aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx/classic";
import type pulumi from "@pulumi/pulumi";

import {
  METRIC_UNIT_COUNT,
  METRIC_UNIT_MILLISECONDS,
  type CloudResourceConfig,
  type MetricConfig,
  type ResourceWidgets,
} from "../types";
import { ALARM_METRIC_COLOR, METRIC_STATISTIC_SUM } from "./types";
import { formatToPascalCase, generatCloudResourceWidgets } from "./utils";

/**
 * The `StepFunctionsMetricType` type is used to define the type of metric for monitoring various metrics
 * associated with an AWS Step Functions.
 * - 'EXECUTION_TIME': The interval, in milliseconds, between the time the execution starts and the time it closes.
 * - 'EXECUTION_THROTTLED': The number of StateEntered events and retries that have been throttled.
 * - 'EXECUTIONS_ABORTED': The number of aborted or terminated executions.
 * - 'EXECUTIONS_FAILED': The number of failed executions.
 * - 'EXECUTIONS_STARTED': The number of started executions.
 * - 'EXECUTIONS_SUCCEEDED': The number of successfully completed executions.
 * - 'EXECUTIONS_TIMED_OUT': The number of executions that time out for any reason.
 * - 'LAMBDA_FUNCTION_RUN_TIME': The interval, in milliseconds, between the time the Lambda function starts and the time it closes.
 * - 'LAMBDA_FUNCTION_SCHEDULE_TIME': The interval, in milliseconds, for which the Lambda function stays in the schedule state.
 * - 'LAMBDA_FUNCTION_TIME': The interval, in milliseconds, between the time the Lambda function is scheduled and the time it closes.
 * - 'LAMBDA_FUNCTIONS_FAILED': The number of failed Lambda functions.
 * - 'LAMBDA_FUNCTIONS_SCHEDULED': The number of scheduled Lambda functions.
 * - 'LAMBDA_FUNCTIONS_STARTED': The number of started Lambda functions.
 * - 'LAMBDA_FUNCTIONS_SUCCEEDED': The number of successfully completed Lambda functions.
 * - 'LAMBDA_FUNCTIONS_TIMED_OUT': The number of Lambda functions that time out on close.
 * - 'SERVICE_INTEGRATION_RUN_TIME': The interval, in milliseconds, between the time the Service Task starts and the time it closes.
 * - 'SERVICE_INTEGRATION_SCHEDULE_TIME': The interval, in milliseconds, for which the Service Task stays in the schedule state.
 * - 'SERVICE_INTEGRATION_TIME': The interval, in milliseconds, between the time the Service Task is scheduled and the time it closes.
 * - 'SERVICE_INTEGRATIONS_FAILED': The number of failed Service Tasks.
 * - 'SERVICE_INTEGRATIONS_SCHEDULED': The number of scheduled Service Tasks.
 * - 'SERVICE_INTEGRATIONS_STARTED': The number of started Service Tasks.
 * - 'SERVICE_INTEGRATIONS_SUCCEEDED': The number of successfully completed Service Tasks.
 * - 'SERVICE_INTEGRATIONS_TIMED_OUT': The number of Service Tasks that time out on close.
 */
export type StepFunctionsMetricType =
  | typeof SFN_METRIC_TYPE_EXECUTION_TIME
  | typeof SFN_METRIC_TYPE_EXECUTION_THROTTLED
  | typeof SFN_METRIC_TYPE_EXECUTIONS_ABORTED
  | typeof SFN_METRIC_TYPE_EXECUTIONS_FAILED
  | typeof SFN_METRIC_TYPE_EXECUTIONS_STARTED
  | typeof SFN_METRIC_TYPE_EXECUTIONS_SUCCEEDED
  | typeof SFN_METRIC_TYPE_EXECUTIONS_TIMED_OUT
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTION_RUN_TIME
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTION_SCHEDULE_TIME
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTION_TIME
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SCHEDULED
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_STARTED
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SUCCEEDED
  | typeof SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_TIMED_OUT
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATION_RUN_TIME
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATION_SCHEDULE_TIME
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATION_TIME
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_FAILED
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SCHEDULED
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_STARTED
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SUCCEEDED
  | typeof SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_TIMED_OUT;

export const SFN_METRIC_TYPE_EXECUTION_TIME = "EXECUTION_TIME";
export const SFN_METRIC_TYPE_EXECUTION_THROTTLED = "EXECUTION_THROTTLED";
export const SFN_METRIC_TYPE_EXECUTIONS_ABORTED = "EXECUTIONS_ABORTED";
export const SFN_METRIC_TYPE_EXECUTIONS_FAILED = "EXECUTIONS_FAILED";
export const SFN_METRIC_TYPE_EXECUTIONS_STARTED = "EXECUTIONS_STARTED";
export const SFN_METRIC_TYPE_EXECUTIONS_SUCCEEDED = "EXECUTIONS_SUCCEEDED";
export const SFN_METRIC_TYPE_EXECUTIONS_TIMED_OUT = "EXECUTIONS_TIMED_OUT";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTION_RUN_TIME = "LAMBDA_FUNCTION_RUN_TIME";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTION_SCHEDULE_TIME = "LAMBDA_FUNCTION_SCHEDULE_TIME";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTION_TIME = "LAMBDA_FUNCTION_TIME";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED = "LAMBDA_FUNCTIONS_FAILED";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SCHEDULED = "LAMBDA_FUNCTIONS_SCHEDULED";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_STARTED = "LAMBDA_FUNCTIONS_STARTED";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SUCCEEDED = "LAMBDA_FUNCTIONS_SUCCEEDED";
export const SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_TIMED_OUT = "LAMBDA_FUNCTIONS_TIMED_OUT";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATION_RUN_TIME = "SERVICE_INTEGRATION_RUN_TIME";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATION_SCHEDULE_TIME =
  "SERVICE_INTEGRATION_SCHEDULE_TIME";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATION_TIME = "SERVICE_INTEGRATION_TIME";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_FAILED = "SERVICE_INTEGRATIONS_FAILED";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SCHEDULED = "SERVICE_INTEGRATIONS_SCHEDULED";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_STARTED = "SERVICE_INTEGRATIONS_STARTED";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SUCCEEDED = "SERVICE_INTEGRATIONS_SUCCEEDED";
export const SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_TIMED_OUT = "SERVICE_INTEGRATIONS_TIMED_OUT";

/**
 * `DEFAULT_SFN_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS Step Functions.
 * Each `MetricConfig` object includes the metric type, period, and statistic.
 * - 'metricType': The type of metric (e.g., 'EXECUTIONS_STARTED', 'EXECUTIONS_TIMED_OUT', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', etc.)
 */
const DEFAULT_SFN_METRICS: MetricConfig[] = [
  {
    metricType: SFN_METRIC_TYPE_EXECUTIONS_STARTED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SFN_METRIC_TYPE_EXECUTIONS_TIMED_OUT,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: SFN_METRIC_TYPE_EXECUTIONS_ABORTED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SFN_METRIC_TYPE_EXECUTIONS_FAILED,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_STARTED,
    period: 300,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
];

const DEFAULT_SFN_METRIC_NAMESPACE = "AWS/States";

/**
 * `SfnMetricChange` is an interface that represents the changes in the metrics of AWS Step Functions.
 * It extends the `awsx.cloudwatch.MetricChange` interface and includes additional properties specific to AWS Step Functions.
 *
 * @property {aws.sfn.StateMachine} stateMachine - The specific State Machine that this metric should be filtered down to. (Optional)
 * @property {string} version - The specific version of the State Machine used to start the execution. (Optional)
 * @property {string} alias - The specific alias of the State Machine used to start the execution. (Optional)
 * @property {string} resourceArn - Filters the metric data by State Machine ARN with specific version or alias. (Optional)
 * @property {string} lambdaFunctionArn - Filters the metric data by Lambda Function ARN with specific version or alias. (Optional)
 * @property {string} serviceIntegrationResourceArn - Filters the metric data by the resource ARN of the integrated service. (Optional)
 */
export type SfnMetricChange = {
  alias?: string;
  lambdaFunctionArn?: string;
  resourceArn?: string;
  serviceIntegrationResourceArn?: string;
  stateMachine?: aws.sfn.StateMachine;
  version?: string;
} & awsx.cloudwatch.MetricChange;

/**
 * `SfnMetricGenerator` is a type that represents a function which generates a CloudWatch Step Functions metric.
 * The function takes an optional parameter of type `SfnMetricChange`.
 * It returns a `awsx.cloudwatch.Metric` object.
 */
export type SfnMetricGenerator = (change?: SfnMetricChange) => awsx.cloudwatch.Metric;

/**
 * Generates a Step Functions metric using provided parameters and default metric properties.
 *
 * @param {StepFunctionsMetricType} name - The type of Step Functions metric to generate.
 * @param {SfnMetricChange} [change] - Optional changes to customize metric properties and dimensions.
 * @returns {awsx.cloudwatch.Metric} The created Step Functions metric.
 */
const generateSfnMetric = (
  name: StepFunctionsMetricType,
  change?: SfnMetricChange,
): awsx.cloudwatch.Metric => {
  const formattedName = formatToPascalCase(name);

  const dimensions: Record<string, pulumi.Input<string>> = {
    ...(change?.stateMachine && { StateMachineArn: change.stateMachine.arn }),
    ...(change?.version && { Version: change.version }),
    ...(change?.alias && { Alias: change.alias }),
    ...(change?.resourceArn && { ResourceArn: change.resourceArn }),
    ...(change?.lambdaFunctionArn && { LambdaFunctionArn: change.lambdaFunctionArn }),
    ...(change?.serviceIntegrationResourceArn && {
      ServiceIntegrationResourceArn: change.serviceIntegrationResourceArn,
    }),
  };

  const mergedProps: awsx.cloudwatch.MetricArgs = {
    namespace: DEFAULT_SFN_METRIC_NAMESPACE,
    name: formattedName,
    ...change,
  };

  return new awsx.cloudwatch.Metric(mergedProps).withDimensions(dimensions);
};

/**
 * Generates an execution time metric for Step Functions.
 * @param change optional changes
 */
export const executionTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTION_TIME, { ...change, unit: METRIC_UNIT_MILLISECONDS });

/**
 * Generates an execution throttled metric for Step Functions.
 * @param change optional changes
 */
export const executionThrottled = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTION_THROTTLED, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates an executions aborted metric for Step Functions.
 * @param change optional changes
 */
export const executionsAborted = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTIONS_ABORTED, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates an executions failed metric for Step Functions.
 * @param change optional changes
 */
export const executionsFailed = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTIONS_FAILED, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates an executions started metric for Step Functions.
 * @param change optional changes
 */
export const executionsStarted = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTIONS_STARTED, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates an executions succeeded metric for Step Functions.
 * @param change optional changes
 */
export const executionsSucceeded = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTIONS_SUCCEEDED, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates an executions timed out metric for Step Functions.
 * @param change optional changes
 */
export const executionsTimedOut = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_EXECUTIONS_TIMED_OUT, { ...change, unit: METRIC_UNIT_COUNT });

/**
 * Generates a lambda function run time metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionRunTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTION_RUN_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a lambda function schedule time metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionScheduleTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTION_SCHEDULE_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a lambda function time metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTION_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a lambda functions failed metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionsFailed = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a lambda functions scheduled metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionsScheduled = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SCHEDULED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a lambda functions started metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionsStarted = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_STARTED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a lambda functions succeeded metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionsSucceeded = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SUCCEEDED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a lambda functions timed out metric for Step Functions.
 * @param change optional changes
 */
export const lambdaFunctionsTimedOut = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_TIMED_OUT, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a service integration run time metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationRunTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATION_RUN_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a service integration schedule time metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationScheduleTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATION_SCHEDULE_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a service integration time metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationTime = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATION_TIME, {
    ...change,
    unit: METRIC_UNIT_MILLISECONDS,
  });

/**
 * Generates a service integrations failed metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationsFailed = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_FAILED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a service integrations scheduled metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationsScheduled = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SCHEDULED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a service integrations started metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationsStarted = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_STARTED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a service integrations succeeded metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationsSucceeded = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SUCCEEDED, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * Generates a service integrations timed out metric for Step Functions.
 * @param change optional changes
 */
export const serviceIntegrationsTimedOut = (change?: SfnMetricChange): awsx.cloudwatch.Metric =>
  generateSfnMetric(SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_TIMED_OUT, {
    ...change,
    unit: METRIC_UNIT_COUNT,
  });

/**
 * `metricMethodMap` is a Map object that maps `SfnMetricType` to `SfnMetricGenerator`.
 * It provides a way to generate specific CloudWatch Step Functions metrics based on the metric type.
 */
const metricMethodMap = new Map<string, SfnMetricGenerator>([
  [SFN_METRIC_TYPE_SERVICE_INTEGRATION_SCHEDULE_TIME, serviceIntegrationScheduleTime],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATION_TIME, serviceIntegrationTime],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_FAILED, serviceIntegrationsFailed],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SCHEDULED, serviceIntegrationsScheduled],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_STARTED, serviceIntegrationsStarted],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_SUCCEEDED, serviceIntegrationsSucceeded],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATIONS_TIMED_OUT, serviceIntegrationsTimedOut],
  [SFN_METRIC_TYPE_EXECUTION_TIME, executionTime],
  [SFN_METRIC_TYPE_EXECUTION_THROTTLED, executionThrottled],
  [SFN_METRIC_TYPE_EXECUTIONS_ABORTED, executionsAborted],
  [SFN_METRIC_TYPE_EXECUTIONS_FAILED, executionsFailed],
  [SFN_METRIC_TYPE_EXECUTIONS_STARTED, executionsStarted],
  [SFN_METRIC_TYPE_EXECUTIONS_SUCCEEDED, executionsSucceeded],
  [SFN_METRIC_TYPE_EXECUTIONS_TIMED_OUT, executionsTimedOut],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTION_RUN_TIME, lambdaFunctionRunTime],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTION_SCHEDULE_TIME, lambdaFunctionScheduleTime],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTION_TIME, lambdaFunctionTime],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED, lambdaFunctionsFailed],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SCHEDULED, lambdaFunctionsScheduled],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_STARTED, lambdaFunctionsStarted],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_SUCCEEDED, lambdaFunctionsSucceeded],
  [SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_TIMED_OUT, lambdaFunctionsTimedOut],
  [SFN_METRIC_TYPE_SERVICE_INTEGRATION_RUN_TIME, serviceIntegrationRunTime],
]);

/**
 * Generates an array of CloudWatch widgets for a given AWS Step Functions resource.
 *
 * @param {CloudResourceConfig} props - The configuration for the AWS Step Functions resource,
 *   including its name, resource object, and metrics (if any).
 * @returns {ResourceWidgets} An object containing two arrays:
 *   - `widgets`: The CloudWatch widgets generated for AWS Step Functions.
 *   - `alarms`: The CloudWatch Alarms generated based on the metric alarm configurations.
 */
export const generateSfnWidgets = (props: CloudResourceConfig): ResourceWidgets => {
  const metricResource: SfnMetricChange = {
    stateMachine: props.resource as aws.sfn.StateMachine,
  };

  return generatCloudResourceWidgets({
    resourceConfig: props,
    defaultMetrics: DEFAULT_SFN_METRICS,
    metricResource,
    metricMethodMap,
  });
};
