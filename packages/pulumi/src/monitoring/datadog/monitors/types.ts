import type * as datadog from "@pulumi/datadog";

import type { EnvironmentName } from "../../../shared";
import {
  CLOUD_RESOURCE_TYPE_API_GATEWAY,
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  CLOUD_RESOURCE_TYPE_STATE_MACHINE,
  type CloudResourceType,
  type MetricUnit,
} from "../../types";
import type { DatadogWatchdogMetricType } from "./metrics";
import {
  DEFAULT_ENABLED_API_GATEWAY_MONITORS,
  getApiGatewayMonitorQueryByMetric,
  getApiGatewayMonitorThresholdsByMetric,
  getApiGatewayMonitorUnitByMetric,
  getDefaultApiGatewayMonitorQueryTags,
  type DatadogApiGatewayMetricType,
} from "./metrics/apigateway";
import {
  DEFAULT_ENABLED_LAMBDA_MONITORS,
  getDefaultLambdaMonitorQueryTags,
  getLambdaMonitorQueryByMetric,
  getLambdaMonitorThresholdsByMetric,
  getLambdaMonitorUnitByMetric,
  type DatadogLambdaMetricType,
} from "./metrics/lambda";
import type { DatadogLogsMetricType } from "./metrics/log";
import {
  DEFAULT_ENABLED_SQS_MONITORS,
  getDefaultSQSMonitorQueryTags,
  getSQSMonitorQueryByMetric,
  getSQSMonitorThresholdsByMetric,
  getSQSMonitorUnitByMetric,
  type DatadogSQSMetricType,
} from "./metrics/sqs";
import {
  DEFAULT_ENABLED_STATE_MACHINE_MONITORS,
  getDefaultStateMachineMonitorQueryTags,
  getStateMachineMonitorQueryByMetric,
  getStateMachineMonitorThresholdsByMetric,
  getStateMachineMonitorUnitByMetric,
  type DatadogStateMachineMetricType,
} from "./metrics/statemachine";

/**
 * The `DatadogMonitorStatus` type defines the status of a monitor in Datadog.
 * It includes the following status values:
 * - 'alert': Indicates that the monitor has triggered an alert.
 * - 'escalation alert': Indicates that the monitor has escalated its alert status.
 * - 'warning': Indicates a warning status of the monitor.
 * - 'recovery': Indicates that the monitor has recovered from an alert status.
 *
 * This type is used to represent the current status of monitors in Datadog.
 */
export type DatadogMonitorStatus = "alert" | "escalation alert" | "warning" | "recovery";

export const MONITOR_STATUS_ALERT = "alert";
export const MONITOR_STATUS_ESCALATION_ALERT = "escalation alert";
export const MONITOR_STATUS_WARNING = "warning";
export const MONITOR_STATUS_RECOVERY = "recovery";

/**
 * The `DatadogMonitorStatusEmoji` type defines the emojis representing different monitor statuses.
 * - '🚨': Represents an alert status.
 * - '🔔': Represents a warning status.
 * - '✅': Represents a recovery status.
 */
export type DatadogMonitorStatusEmoji = "🚨" | "🔔" | "✅";

export const MONITOR_STATUS_ALERT_EMOJI = "🚨";
export const MONITOR_STATUS_WARNING_EMOJI = "🔔";
export const MONITOR_STATUS_RECOVERY_EMOJI = "✅";

/**
 * `DatadogMetricType` is a union type representing metric types for various resources in DataDog.
 */
export type DatadogMetricType =
  | DatadogLambdaMetricType
  | DatadogSQSMetricType
  | DatadogStateMachineMetricType
  | DatadogApiGatewayMetricType
  | DatadogWatchdogMetricType
  | DatadogLogsMetricType;

