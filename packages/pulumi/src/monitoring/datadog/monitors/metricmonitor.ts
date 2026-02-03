import * as datadog from "@pulumi/datadog";

import { resolveEnvironmentName } from "../../../shared";
import {
  CLOUD_RESOURCE_TYPE_API_GATEWAY,
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  CLOUD_RESOURCE_TYPE_STATE_MACHINE,
  type CloudResourceType,
} from "../../types";
import {
  DATADOG_NOTIFICATION_TARGETS,
  DEFAULT_METRIC_MONITOR_PROPS,
  MONITOR_STATUS_ALERT,
  MONITOR_STATUS_ALERT_EMOJI,
  MONITOR_STATUS_RECOVERY,
  MONITOR_STATUS_RECOVERY_EMOJI,
  MONITOR_STATUS_WARNING,
  MONITOR_STATUS_WARNING_EMOJI,
  MONITOR_TYPE_METRIC_ALERT,
  resourceTypeConfigurations,
  type CreateDatadogMonitorsProps,
  type CreateMonitorExtendedProps,
  type DatadogMonitorStatus,
} from "./types";
import { generateMonitorNote, getDatadogMonitorTags } from "./utils";

/**
 * Creates a DataDog Metric Monitor with specified properties and default configurations.
 *
 * This function creates a DataDog Metric Monitor using the provided properties,
 * including environment, account ID, resource name, monitor arguments,
 * and metric type. It constructs a monitor name based on the resource name
 * and metric type, validates the required parameters, and merges them with
 * default configurations to create the monitor.
 *
 * @param {CreateMonitorExtendedProps} props - Properties for creating the monitor.
 * @throws {Error} Throws an error if required parameters are missing.
 */
export const createDatadogMetricMonitor = (props: CreateMonitorExtendedProps) => {
  const {
    environment,
    accountId,
    resourceName,
    monitorArgs: { query, monitorThresholds, tags },
    metricType,
  } = props;

  const monitorName = `${resourceName} ${metricType.toLowerCase()} monitor`;

  if (!query) {
    throw new Error(`Query not provided for the monitor: ${monitorName}.`);
  }

  if (!monitorThresholds) {
    throw new Error(`Monitor thresholds not provided for the monitor: ${monitorName}.`);
  }

  const mergedProps: datadog.MonitorArgs = {
    ...DEFAULT_METRIC_MONITOR_PROPS,
    type: MONITOR_TYPE_METRIC_ALERT,
    name: createMetricQueryName(props),
    message: getMetricMonitorMessage(props),
    tags: getDatadogMonitorTags(environment, accountId, tags),
    query,
    monitorThresholds,
  };

  new datadog.Monitor(monitorName, mergedProps);
};

/**
 * Constructs a formatted name for a DataDog Metric Query.
 *
 * This function generates a query name by formatting the given properties into
 * a string template, which includes the service name, resource name, environment,
 * metric type and metric unit. It is used to create descriptive and consistent names for monitors.
 *
 * @param {CreateMonitorExtendedProps} props - The properties used to generate the query name.
 * @returns {string} - The formatted query name.
 */
const createMetricQueryName = ({
  serviceName,
  resourceType,
  resourceName,
  environment,
  metricUnit,
  metricType,
}: CreateMonitorExtendedProps): string => {
  return `[${serviceName}] [${environment}] [${resourceType.toLowerCase()}] [${resourceName}] ${metricType} {{#is_alert}}{{{comparator}}} {{threshold}} ({{eval "round(value, 1)"}}) ${metricUnit} {{/is_alert}}{{#is_warning}}{{{comparator}}} {{warn_threshold}} ({{eval "round(value, 1)"}}) ${metricUnit} {{/is_warning}}`;
};

