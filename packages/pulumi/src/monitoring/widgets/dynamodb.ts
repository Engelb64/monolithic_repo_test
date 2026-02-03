import * as awsx from "@pulumi/awsx/classic";

import type { CloudResourceConfig, MetricConfig, ResourceWidgets } from "../types";
import {
  ALARM_METRIC_COLOR,
  EXTENDED_STATISTIC_PERCENTILE_P98,
  METRIC_STATISTIC_SUM,
} from "./types";
import { generatCloudResourceWidgets } from "./utils";

/**
 * The `DynamodbMetricType` type is used to define the type of metric for monitoring various metrics
 * associated with an AWS DynamoDB.
 * - 'CONDITIONAL_CHECK_FAILED_REQUESTS': A metric that denotes failed attempts to perform conditional writes via PutItem, UpdateItem, and DeleteItem.
 * - 'CONSUMED_READ_CAPACITY_UNITS': A metric that represents the number of read capacity units consumed over a specified time period, aiding in tracking the usage of provisioned throughput.
 * - 'CONSUMED_WRITE_CAPACITY_UNITS': A metric that shows the number of write capacity units consumed over a given time period, useful for monitoring provisioned throughput usage.
 * - 'ONLINE_INDEX_CONSUMED_WRITE_CAPACITY': A metric that indicates the write capacity units consumed during the addition of a new global secondary index to a table, providing insights into capacity usage during index creation.
 * - 'ONLINE_INDEX_PERCENTAGE_PROGRESS': A metric that represents the percentage of completion when adding a new global secondary index to a table, allowing for the monitoring of index creation progress.
 * - 'ONLINE_INDEX_WRITE_THROTTLE_EVENTS': A metric that denotes the number of write throttle events that occurred during the addition of a new global secondary index to a table, offering insights into potential slowdowns during index creation.
 * - 'PENDING_REPLICATION_COUNT': A metric that respresents the number of item updates that are written to one replica table, but that have not yet been written to another replica in the global table.
 * - 'PROVISIONED_READ_CAPACITY_UNITS': A metric that denotes the number of provisioned read capacity units for a table or a global secondary index.
 * - 'PROVISIONED_WRITE_CAPACITY_UNITS': A metric that shows the number of provisioned write capacity units for a table or a global secondary index.
 * - 'READ_THROTTLE_EVENTS': A metric that denotes requests to DynamoDB that exceed the provisioned read capacity units for a table or a global secondary index.
 * - 'REPLICATION_LATENCY': A metric that shows the elapsed time between an updated item appearing in the DynamoDB stream for one replica table, and that item appearing in another replica in the global table.
 * - 'RETURNED_BYTES': A metric that represents the number of bytes returned by GetRecords operations (Amazon DynamoDB Streams) during the specified time period.
 * - 'RETURNED_ITEM_COUNT': A metric that denotes the number of items returned by Query or Scan operations during the specified time period.
 * - 'RETURNED_RECORDS_COUNT': A metric that shows the number of stream records returned by GetRecords operations (Amazon DynamoDB Streams) during the specified time period.
 * - 'SUCCESSFUL_REQUEST_LATENCY': A metric that represents successful requests to DynamoDB or Amazon DynamoDB Streams during the specified time period.
 * - 'SYSTEM_ERRORS': A metric that denotes requests to DynamoDB or Amazon DynamoDB Streams that generate an HTTP 500 status code during the specified time period. An HTTP 500 usually indicates an internal service error.
 * - 'TIME_TO_LIVE_DELETED_ITEM_COUNT': A metric that shows the number of items deleted by Time To Live (TTL) during the specified time period. This metric helps you monitor the rate of TTL deletions on your table.
 * - 'THROTTLED_REQUESTS': A metric that represents requests to DynamoDB that exceed the provisioned throughput limits on a resource (such as a table or an index).
 * - 'USER_ERRORS': A metric that denotes requests to DynamoDB or Amazon DynamoDB Streams that generate an HTTP 400 status code during the specified time period.
 * - 'WRITE_THROTTLE_EVENTS': A metric that shows requests to DynamoDB that exceed the provisioned write capacity units for a table or a global secondary index.
 */