/**
 * The `DatadogMonitorType` type is used to define the type of monitor for Datadog.
 * - 'MONITOR_TYPE_COMPOSITE': A monitor type that represents composite.
 * - 'MONITOR_TYPE_EVENT_ALERT': A monitor type that represents event alert.
 * - 'MONITOR_TYPE_LOG_ALERT': A monitor type that represents log alert.
 * - 'MONITOR_TYPE_METRIC_ALERT': A monitor type that represents metric alert.
 * - 'MONITOR_TYPE_PROCESS_ALERT': A monitor type that represents process alert.
 * - 'MONITOR_TYPE_QUERY_ALERT': A monitor type that represents query alert.
 * - 'MONITOR_TYPE_RUM_ALERT': A monitor type that represents rum alert.
 * - 'MONITOR_TYPE_SERVICE_CHECK': A monitor type that represents service check.
 * - 'MONITOR_TYPE_SYNTHETICS_ALERT': A monitor type that represents synthetics alert.
 * - 'MONITOR_TYPE_TRACE_ANALYTICS_ALERT': A monitor type that represents trace-analytics alert.
 * - 'MONITOR_TYPE_SLO_ALERT': A monitor type that represents slo alert.
 * - 'MONITOR_TYPE_EVENT_V2_ALERT': A monitor type that represents event-v2 alert.
 * - 'MONITOR_TYPE_AUDIT_ALERT': A monitor type that represents audit alert.
 * - 'MONITOR_TYPE_CI_PIPELINES_ALERT': A monitor type that represents ci-pipelines alert.
 * - 'MONITOR_TYPE_CI_TESTS_ALERT': A monitor type that represents ci-tests alert.
 * - 'MONITOR_TYPE_ERROR_TRACKING_ALERT': A monitor type that represents error-tracking alert.
 * - 'MONITOR_TYPE_DATABASE_MONITORING_ALERT': A monitor type that represents database-monitoring alert.
 */
export type DatadogMonitorType =
  | "composite"
  | "event alert"
  | "log alert"
  | "metric alert"
  | "process alert"
  | "query alert"
  | "rum alert"
  | "service check"
  | "synthetics alert"
  | "trace-analytics alert"
  | "slo alert"
  | "event-v2 alert"
  | "audit alert"
  | "ci-pipelines alert"
  | "ci-tests alert"
  | "error-tracking alert"
  | "database-monitoring alert";

export const MONITOR_TYPE_COMPOSITE = "composite";
export const MONITOR_TYPE_EVENT_ALERT = "event alert";
export const MONITOR_TYPE_LOG_ALERT = "log alert";
export const MONITOR_TYPE_METRIC_ALERT = "metric alert";
export const MONITOR_TYPE_PROCESS_ALERT = "process alert";
export const MONITOR_TYPE_QUERY_ALERT = "query alert";
export const MONITOR_TYPE_RUM_ALERT = "rum alert";
export const MONITOR_TYPE_SERVICE_CHECK = "service check";
export const MONITOR_TYPE_SYNTHETICS_ALERT = "synthetics alert";
export const MONITOR_TYPE_TRACE_ANALYTICS_ALERT = "trace-analytics alert";
export const MONITOR_TYPE_SLO_ALERT = "slo alert";
export const MONITOR_TYPE_EVENT_V2_ALERT = "event-v2 alert";
export const MONITOR_TYPE_AUDIT_ALERT = "audit alert";
export const MONITOR_TYPE_CI_PIPELINES_ALERT = "ci-pipelines alert";
export const MONITOR_TYPE_CI_TESTS_ALERT = "ci-tests alert";
export const MONITOR_TYPE_ERROR_TRACKING_ALERT = "error-tracking alert";
export const MONITOR_TYPE_DATABASE_MONITORING_ALERT = "database-monitoring alert";

/**
 * The `DatadogRenotifyState` type defines the renotify states for DataDog monitors.
 * This type includes the following states:
 * - 'alert': Represents a state where a renotification is triggered for an alert.
 * - 'warn': Represents a state where a warning renotification is triggered.
 * - 'no data': Represents a state where no data renotification is triggered.
 */
export type DatadogRenotifyState = "alert" | "warn" | "no data";

export const DATADOG_RENOTIFY_STATE_ALERT = "alert";
export const DATADOG_RENOTIFY_STATE_WARN = "warn";
export const DATADOG_RENOTIFY_STATE_NO_DATA = "no data";

/**
 * The `NotificationPresetName` type defines the presets for hiding content in DataDog monitor
 * notification messages. This is used to control the visibility of certain elements in the
 * notifications. It includes the following presets:
 *
 * - 'HIDE QUERY': A preset used to hide the query details in the notification message.
 * - 'HIDE HANDLES': A preset to hide the user handles or mentions in the notification message.
 * - 'HIDE ALL': A preset that combines both hiding the query and the handles, effectively
 *    minimizing the amount of detailed content displayed in the notification.
 *
 * These presets are useful for maintaining privacy and reducing clutter in DataDog monitor notifications.
 */
export type NotificationPresetName = "hide_query" | "hide_handles" | "hide_all";

export const NOTIFICATION_PRESET_NAME_HIDE_QUERY = "hide_query";
export const NOTIFICATION_PRESET_NAME_HIDE_HANDLES = "hide_handles";
export const NOTIFICATION_PRESET_NAME_HIDE_ALL = "hide_all";

