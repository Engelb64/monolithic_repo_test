import type aws from "@pulumi/aws";
import type awsx from "@pulumi/awsx/classic";
import type pulumi from "@pulumi/pulumi";

import type { GenericMetricAlarmConfig } from "./alarms";
import type { LambdaMetricType, SqsMetricType, StepFunctionsMetricType } from "./widgets";
import type { DynamodbMetricType } from "./widgets/dynamodb";
import type { SnsMetricType } from "./widgets/sns";

/**
 * The `MetricUnit` type is used to define the unit of a metric.
 * - 'Seconds': The duration of time in seconds.
 * - 'Microseconds': The duration of time in microseconds.
 * - 'Milliseconds': The duration of time in milliseconds.
 * - 'Bytes': The amount of data in bytes.
 * - 'Kilobytes': The amount of data in kilobytes.
 * - 'Megabytes': The amount of data in megabytes.
 * - 'Gigabytes': The amount of data in gigabytes.
 * - 'Terabytes': The amount of data in terabytes.
 * - 'Bits': The amount of data in bits.
 * - 'Kilobits': The amount of data in kilobits.
 * - 'Megabits': The amount of data in megabits.
 * - 'Gigabits': The amount of data in gigabits.
 * - 'Terabits': The amount of data in terabits.
 * - 'Percent': The proportion of a total, in percentage.
 * - 'Count': The numeric count.
 * - 'Bytes/Second': The data rate in bytes per second.
 * - 'Kilobytes/Second': The data rate in kilobytes per second.
 * - 'Megabytes/Second': The data rate in megabytes per second.
 * - 'Gigabytes/Second': The data rate in gigabytes per second.
 * - 'Terabytes/Second': The data rate in terabytes per second.
 * - 'Bits/Second': The data rate in bits per second.
 * - 'Kilobits/Second': The data rate in kilobits per second.
 * - 'Megabits/Second': The data rate in megabits per second.
 * - 'Gigabits/Second': The data rate in gigabits per second.
 * - 'Terabits/Second': The data rate in terabits per second.
 * - 'Count/Second': The rate of occurrence per second.
 * - 'None': No unit.
 */
export type MetricUnit =
  | typeof METRIC_UNIT_SECONDS
  | typeof METRIC_UNIT_MICROSECONDS
  | typeof METRIC_UNIT_MILLISECONDS
  | typeof METRIC_UNIT_BYTES
  | typeof METRIC_UNIT_KILOBYTES
  | typeof METRIC_UNIT_MEGABYTES
  | typeof METRIC_UNIT_GIGABYTES
  | typeof METRIC_UNIT_TERABYTES
  | typeof METRIC_UNIT_BITS
  | typeof METRIC_UNIT_KILOBITS
  | typeof METRIC_UNIT_MEGABITS
  | typeof METRIC_UNIT_GIGABITS
  | typeof METRIC_UNIT_TERABITS
  | typeof METRIC_UNIT_PERCENT
  | typeof METRIC_UNIT_COUNT
  | typeof METRIC_UNIT_BYTES_PER_SECOND
  | typeof METRIC_UNIT_KILOBYTES_PER_SECOND
  | typeof METRIC_UNIT_MEGABYTES_PER_SECOND
  | typeof METRIC_UNIT_GIGABYTES_PER_SECOND
  | typeof METRIC_UNIT_TERABYTES_PER_SECOND
  | typeof METRIC_UNIT_BITS_PER_SECOND
  | typeof METRIC_UNIT_KILOBITS_PER_SECOND
  | typeof METRIC_UNIT_MEGABITS_PER_SECOND
  | typeof METRIC_UNIT_GIGABITS_PER_SECOND
  | typeof METRIC_UNIT_TERABITS_PER_SECOND
  | typeof METRIC_UNIT_COUNT_PER_SECOND
  | typeof METRIC_UNIT_NONE;

export const METRIC_UNIT_SECONDS = "Seconds";
export const METRIC_UNIT_MICROSECONDS = "Microseconds";
export const METRIC_UNIT_MILLISECONDS = "Milliseconds";
export const METRIC_UNIT_BYTES = "Bytes";
export const METRIC_UNIT_KILOBYTES = "Kilobytes";
export const METRIC_UNIT_MEGABYTES = "Megabytes";
export const METRIC_UNIT_GIGABYTES = "Gigabytes";
export const METRIC_UNIT_TERABYTES = "Terabytes";
export const METRIC_UNIT_BITS = "Bits";
export const METRIC_UNIT_KILOBITS = "Kilobits";
export const METRIC_UNIT_MEGABITS = "Megabits";
export const METRIC_UNIT_GIGABITS = "Gigabits";
export const METRIC_UNIT_TERABITS = "Terabits";
export const METRIC_UNIT_PERCENT = "Percent";
export const METRIC_UNIT_COUNT = "Count";
export const METRIC_UNIT_BYTES_PER_SECOND = "Bytes/Second";
export const METRIC_UNIT_KILOBYTES_PER_SECOND = "Kilobytes/Second";
export const METRIC_UNIT_MEGABYTES_PER_SECOND = "Megabytes/Second";
export const METRIC_UNIT_GIGABYTES_PER_SECOND = "Gigabytes/Second";
export const METRIC_UNIT_TERABYTES_PER_SECOND = "Terabytes/Second";
export const METRIC_UNIT_BITS_PER_SECOND = "Bits/Second";
export const METRIC_UNIT_KILOBITS_PER_SECOND = "Kilobits/Second";
export const METRIC_UNIT_MEGABITS_PER_SECOND = "Megabits/Second";
export const METRIC_UNIT_GIGABITS_PER_SECOND = "Gigabits/Second";
export const METRIC_UNIT_TERABITS_PER_SECOND = "Terabits/Second";
export const METRIC_UNIT_COUNT_PER_SECOND = "Count/Second";
export const METRIC_UNIT_NONE = "None";

