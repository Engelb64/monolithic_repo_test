import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";

import {
  SFN_METRIC_TYPE_EXECUTIONS_FAILED,
  SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED,
} from "../widgets";
import type { GenericMetricAlarmConfig } from "./types";
import { buildAlarmConfigFromExistingMetric } from "./utils";

export const DEFAULT_SFN_EXECUTIONS_FAILED_TRESHOLD_PROD = 3;
export const DEFAULT_SFN_EXECUTIONS_FAILED_TRESHOLD_NON_PROD = 1;

export const DEFAULT_SFN_FUNCTIONS_FAILED_THRESHOLD_PROD = 3;
export const DEFAULT_SFN_FUNCTIONS_FAILED_THRESHOLD_NON_PROD = 1;

/**
 * Builds an alarm configuration object for the "ExecutionsFailed" metric for an AWS Step Functions state machine.
 * This alarm is triggered when the number of failed executions reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} stateMachineName - The name of the state machine for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildSfnExecutionsFailedAlarmConfig = (
  env: string,
  stateMachineName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_SFN_EXECUTIONS_FAILED_TRESHOLD_PROD
      : DEFAULT_SFN_EXECUTIONS_FAILED_TRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(
    stateMachineName,
    SFN_METRIC_TYPE_EXECUTIONS_FAILED,
    alarmArgs,
  );
};

/**
 * Constructs an alarm configuration for tracking the number of Lambda function failures within a Step Functions state machine.
 * This alarm triggers when the count of Lambda function execution failures meets or exceeds a defined threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} stateMachineName - The name of the state machine for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildSfnLambdaFunctionsFailedAlarmConfig = (
  env: string,
  stateMachineName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_SFN_FUNCTIONS_FAILED_THRESHOLD_PROD
      : DEFAULT_SFN_FUNCTIONS_FAILED_THRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(
    stateMachineName,
    SFN_METRIC_TYPE_LAMBDA_FUNCTIONS_FAILED,
    alarmArgs,
  );
};