/**
 * DATADOG_NOTIFICATION_TARGETS provides a mapping of environment and alert severity levels
 * to corresponding notification targets.
 *
 * This constant is used to direct DataDog alert notifications to the appropriate Slack channels
 * based on the environment (e.g., 'prod' for production, 'stage' for staging) and the
 * severity of the alert ('critical' or 'warning').
 *
 * Example Usage:
 * - Use `DATADOG_NOTIFICATION_TARGETS['prod']['critical']` to access the targets
 *   for critical alerts in the production environment.
 * - Use `DATADOG_NOTIFICATION_TARGETS['stage']['warning']` to access the targets
 *   for warning alerts in the staging environment.
 */
export const DATADOG_NOTIFICATION_TARGETS: Record<string, NotificationTargets> = {
  production: {
    critical: ["@slack-dd-prod-alerts"],
    warning: ["@slack-dd-prod-warnings"],
  },
  stage: {
    critical: ["@slack-dd-stage-alerts"],
    warning: ["@slack-dd-stage-warnings"],
  },
};

/**
 * Default properties for constructing a Monitor resource. These properties are used as a base configuration for all Monitor resources.
 * - includeTags: A boolean indicating whether notifications from this monitor automatically insert its triggering tags into the title.
 * - notifyNoData: A boolean indicating whether this monitor will notify when data stops reporting.
 * - notifyAudit: A boolean indicating whether tagged users will be notified on changes to this monitor.
 * - priority: Integer from 1 (high) to 5 (low) indicating alert severity.
 * - requireFullWindow: A boolean indicating whether this monitor needs a full window of data before it's evaluated.
 * - timeoutH: The number of hours of the monitor not reporting data before it automatically resolves from a triggered state.
 * - validate: The flag to enale monitor validation during the plan.
 */
export const DEFAULT_MONITOR_PROPS: Partial<datadog.MonitorArgs> = {
  includeTags: true,
  notifyNoData: false,
  notifyAudit: false,
  priority: "1",
  requireFullWindow: false,
  timeoutH: 0,
  validate: true,
  notificationPresetName: NOTIFICATION_PRESET_NAME_HIDE_HANDLES,
};

/**
 * Default properties for constructing a Metric Monitor resource.
 * These properties are used as a base configuration for all Metric Alert Monitor resources and can be partially overridden on a per-resource basis.
 * - type: The type of the monitor, set to MONITOR_TYPE_METRIC_ALERT for metric alert monitors.
 * - evaluationDelay: (Only applies to metric alert) Time (in seconds) to delay evaluation, as a non-negative integer. Useful for ensuring the monitor always has data during evaluation, especially for AWS CloudWatch and other backfilled metrics.
 */
export const DEFAULT_METRIC_MONITOR_PROPS: Partial<datadog.MonitorArgs> = {
  ...DEFAULT_MONITOR_PROPS,
  type: MONITOR_TYPE_METRIC_ALERT,
  evaluationDelay: 900,
};

/**
 * Default properties for constructing a Watchdog Monitor resource.
 * These properties leverage the Watchdog feature, an algorithmic monitoring tool that automatically detects potential issues across APM, Infrastructure, and Logs by observing trends and patterns in metrics and logs for atypical behavior.
 * This configuration is used as a base for all Watchdog Monitor resources and can be partially overridden per resource.
 *
 * Properties:
 * - type: The type of the monitor, set to MONITOR_TYPE_EVENT_V2_ALERT for Watchdog event monitors.
 * - renotifyInterval: The number of minutes after the last notification before a monitor will re-notify on the current status, if not resolved.
 * - renotifyOccurrences: The number of re-notification messages that should be sent for the current status, allowing for repeated alerts on unresolved issues.
 * - renotifyStatuses: Specifies the types of statuses for which re-notification messages should be sent, ensuring alerts are issued for critical statuses.
 * - newGroupDelay: The time (in seconds) to skip evaluations for new groups, prioritizing the detection of atypical behavior in newly observed groups or hosts. `new_group_delay` overrides `new_host_delay` if set to a nonzero value, ensuring timely and relevant alerts.
 * - evaluationDelay: The time (in seconds) before the first evaluation of a new alert, allowing for a delay in the initial evaluation to reduce false positives.
 */
