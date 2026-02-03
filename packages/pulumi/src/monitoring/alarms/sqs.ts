import type { MetricAlarmArgs } from "@pulumi/aws/cloudwatch";

import {
  SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE,
  SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE,
} from "../widgets";
import type { GenericMetricAlarmConfig } from "./types";
import { buildAlarmConfigFromExistingMetric } from "./utils";

export const DEFAULT_SQS_AGE_OF_OLDEST_MESSAGE_THRESHOLD_PROD = 259200; // 3 days, because retention period is 4 days
export const DEFAULT_SQS_AGE_OF_OLDEST_MESSAGE_NON_THRESHOLD_PROD = 259200;

export const DEFAULT_SQS_NUMBER_OF_MESSAGES_VISISBLE_THRESHOLD_PROD = 5;
export const DEFAULT_SQS_NUMBER_OF_MESSAGES_VISISBLE_THRESHOLD_NON_PROD = 1;

/**
 * Builds an alarm configuration object for the "AgeOfOldestMessage" metric for an SQS queue.
 * This alarm is triggered when the age of the oldest message in the queue reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} queueName - The name of the SQS queue for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildSqsAgeOfOldestMessageAlarmConfig = (
  env: string,
  queueName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_SQS_AGE_OF_OLDEST_MESSAGE_THRESHOLD_PROD
      : DEFAULT_SQS_AGE_OF_OLDEST_MESSAGE_NON_THRESHOLD_PROD;

  return buildAlarmConfigFromExistingMetric(
    queueName,
    SQS_METRIC_TYPE_APPROXIMATE_AGE_OF_OLDEST_MESSAGE,
    alarmArgs,
  );
};

/**
 * Builds an alarm configuration object for the "NumberOfMessagesVisible" metric for an SQS queue.
 * This alarm is triggered when the number of visible messages in the queue reaches a specified threshold.
 *
 * @property {string} env - The environment (ex. prod)
 * @param {string} queueName - The name of the SQS queue for which the alarm is being created.
 * @param {Partial<awsx.cloudwatch.AlarmArgs>} alarmArgs - The optional alarm args.
 * @returns {GenericMetricAlarmConfig} - The configuration object for the "UserErrors" alarm.
 */
export const buildSqsNumberOfMessagesVisibleAlarmConfig = (
  env: string,
  queueName: string,
  alarmArgs: Partial<MetricAlarmArgs>,
): GenericMetricAlarmConfig => {
  alarmArgs.threshold ||=
    env === "prod"
      ? DEFAULT_SQS_NUMBER_OF_MESSAGES_VISISBLE_THRESHOLD_PROD
      : DEFAULT_SQS_NUMBER_OF_MESSAGES_VISISBLE_THRESHOLD_NON_PROD;

  return buildAlarmConfigFromExistingMetric(
    queueName,
    SQS_METRIC_TYPE_APPROXIMATE_NUMBER_OF_MESSAGES_VISIBLE,
    alarmArgs,
  );
};