export type DynamodbMetricType =
  | typeof DYNAMODB_METRIC_TYPE_CONDITIONAL_CHECK_FAILED_REQUESTS
  | typeof DYNAMODB_METRIC_TYPE_CONSUMED_READ_CAPACITY_UNITS
  | typeof DYNAMODB_METRIC_TYPE_CONSUMED_WRITE_CAPACITY_UNITS
  | typeof DYNAMODB_METRIC_TYPE_ONLINE_INDEX_CONSUMED_WRITE_CAPACITY
  | typeof DYNAMODB_METRIC_TYPE_ONLINE_INDEX_PERCENTAGE_PROGRESS
  | typeof DYNAMODB_METRIC_TYPE_ONLINE_INDEX_THROTTLE_EVENTS
  | typeof DYNAMODB_METRIC_TYPE_PENDING_REPLICATION_COUNT
  | typeof DYNAMODB_METRIC_TYPE_PROVISIONED_READ_CAPACITY_UNITS
  | typeof DYNAMODB_METRIC_TYPE_PROVISIONED_WRITE_CAPACITY_UNITS
  | typeof DYNAMODB_METRIC_TYPE_READ_THROTTLE_EVENTS
  | typeof DYNAMODB_METRIC_TYPE_REPLICATION_LATENCY
  | typeof DYNAMODB_METRIC_TYPE_RETURNED_BYTES
  | typeof DYNAMODB_METRIC_TYPE_RETURNED_ITEM_COUNT
  | typeof DYNAMODB_METRIC_TYPE_RETURNED_RECORDS_COUNT
  | typeof DYNAMODB_METRIC_TYPE_SUCCESSFUL_REQUEST_LATENCY
  | typeof DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS
  | typeof DYNAMODB_METRIC_TYPE_TIME_TO_LIVE_DELETED_ITEM_COUNT
  | typeof DYNAMODB_METRIC_TYPE_THROTTLED_REQUESTS
  | typeof DYNAMODB_METRIC_TYPE_USER_ERRORS
  | typeof DYNAMODB_METRIC_TYPE_WRITE_THROTTLE_EVENTS;

export const DYNAMODB_METRIC_TYPE_CONDITIONAL_CHECK_FAILED_REQUESTS =
  "CONDITIONAL_CHECK_FAILED_REQUESTS";
export const DYNAMODB_METRIC_TYPE_CONSUMED_READ_CAPACITY_UNITS = "CONSUMED_READ_CAPACITY_UNITS";
export const DYNAMODB_METRIC_TYPE_CONSUMED_WRITE_CAPACITY_UNITS = "CONSUMED_WRITE_CAPACITY_UNITS";
export const DYNAMODB_METRIC_TYPE_ONLINE_INDEX_CONSUMED_WRITE_CAPACITY =
  "ONLINE_INDEX_CONSUMED_WRITE_CAPACITY";
export const DYNAMODB_METRIC_TYPE_ONLINE_INDEX_PERCENTAGE_PROGRESS =
  "ONLINE_INDEX_PERCENTAGE_PROGRESS";
export const DYNAMODB_METRIC_TYPE_ONLINE_INDEX_THROTTLE_EVENTS = "ONLINE_INDEX_THROTTLE_EVENTS";
export const DYNAMODB_METRIC_TYPE_PENDING_REPLICATION_COUNT = "PENDING_REPLICATION_COUNT";
export const DYNAMODB_METRIC_TYPE_PROVISIONED_READ_CAPACITY_UNITS =
  "PROVISIONED_READ_CAPACITY_UNITS";
export const DYNAMODB_METRIC_TYPE_PROVISIONED_WRITE_CAPACITY_UNITS =
  "PROVISIONED_WRITE_CAPACITY_UNITS";