export const DEFAULT_WATCHDOG_MONITOR_PROPS: Partial<datadog.MonitorArgs> = {
  ...DEFAULT_MONITOR_PROPS,
  type: MONITOR_TYPE_EVENT_V2_ALERT,
  renotifyInterval: 30,
  renotifyOccurrences: 3,
  renotifyStatuses: [DATADOG_RENOTIFY_STATE_ALERT],
  newGroupDelay: 300,
  evaluationDelay: 300,
};

/**
 * Default properties for constructing a Logs Monitor resource within Datadog.
 * These properties extend the base configuration defined in `DEFAULT_MONITOR_PROPS` with specific settings for log alert monitors.
 * - type: Specifies the type of the monitor, set to `MONITOR_TYPE_LOG_ALERT` to indicate a log alert monitor.
 * - enableLogsSample: A boolean indicating whether to include a sample of log values that triggered the alert. This feature is specific to log monitors and enhances alert notifications with actionable insights. Defaults to `true`, enabling the inclusion of log samples in alerts.
 */
export const DEFAULT_LOGS_MONITOR_PROPS: Partial<datadog.MonitorArgs> = {
  ...DEFAULT_MONITOR_PROPS,
  type: MONITOR_TYPE_LOG_ALERT,
  enableLogsSample: true,
};

/**
 * Type definition for notification target mappings based on environment and alert severity.
 *
 * Each environment key maps to an object containing arrays of notification target strings
 * for 'critical' and 'warning' alert levels. These strings typically represent channels or
 * recipients for alert notifications (e.g., Slack channels).
 */
export type NotificationTargets = {
  critical: string[];
  warning: string[];
};

/**
 * Type definition for monitoring thresholds in DataDog.
 *
 * This type is used to specify the threshold values for triggering alerts in a monitoring setup.
 * It includes two key metrics, critical and warning, which are essential for defining alert conditions.
 *
 * Properties:
 * - `critical`: A string representing the critical threshold value. When a monitored metric exceeds this value, an alert of critical severity is triggered. This typically indicates a more severe or urgent issue.
 * - `warning`: A string representing the warning threshold value. When a monitored metric exceeds this value, a warning alert is triggered, indicating a potential issue or something that requires attention, but is not immediately critical.
 */
export type MonitorThresholds = { critical: string; warning: string };

/**
 * Type definition for properties required to create a customized monitor in DataDog.
 *
 * This type specifies the necessary information to configure a monitor in DataDog,
 * allowing for customization based on specific monitoring requirements.
 * The properties include details about the environment, metric, and monitor arguments.
 *
 * Properties:
 * - `accountId`: The unique identifier for the AWS account where the monitored resource is deployed.
 * - `environment`: The deployment environment where the monitor will be used (e.g., 'production', 'staging').
 *   This helps in contextualizing the monitor within the specific environment.
 * - `metricType`: The type of metric that the monitor will track, defined as a `DatadogMetricType`.
 * - `monitorArgs`: Additional arguments for the monitor, including thresholds and query details, structured as `MonitorArgsWithDefaults`.
 * - `serviceName`: The name of the service to which the monitored resource belongs.
 *
 * This type is integral for setting up a monitor with all the necessary configurations and context,
 * providing flexibility for customization based on specific monitoring requirements.
 */
export type CreateMonitorProps = {
  accountId: string;
  environment: EnvironmentName;
  metricType: DatadogMetricType;
  monitorArgs: MonitorArgsWithDefaults;
  serviceName: string;
};

/**
 * Type definition for properties required to create a monitor with extended attributes in DataDog.
 *
 * This type specifies the necessary information to configure a monitor in DataDog,
 * including additional attributes that may be required for certain types of monitors,
 * such as extended monitoring features or specific customization options.
 *
 * Properties:
 * - `accountId`: The unique identifier for the AWS account where the monitored resource is deployed.
 * - `environment`: The deployment environment where the monitor will be used (e.g., 'production', 'staging').
 *   This helps in contextualizing the monitor within the specific environment.
 * - `metricType`: The type of metric that the monitor will track, defined as a `DatadogMetricType`.
 * - `metricUnit`: The unit of measurement for the metric, defined as a `MetricUnit`.
 * - `monitorArgs`: Additional arguments for the monitor, including thresholds and query details, structured as `MonitorArgsWithDefaults`.
 * - `resourceName`: The name of the resource that the monitor is associated with (e.g., a specific Lambda function name).
 * - `resourceType`: The type of the resource being monitored (e.g., 'Lambda'), defined as a `CloudResourceType`.
 * - `serviceName`: The name of the service to which the monitored resource belongs.
 *
 * This type is useful for setting up monitors that require extended attributes or customization options,
 * providing flexibility and additional context for configuring the monitor based on specific monitoring needs.
 */