/**
 * Generates a notification message for DataDog Metric monitors based on various parameters.
 *
 * This function constructs a dynamic message for DataDog monitors, which is used to
 * alert users about different states of the monitor (warning, recovery, alert, alert recovery).
 * The message includes details about the resource being monitored, the metric name, and the
 * current value of the metric, along with the environment-specific notification targets.
 * The message is tailored based on whether the monitor's state is in warning, recovery, or alert.
 * Additionally, it provides the UTC timestamp of when the monitor was triggered.
 *
 * @param {CreateMonitorExtendedProps} props - Properties for creating the message.
 *
 * @returns The formatted monitor message, ready to be used in DataDog alerts.
 *
 * @throws If the notification targets for the given environment are not found.
 */
const getMetricMonitorMessage = ({
  environment,
  resourceName,
  resourceType,
  metricUnit,
  metricType,
}: CreateMonitorExtendedProps) => {
  const notificationTargets = DATADOG_NOTIFICATION_TARGETS[environment];
  if (!notificationTargets) {
    throw new Error(`Notification targets not found for the provided environment: ${environment}.`);
  }

  const criticalNotificationTargets = notificationTargets.critical?.join(",") || "";
  const warningNotificationTargets = notificationTargets.warning?.join(",") || "";

  const createMessageSection = (
    type: string,
    status: DatadogMonitorStatus,
    targets: string,
  ): string => {
    const threshold =
      status === MONITOR_STATUS_ALERT || status === MONITOR_STATUS_RECOVERY
        ? "{{threshold}}"
        : "{{warn_threshold}}";

    const note = generateMonitorNote(status);

    return `
  -------------------------------------------------
  ${type} *${status.toUpperCase()}*
  -------------------------------------------------
  
  ${targets}
  
  *DETAILS:*
  • 📊 *Metric:* ${metricType}
  • 🌐 *Resource:* ${resourceType} '${resourceName}'
  • 🛑 *Threshold:* ${threshold} ${metricUnit}
  • 🔢 *Current Value:* {{eval "round(value, 1)"}} ${metricUnit}
  
  ${note}
  `;
  };

  return `
  {{!-- Warning Section --}}
  {{#is_warning}}
  {{override_priority 'P2'}}
  ${createMessageSection(
    MONITOR_STATUS_WARNING_EMOJI,
    MONITOR_STATUS_WARNING,
    warningNotificationTargets,
  )}
  {{/is_warning}}
  
  {{!-- Warning Recovery Section --}}
  {{#is_warning_recovery}}
  ${createMessageSection(
    MONITOR_STATUS_RECOVERY_EMOJI,
    MONITOR_STATUS_RECOVERY,
    warningNotificationTargets,
  )}
  {{/is_warning_recovery}}
  
  {{!-- Alert Section --}}
  {{#is_alert}}
  {{override_priority 'P1'}}
  ${createMessageSection(
    MONITOR_STATUS_ALERT_EMOJI,
    MONITOR_STATUS_ALERT,
    criticalNotificationTargets,
  )}
  {{/is_alert}}
  
  {{!-- Alert Recovery Section --}}
  {{#is_alert_recovery}}
  ${createMessageSection(
    MONITOR_STATUS_RECOVERY_EMOJI,
    MONITOR_STATUS_RECOVERY,
    criticalNotificationTargets,
  )}
  {{/is_alert_recovery}}
  
  -------------------------------------------------
  🕒 *Triggered at (UTC):* {{last_triggered_at}}`.trim();
};

/**
 * Creates DataDog Metric monitors for various AWS resource types based on provided configurations.
 *
 * This function dynamically configures DataDog monitors for supported AWS resource types like Lambda, SQS, API Gateway,
 * and State Machine. It handles the selection of default monitors, monitor thresholds, query generation, and tag
 * creation based on the resource type. Default configurations are used if specific monitor arguments are not provided.
 * If monitor arguments are provided and enabled, the function merges them with the default configurations.
 *
 * @param resourceType - The type of AWS cloud resource for which to create the monitors, defined in `CloudResourceType`.
 * @param {CreateDatadogMonitorsProps} - Object containing properties required to create the monitors.
 *   This includes the environment, service name, resource name, and optional monitor configurations.
 *
 * @throws Error if an unsupported resource type is provided.
 *
 * The function iterates over the default monitors for the specified resource type and creates a DataDog monitor for each,
 * using a combination of default and provided configurations.
 */