/**
 * The `CloudResourceType` type is used to define the type of resource for monitoring various metrics
 * associated with an AWS resource.
 * - 'Lambda': A resource type that represents AWS Lambda.
 * - 'DynamoDB': A resource type that represents AWS DynamoDB.
 * - 'SQS': A resource type that represents AWS SQS.
 * - 'SQS DLQ': A resource type that represents AWS SQS DLQ.
 * - 'SNS': A resoucre type that represents AWS SNS.
 * - 'Step Functions': A resource that represent AWS Step Functions.
 * - 'Alarms': A resource type that represents AWS CloudWatch Alarm.
 * - 'Logs Insights': A resource type that represents AWS CloudWatch Logs Insights.
 */
export type CloudResourceType =
  | typeof CLOUD_RESOURCE_TYPE_LAMBDA
  | typeof CLOUD_RESOURCE_TYPE_DYNAMODB
  | typeof CLOUD_RESOURCE_TYPE_SQS
  | typeof CLOUD_RESOURCE_TYPE_SQS_DLQ
  | typeof CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS
  | typeof CLOUD_RESOURCE_TYPE_STATE_MACHINE
  | typeof CLOUD_RESOURCE_TYPE_SNS
  | typeof CLOUD_RESOURCE_TYPE_ALARMS
  | typeof CLOUD_RESOURCE_TYPE_API_GATEWAY
  | typeof CLOUD_RESOURCE_TYPE_LOGS_INSIGHTS;

export const CLOUD_RESOURCE_TYPE_LAMBDA = "Lambda";
export const CLOUD_RESOURCE_TYPE_DYNAMODB = "DynamoDB";
export const CLOUD_RESOURCE_TYPE_SQS = "SQS";
export const CLOUD_RESOURCE_TYPE_SQS_DLQ = "SQS DLQ";
export const CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS = "Step Functions";
export const CLOUD_RESOURCE_TYPE_STATE_MACHINE = "State Machine";
export const CLOUD_RESOURCE_TYPE_SNS = "SNS";
export const CLOUD_RESOURCE_TYPE_ALARMS = "Alarms";
export const CLOUD_RESOURCE_TYPE_LOGS_INSIGHTS = "Logs Insights";
export const CLOUD_RESOURCE_TYPE_API_GATEWAY = "API Gateway";

export type CloudResource =
  | aws.lambda.Function
  | aws.dynamodb.Table
  | aws.sqs.Queue
  | aws.sfn.StateMachine
  | aws.sns.Topic;

/**
 * The `MetricType` type is a union type for all the metric types of specific AWS resources.
 */
export type MetricType =
  | LambdaMetricType
  | SqsMetricType
  | DynamodbMetricType
  | StepFunctionsMetricType
  | SnsMetricType;

/**
 * MetricConfig: Configuration for a specific metric.
 *
 * @property {MetricType} type - Type of the metric (based on AWS pre-defined metric names). (Required)
 * @property {MetricFromExistingAlarmConfig} [alarmConfig] - Configuration for an alarm based on the selected metric. (Optional)
 */
export type MetricConfig = {
  metricType: MetricType;
  alarmConfig?: GenericMetricAlarmConfig;
} & awsx.cloudwatch.MetricChange;

/**
 * CloudResourceConfig: Configuration for a cloud resource to be monitored.
 *
 * @property {CloudResourceType} resourceType - Type of AWS resource (e.g., Lambda, SQS, etc.) (Required)
 * @property {pulumi.Output<string>} resourceName - Human-readable name of the resource for labeling. (Required)
 * @property {CloudResource} resource - AWS resource instance of the specififed type (e.g aws.lambda.Function, aws.sqs.Queue, etc.) (Required)
 * @property {MetricConfig[]} [metrics] - Custom configurations for the resource-specific metrics. (Optional)
 * @param {pulumi.Output<string>} logGroupName - An optional log group name associated with the resource to create log widget for.
 */
export type CloudResourceConfig = {
  resource: CloudResource;
  resourceName: pulumi.Output<string>;
  resourceType: CloudResourceType;
  logGroupName?: pulumi.Output<string>;
  metrics?: MetricConfig[];
};

/**
 * The `CloudResourceGroup` type is used to define the structure of a resource group.
 *
 * @property {CloudResourceType} resourceType - The type of the cloud resource. (Required)
 * @property {CloudResourceConfig[]} resources - The configuration for the cloud resources of the same type. (Required)
 */
export type CloudResourceGroup = {
  resourceType: CloudResourceType;
  resources: CloudResourceConfig[];
};

/**
 * `ResourceWidgets` describes the shape of the object returned by
 * functions generating widgets and associated alarms for AWS Resources.
 * @property {awsx.cloudwatch.Widget[]} widgets - The widgets generated for the AWS Resource metrics. (Required)
 * @property {aws.cloudwatch.MetricAlarm[]} alarms - The metrics generated for AWS Resource alarms. (Optional)
 */
export type ResourceWidgets = {
  widgets: awsx.cloudwatch.Widget[];
  alarms?: aws.cloudwatch.MetricAlarm[];
};