export type CreateMonitorExtendedProps = {
  accountId: string;
  environment: EnvironmentName;
  metricType: DatadogMetricType;
  metricUnit: MetricUnit;
  monitorArgs: MonitorArgsWithDefaults;
  resourceName: string;
  resourceType: CloudResourceType;
  serviceName: string;
};

/**
 * Extended type definition for monitor arguments with default settings in DataDog.
 *
 * This type enhances the `datadog.MonitorArgs` type by omitting certain properties, allowing for either default or custom values,
 * and adding additional properties specific to the monitoring setup. It provides flexibility in defining the configuration of a DataDog monitor.
 *
 * Properties:
 * - `enabled`: A boolean indicating whether the monitor is enabled. If false, the monitor is configured but not active.
 * - `message`: Optional. Custom message to be included in notifications for this monitor. If not provided, a default message may be used.
 * - `monitorThresholds`: Optional. Threshold values for triggering alerts, including `critical` and `warning` levels. If not provided, default thresholds may be applied.
 * - `name`: Optional. The name of the monitor. If not provided, a default name based on the metric type and resource may be used.
 * - `query`: Optional. The DataDog query string that defines the monitor's condition. If not provided, it can be set based on default or other dynamic logic.
 * - `type`: Optional. The type of the DataDog monitor (e.g., 'metric alert', 'log alert'). If not provided, a default type relevant to the metric may be used.
 * - `metricType`: The type of metric (defined in `DatadogMetricType`) that the monitor will track.
 * - `metricUnit`: The unit of measurement for the metric (defined in `MetricUnit`), such as 'count', 'percent', or 'seconds'.
 *
 * This type is crucial for creating and managing monitor configurations in DataDog, ensuring that all necessary parameters are included and appropriately set.
 */
export type MonitorArgsWithDefaults = Omit<
  datadog.MonitorArgs,
  "message" | "name" | "query" | "type" | "monitorThresholds"
> & {
  enabled: boolean;
  message?: string;
  monitorThresholds?: MonitorThresholds;
  name?: string;
  query?: string;
  type?: DatadogMonitorType;
};

/**
 * Type definition for properties required to create a set of DataDog monitors.
 *
 * This type specifies the necessary information to set up monitoring for AWS Lambda functions in DataDog,
 * including details about the environment, Lambda function name, service name, and optional monitor configurations.
 *
 * - `accountId`: The unique identifier for the AWS account where the monitored resource is deployed.
 * - `environment`: The deployment environment name (e.g., 'production', 'development', 'staging') where the Lambda function is running.
 *   This is used to specify the environment context for the monitors.
 * - `resourceName`: The name of the AWS Lambda function for which the monitors are being created.
 *   This name is used to identify and tag the monitors in DataDog.
 * - `serviceName`: The name of the service associated with the Lambda function. This is used for organizational and
 *   filtering purposes in DataDog.
 * - `monitors`: Optional. A record object mapping `DatadogMetricType` to `MonitorArgsWithDefaults`.
 *   Each entry defines the configuration for a specific monitor type, such as its query, thresholds, and additional arguments.
 */
export type CreateDatadogMonitorsProps = {
  accountId: string;
  environment: string;
  resourceName: string;
  serviceName: string;
  monitors?: DatadogMonitorArgs;
};

/**
 * Type definition for the monitor arguments used in creating DataDog monitors.
 *
 * This type represents a partial record where each key is a `DatadogMetricType` and each value is an
 * instance of `MonitorArgsWithDefaults`. It allows for specifying customized monitor configurations
 * for different types of metrics associated with AWS Lambda functions.
 */
export type DatadogMonitorArgs = Partial<Record<DatadogMetricType, MonitorArgsWithDefaults>>;

/**
 * Type definition for a function that retrieves monitor thresholds by metric type.
 *
 * Given a metric type of `DatadogMetricType`, this function returns the corresponding
 * `MonitorThresholds`, which include critical and warning thresholds.
 */
export type MonitorThresholdsByMetricFn = (metricType: DatadogMetricType) => MonitorThresholds;

/**
 * Type definition for a function that retrieves the measurement unit associated with a metric type.
 *
 * Given a metric type of `DatadogMetricType`, this function returns the corresponding `MetricUnit`,
 * like 'count', 'percent', or 'seconds', which is used for interpreting metric values.
 */