export const createDatadogMetricMonitors = (
  resourceType: CloudResourceType,
  { environment, accountId, serviceName, resourceName, monitors = {} }: CreateDatadogMonitorsProps,
) => {
  const resolvedEnvName = resolveEnvironmentName(environment);
  const config = resourceTypeConfigurations[resourceType];

  if (!config) {
    throw new Error(`Unsupported for datadog monitoring resource type: ${resourceType}`);
  }

  const {
    defaultMonitors,
    getMonitorThresholdsByMetric,
    getMonitorQueryByMetric,
    getDefaultMonitorQueryTags,
    getMonitorUnitByMetric,
  } = config;

  defaultMonitors.forEach((metricType) => {
    const {
      enabled = true,
      monitorThresholds = getMonitorThresholdsByMetric(metricType),
      query = getMonitorQueryByMetric(
        metricType,
        monitorThresholds,
        getDefaultMonitorQueryTags(resolvedEnvName, resourceName),
      ),
      ...otherMonitorArgs
    } = monitors[metricType] || {};

    if (!enabled) {
      return;
    }

    const mergedMonitorArgs = {
      enabled,
      monitorThresholds,
      query,
      ...otherMonitorArgs,
    };

    createDatadogMetricMonitor({
      environment: resolvedEnvName,
      monitorArgs: mergedMonitorArgs,
      accountId,
      serviceName,
      resourceName,
      resourceType,
      metricUnit: getMonitorUnitByMetric(metricType),
      metricType,
    });
  });
};

/**
 * Creates DataDog Lambda metric monitors based on the provided properties.
 *
 * This function is a wrapper around createDatadogMetricMonitors, specifically tailored
 * for creating monitors related to AWS Lambda functions.
 *
 * @param {CreateDatadogMonitorsProps} props - Properties for creating the Lambda metric monitors.
 */
export const createDatadogLambdaMetricMonitors = (props: CreateDatadogMonitorsProps) => {
  createDatadogMetricMonitors(CLOUD_RESOURCE_TYPE_LAMBDA, props);
};

/**
 * Creates DataDog SQS metric monitors based on the provided properties.
 *
 * This function is a wrapper around createDatadogMetricMonitors, specifically tailored
 * for creating monitors related to Amazon SQS Dead Letter Queues (DLQ).
 *
 * @param {CreateDatadogMonitorsProps} props - Properties for creating the SQS metric monitors.
 */
export const createDatadogSQSMetricMonitors = (props: CreateDatadogMonitorsProps) => {
  createDatadogMetricMonitors(CLOUD_RESOURCE_TYPE_SQS_DLQ, props);
};

/**
 * Creates DataDog Step Functions metric monitors based on the provided properties.
 *
 * This function is a wrapper around createDatadogMetricMonitors, specifically tailored
 * for creating monitors related to AWS Step Functions.
 *
 * @param {CreateDatadogMonitorsProps} props - Properties for creating the Step Functions metric monitors.
 */
export const createDatadogStateMachineMetricMonitors = (props: CreateDatadogMonitorsProps) => {
  createDatadogMetricMonitors(CLOUD_RESOURCE_TYPE_STATE_MACHINE, props);
};

/**
 * Creates DataDog API Gateway metric monitors based on the provided properties.
 *
 * This function is a wrapper around createDatadogMetricMonitors, specifically tailored
 * for creating monitors related to Amazon API Gateway.
 *
 * @param {CreateDatadogMonitorsProps} props - Properties for creating the API Gateway metric monitors.
 */
export const createDatadogApiGatewayMetricMonitors = (props: CreateDatadogMonitorsProps) => {
  createDatadogMetricMonitors(CLOUD_RESOURCE_TYPE_API_GATEWAY, props);
};
