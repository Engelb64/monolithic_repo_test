import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";

import { LAMBDA_METRIC_TYPE_ERRORS } from "../widgets";
import type { GenericMetricAlarmConfig } from "./types";
import { buildAlarmConfigFromExistingMetric } from "./utils";

export const DEFAULT_LAMBDA_ERRORS_THRESHOLD_PROD = 3;
export const DEFAULT_LAMBDA_ERRORS_THRESHOLD_NON_PROD = 1;

/**
 * Builds an alarm configuration object for monitoring the number of errors in a Lambda function.
 * This alarm is triggered when the error count reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} lambdaName - The name of the Lambda function for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildLambdaErrorsAlarmConfig = (
  env: string,
  lambdaName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_LAMBDA_ERRORS_THRESHOLD_PROD
      : DEFAULT_LAMBDA_ERRORS_THRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(lambdaName, LAMBDA_METRIC_TYPE_ERRORS, alarmArgs);
};
