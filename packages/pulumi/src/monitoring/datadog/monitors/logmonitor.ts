import * as datadog from "@pulumi/datadog";

import { type EnvironmentName } from "../../../shared";
import {
  DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS,
  getLogsMonitorQueryByMetric,
  getLogsMonitorThresholdsByMetric,
} from "./metrics/log";
import {
  DATADOG_NOTIFICATION_TARGETS,
  DEFAULT_LOGS_MONITOR_PROPS,
  MONITOR_STATUS_ALERT,
  MONITOR_STATUS_ALERT_EMOJI,
  MONITOR_STATUS_RECOVERY,
  MONITOR_STATUS_RECOVERY_EMOJI,
  MONITOR_STATUS_WARNING,
  MONITOR_STATUS_WARNING_EMOJI,
  MONITOR_TYPE_LOG_ALERT,
  type CreateMonitorProps,
  type DatadogMonitorStatus,
} from "./types";
import { generateMonitorNote, getDatadogMonitorTags } from "./utils";

/**
 * Constructs a formatted name for a DataDog Logs Query.
 *
 * This function generates a query name by formatting the given properties into
 * a string template, which includes the service name, environment and
 * metric type. It is used to create descriptive and consistent names for monitors.
 *
 * @param {CreateMonitorProps} props - The properties used to generate the query name.
 * @returns {string} - The formatted query name.
 */
const createDatadogLogsQueryName = ({
  environment,
  metricType,
  serviceName,
}: CreateMonitorProps): string => {
  return `[${serviceName}] [${environment}] ${metricType} {{#is_alert}}{{{comparator}}} {{threshold}} ({{eval "round(value, 1)"}}) {{/is_alert}}{{#is_warning}}{{{comparator}}} {{warn_threshold}} ({{eval "round(value, 1)"}}) {{/is_warning}}`;
};

/**
 * Generates a notification message for DataDog Logs monitors based on various parameters.
 *
 * This function constructs a dynamic message for DataDog monitors, which is used to
 * alert users about different states of the monitor (warning, recovery, alert, alert recovery).
 * The message includes details about the resource being monitored, the metric type, and the
 * current value of the metric, along with the environment-specific notification targets.
 * The message is tailored based on whether the monitor's state is in warning, recovery, or alert.
 * Additionally, it provides the UTC timestamp of when the monitor was triggered.
 *
 * @param {CreateMonitorProps} props - Properties for creating the message.
 *
 * @returns {string} The formatted monitor message, ready to be used in DataDog alerts.
 *
 * @throws {Error} Thrown if the notification targets for the given environment are not found.
 */
const getLogsMonitorMessage = ({ environment, metricType, serviceName }: CreateMonitorProps) => {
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
    const note = generateMonitorNote(status);

    return `
-------------------------------------------------
${type} *${status.toUpperCase()}*
-------------------------------------------------

${targets}

*DETAILS:*
• 📊 *Metric:* ${metricType}
• 📡 *Service:* ${serviceName}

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
 * Creates a DataDog Logs Monitor with specified properties and default configurations.
 *
 * This function creates a DataDog Logs Monitor using the provided properties,
 * including environment, account ID, monitor arguments,
 * and metric type. It constructs a monitor name based on the resource name
 * and metric type, validates the required parameters, and merges them with
 * default configurations to create the monitor.
 *
 * @param {CreateMonitorProps} props - Properties for creating the monitor.
 * @throws {Error} Throws an error if required parameters are missing.
 */
export const createDatadogLogsMonitor = (props: CreateMonitorProps) => {
  const {
    environment,
    accountId,
    serviceName,
    monitorArgs: { query, monitorThresholds, tags },
    metricType,
  } = props;

  const monitorName = `${metricType.toLowerCase()} ${serviceName} ${environment} monitor`;

  if (!query) {
    throw new Error(`Query not provided for the monitor: ${monitorName}.`);
  }

  if (!monitorThresholds) {
    throw new Error(`Monitor thresholds not provided for the monitor: ${monitorName}.`);
  }

  const mergedProps: datadog.MonitorArgs = {
    ...DEFAULT_LOGS_MONITOR_PROPS,
    type: MONITOR_TYPE_LOG_ALERT,
    name: createDatadogLogsQueryName(props),
    message: getLogsMonitorMessage(props),
    tags: getDatadogMonitorTags(environment, accountId, tags),
    query,
    monitorThresholds,
  };

  new datadog.Monitor(monitorName, mergedProps);
};

/**
 * Specifies properties for creating a DataDog Logs Monitor.
 */
export type CreateLogsMonitorProps = {
  accountId: string;
  environment: EnvironmentName;
  serviceName: string;
  searchQuery?: string;
};

/**
 * Creates a DataDog Logs Monitor to specifically monitor log errors.
 *
 * @param {CreateLogsMonitorProps} props - Properties for creating the monitor.
 * @throws {Error} Throws an error if required parameters are missing.
 */
export const createDatadogLogErrorsMonitor = ({
  accountId,
  environment,
  serviceName,
  searchQuery,
}: CreateLogsMonitorProps) => {
  const monitorThresholds = getLogsMonitorThresholdsByMetric(DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS);
  const query = getLogsMonitorQueryByMetric(
    DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS,
    monitorThresholds,
    searchQuery,
  );

  createDatadogLogsMonitor({
    accountId,
    serviceName,
    environment,
    metricType: DATADOG_LOGS_METRIC_TYPE_LOG_ERRORS,
    monitorArgs: {
      enabled: true,
      query,
      monitorThresholds,
    },
  });
};