export type MonitorUnitByMetricFn = (metricType: DatadogMetricType) => MetricUnit;

/**
 * Type definition for a function that constructs a DataDog monitor query string.
 *
 * This function takes a metric type of `DatadogMetricType`, its associated monitor thresholds, and
 * a set of tags, and returns a DataDog query string tailored to these parameters.
 */
export type MonitorQueryByMetricFn = (
  metricType: DatadogMetricType,
  monitorThresholds: MonitorThresholds,
  tags: Record<string, string>,
) => string;

/**
 * Type definition for a function that generates a set of default tags for DataDog monitor queries.
 *
 * Given the deployment environment and the resource name, this function returns a record of
 * key-value pairs representing the standard tags to be used in DataDog monitor queries.
 */
export type MonitorQueryTagsFn = (
  environment: EnvironmentName,
  resourceName: string,
) => Record<string, string>;

/**
 * Configuration object mapping each cloud resource type to its specific set of monitoring configurations.
 * This structure defines essential functions and default settings for creating DataDog monitors for various cloud resources.
 *
 * Each resource type configuration includes:
 * - `defaultMonitors`: An array of default enabled monitors for the specific resource type, as defined by `DatadogMetricType`.
 * - `getDefaultMonitorQueryTags`: A function that generates default query tags for monitor queries.
 * - `getMonitorQueryByMetric`: A function to construct the DataDog monitor query string based on metric type and other parameters.
 * - `getMonitorThresholdsByMetric`: A function to retrieve predefined critical and warning thresholds for different metric types.
 * - `getMonitorUnitByMetric`: A function to determine the unit of measurement associated with each metric type.
 *
 * The configuration is indexed by `CloudResourceType`, allowing for easy retrieval of functions and settings
 * based on the resource type being monitored. This approach centralizes and organizes monitoring configuration,
 * facilitating scalability and maintainability for monitoring multiple cloud resources.
 */
// @ts-expect-error added only supported types for datadog monitoring
export const resourceTypeConfigurations: Record<
  CloudResourceType,
  {
    defaultMonitors: DatadogMetricType[];
    getDefaultMonitorQueryTags: MonitorQueryTagsFn;
    getMonitorQueryByMetric: MonitorQueryByMetricFn;
    getMonitorThresholdsByMetric: MonitorThresholdsByMetricFn;
    getMonitorUnitByMetric: MonitorUnitByMetricFn;
  }
> = {
  [CLOUD_RESOURCE_TYPE_LAMBDA]: {
    defaultMonitors: DEFAULT_ENABLED_LAMBDA_MONITORS,
    getMonitorThresholdsByMetric: getLambdaMonitorThresholdsByMetric,
    getMonitorQueryByMetric: getLambdaMonitorQueryByMetric,
    getDefaultMonitorQueryTags: getDefaultLambdaMonitorQueryTags,
    getMonitorUnitByMetric: getLambdaMonitorUnitByMetric,
  },
  [CLOUD_RESOURCE_TYPE_SQS_DLQ]: {
    defaultMonitors: DEFAULT_ENABLED_SQS_MONITORS,
    getMonitorThresholdsByMetric: getSQSMonitorThresholdsByMetric,
    getMonitorQueryByMetric: getSQSMonitorQueryByMetric,
    getDefaultMonitorQueryTags: getDefaultSQSMonitorQueryTags,
    getMonitorUnitByMetric: getSQSMonitorUnitByMetric,
  },
  [CLOUD_RESOURCE_TYPE_API_GATEWAY]: {
    defaultMonitors: DEFAULT_ENABLED_API_GATEWAY_MONITORS,
    getMonitorThresholdsByMetric: getApiGatewayMonitorThresholdsByMetric,
    getMonitorQueryByMetric: getApiGatewayMonitorQueryByMetric,
    getDefaultMonitorQueryTags: getDefaultApiGatewayMonitorQueryTags,
    getMonitorUnitByMetric: getApiGatewayMonitorUnitByMetric,
  },
  [CLOUD_RESOURCE_TYPE_STATE_MACHINE]: {
    defaultMonitors: DEFAULT_ENABLED_STATE_MACHINE_MONITORS,
    getMonitorThresholdsByMetric: getStateMachineMonitorThresholdsByMetric,
    getMonitorQueryByMetric: getStateMachineMonitorQueryByMetric,
    getDefaultMonitorQueryTags: getDefaultStateMachineMonitorQueryTags,
    getMonitorUnitByMetric: getStateMachineMonitorUnitByMetric,
  },
};
