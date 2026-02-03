import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";

import { DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS, DYNAMODB_METRIC_TYPE_USER_ERRORS } from "../widgets";
import type { GenericMetricAlarmConfig } from "./types";
import { buildAlarmConfigFromExistingMetric } from "./utils";

export const DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_PROD = 5;
export const DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_NON_PROD = 1;

export const DEFAULT_DYNAMODB_SYSTEM_ERRORS_THRESHOLD_PROD = 5;
export const DEFAULT_DYNAMODB_SYSTEM_ERRORS_THRESHOLD_NON_PROD = 1;

/**
 * Builds an alarm configuration object for the "UserErrors" metric for a DynamoDB table.
 * This alarm is triggered when the number of user errors for the table reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} tableName - The name of the DynamoDB table for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildDynamoDbUserErrorsAlarmConfig = (
  env: string,
  tableName: string,
  alarmArgs: Partial<MetricAlarmArgs> = {},
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_PROD
      : DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(tableName, DYNAMODB_METRIC_TYPE_USER_ERRORS, alarmArgs);
};

/**
 * Builds an alarm configuration object for the "SystemErrors" metric for a DynamoDB table.
 * This alarm is triggered when the number of system errors for the table reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} tableName - The name of the DynamoDB table for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildDynamoDbSystemErrorsAlarmConfig = (
  env: string,
  tableName: string,
  alarmArgs: Partial<MetricAlarmArgs> = {},
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_PROD
      : DEFAULT_DYNAMODB_USER_ERRORS_THRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(
    tableName,
    DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS,
    alarmArgs,
  );
};