export const DYNAMODB_METRIC_TYPE_READ_THROTTLE_EVENTS = "READ_THROTTLE_EVENTS";
export const DYNAMODB_METRIC_TYPE_REPLICATION_LATENCY = "REPLICATION_LATENCY";
export const DYNAMODB_METRIC_TYPE_RETURNED_BYTES = "RETURNED_BYTES";
export const DYNAMODB_METRIC_TYPE_RETURNED_ITEM_COUNT = "RETURNED_ITEM_COUNT";
export const DYNAMODB_METRIC_TYPE_RETURNED_RECORDS_COUNT = "RETURNED_RECORDS_COUNT";
export const DYNAMODB_METRIC_TYPE_SUCCESSFUL_REQUEST_LATENCY = "SUCCESSFUL_REQUEST_LATENCY";
export const DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS = "SYSTEM_ERRORS";
export const DYNAMODB_METRIC_TYPE_TIME_TO_LIVE_DELETED_ITEM_COUNT =
  "TIME_TO_LIVE_DELETED_ITEM_COUNT";
export const DYNAMODB_METRIC_TYPE_THROTTLED_REQUESTS = "THROTTLED_REQUESTS";
export const DYNAMODB_METRIC_TYPE_USER_ERRORS = "USER_ERRORS";
export const DYNAMODB_METRIC_TYPE_WRITE_THROTTLE_EVENTS = "WRITE_THROTTLE_EVENTS";

/**
 * `DEFAULT_DYNAMODB_METRICS` is an array of `MetricConfig` objects that define the default metrics for AWS DynamoDB tables.
 * Each `MetricConfig` object includes the metric type, period, and statistic.
 * - 'metricType': The type of metric (e.g., 'CONSUMED_READ_CAPACITY_UNITS', 'CONSUMED_WRITE_CAPACITY_UNITS', etc.)
 * - 'period': The period in seconds over which the statistic is applied.
 * - 'statistic': The statistic to apply to the metric (e.g., 'SUM', 'MAXIMUM', etc.)
 */
const DEFAULT_DYNAMODB_METRICS: MetricConfig[] = [
  {
    metricType: DYNAMODB_METRIC_TYPE_CONSUMED_READ_CAPACITY_UNITS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: DYNAMODB_METRIC_TYPE_CONSUMED_WRITE_CAPACITY_UNITS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
  },
  {
    metricType: DYNAMODB_METRIC_TYPE_WRITE_THROTTLE_EVENTS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: DYNAMODB_METRIC_TYPE_USER_ERRORS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS,
    period: 60,
    statistic: METRIC_STATISTIC_SUM,
    color: ALARM_METRIC_COLOR,
  },
  {
    metricType: DYNAMODB_METRIC_TYPE_SUCCESSFUL_REQUEST_LATENCY,
    period: 60,
    extendedStatistic: EXTENDED_STATISTIC_PERCENTILE_P98,
  },
];

/**
 * `DynamodbMetricGenerator` is a type that represents a function which generates a CloudWatch DynamoDB metric.
 * The function takes an optional parameter of type `awsx.lambda.metrics.DynamodbMetricChange`.
 * It returns a `awsx.cloudwatch.Metric` object.
 */
export type DynamodbMetricGenerator = (
  change?: awsx.dynamodb.metrics.DynamodbMetricChange,
) => awsx.cloudwatch.Metric;

/**
 * `metricMethodMap` is a Map object that maps `DynamodbMetricType` to `DynamodbMetricGenerator`.
 * It provides a way to generate specific CloudWatch DynamoDB metrics based on the metric type.
 */
const metricMethodMap = new Map<DynamodbMetricType, DynamodbMetricGenerator>([
  [
    DYNAMODB_METRIC_TYPE_CONDITIONAL_CHECK_FAILED_REQUESTS,
    awsx.dynamodb.metrics.conditionalCheckFailedRequests,
  ],
  [
    DYNAMODB_METRIC_TYPE_CONSUMED_READ_CAPACITY_UNITS,
    awsx.dynamodb.metrics.consumedReadCapacityUnits,
  ],
  [
    DYNAMODB_METRIC_TYPE_CONSUMED_WRITE_CAPACITY_UNITS,
    awsx.dynamodb.metrics.consumedWriteCapacityUnits,
  ],
  [
    DYNAMODB_METRIC_TYPE_ONLINE_INDEX_CONSUMED_WRITE_CAPACITY,
    awsx.dynamodb.metrics.onlineIndexConsumedWriteCapacity,
  ],
  [
    DYNAMODB_METRIC_TYPE_ONLINE_INDEX_PERCENTAGE_PROGRESS,
    awsx.dynamodb.metrics.onlineIndexPercentageProgress,
  ],
  [
    DYNAMODB_METRIC_TYPE_ONLINE_INDEX_THROTTLE_EVENTS,
    awsx.dynamodb.metrics.onlineIndexThrottleEvents,
  ],
  [DYNAMODB_METRIC_TYPE_PENDING_REPLICATION_COUNT, awsx.dynamodb.metrics.pendingReplicationCount],
  [
    DYNAMODB_METRIC_TYPE_PROVISIONED_READ_CAPACITY_UNITS,
    awsx.dynamodb.metrics.provisionedReadCapacityUnits,
  ],
  [
    DYNAMODB_METRIC_TYPE_PROVISIONED_WRITE_CAPACITY_UNITS,
    awsx.dynamodb.metrics.provisionedWriteCapacityUnits,
  ],
  [DYNAMODB_METRIC_TYPE_READ_THROTTLE_EVENTS, awsx.dynamodb.metrics.readThrottleEvents],
  [DYNAMODB_METRIC_TYPE_REPLICATION_LATENCY, awsx.dynamodb.metrics.replicationLatency],
  [DYNAMODB_METRIC_TYPE_RETURNED_BYTES, awsx.dynamodb.metrics.returnedBytes],
  [DYNAMODB_METRIC_TYPE_RETURNED_ITEM_COUNT, awsx.dynamodb.metrics.returnedItemCount],
  [DYNAMODB_METRIC_TYPE_RETURNED_RECORDS_COUNT, awsx.dynamodb.metrics.returnedRecordsCount],
  [DYNAMODB_METRIC_TYPE_SUCCESSFUL_REQUEST_LATENCY, awsx.dynamodb.metrics.successfulRequestLatency],
  [DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS, awsx.dynamodb.metrics.systemErrors],
  [
    DYNAMODB_METRIC_TYPE_TIME_TO_LIVE_DELETED_ITEM_COUNT,
    awsx.dynamodb.metrics.timeToLiveDeletedItemCount,
  ],
  [DYNAMODB_METRIC_TYPE_THROTTLED_REQUESTS, awsx.dynamodb.metrics.throttledRequests],
  [DYNAMODB_METRIC_TYPE_USER_ERRORS, awsx.dynamodb.metrics.userErrors],
  [DYNAMODB_METRIC_TYPE_WRITE_THROTTLE_EVENTS, awsx.dynamodb.metrics.writeThrottleEvents],
]);

/**
 * Generates an array of CloudWatch widgets for a given AWS DynamoDB resource.
 *
 * @param {CloudResourceConfig} props - The configuration for the AWS DynamoDB resource,
 *   including its name, resource object, and metrics (if any).
 * @returns {ResourceWidgets} An object containing two arrays:
 *   - `widgets`: The CloudWatch widgets generated for the DynamoDB table.
 *   - `alarms`: The CloudWatch Alarms generated based on the metric alarm configurations.
 */
export const generateDynamodbWidgets = (props: CloudResourceConfig): ResourceWidgets =>
  generatCloudResourceWidgets({
    resourceConfig: props,
    defaultMetrics: DEFAULT_DYNAMODB_METRICS,
    metricMethodMap,
    metricResource: {
      table: props.resource as unknown as awsx.dynamodb.metrics.DynamodbMetricChange["table"],
    },
  });
