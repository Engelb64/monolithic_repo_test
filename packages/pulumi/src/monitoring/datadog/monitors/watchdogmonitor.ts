import * as datadog from "@pulumi/datadog";

import { resolveEnvironmentName } from "../../../shared";
import {
  DATADOG_WATCHDOG_METRIC_TYPE_APM_ANOMALY,
  DATADOG_WATCHDOG_METRIC_TYPE_INFRASTRUCTURE_ANOMALY,
  DATADOG_WATCHDOG_METRIC_TYPE_LOGS_ANOMALY,
  getWatchdogMonitorQueryByMetric,
  type DatadogWatchdogMetricType,
} from "./metrics";
import {
  DATADOG_NOTIFICATION_TARGETS,
  DEFAULT_WATCHDOG_MONITOR_PROPS,
  MONITOR_STATUS_ALERT,
  MONITOR_STATUS_ALERT_EMOJI,
  MONITOR_STATUS_ESCALATION_ALERT,
  MONITOR_STATUS_RECOVERY,
  MONITOR_STATUS_RECOVERY_EMOJI,
  MONITOR_STATUS_WARNING_EMOJI,
  MONITOR_TYPE_EVENT_V2_ALERT,
  type CreateMonitorProps,
  type DatadogMonitorStatus,
} from "./types";
import { generateMonitorNote, getDatadogMonitorTags } from "./utils";

const ALL_SERVICES = "ALL SERVICES";

/**
 * Constructs a formatted name for a DataDog Watchdog Query.
 *
 * This function generates a query name by formatting the given properties into
 * a string template, which includes the service name, resource name, environment,
 * metric type and metric unit. It is used to create descriptive and consistent names for monitors.
 *
 * @param {CreateWatchdogMonitorProps} props - The properties used to generate the query name.
 * @returns {string} - The formatted query name.
 */
const createDatadogWatchdogQueryName = ({
  environment,
  metricType,
  serviceName = ALL_SERVICES,
}: CreateMonitorProps): string => {
  return `[WATCHDOG] [${serviceName}] [${environment}] ${metricType.toLowerCase()} detected`;
};

/**
 * Generates a notification message for DataDog watchdog monitors based on various parameters.
 *
 * This function constructs a dynamic message for DataDog monitors, which is used to
 * alert users about different anomalies in logs, APM or infrastructure.
 *
 * @param {CreateMonitorProps} props - Properties for creating the message.
 *
 * @returns The formatted monitor message, ready to be used in DataDog alerts.
 *
 * @throws If the notification targets for the given environment are not found.
 */
const getDatadogWatchdogMessage = ({ environment, metricType }: CreateMonitorProps) => {
  const notificationTargets = DATADOG_NOTIFICATION_TARGETS[environment];
  if (!notificationTargets) {
    throw new Error(`Notification targets not found for the provided environment: ${environment}.`);
  }

  const criticalNotificationTargets = notificationTargets.critical?.join(",") || "";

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
  • 📝 *Story Key:* {{story_key}}
  • 📡 *Service:* {{service}}
  • 📁 *Log Source:* {{log_source}}
  
  ${note}
  `;
  };

  return `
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
  
  {{!-- Renotification Section --}}
  {{#is_renotify}}
  {{override_priority 'P1'}}
  ${createMessageSection(
    MONITOR_STATUS_WARNING_EMOJI,
    MONITOR_STATUS_ESCALATION_ALERT,
    criticalNotificationTargets,
  )}
  
  -------------------------------------------------
  🕒 *First triggered at (UTC):* {{first_triggered_at}}
  {{/is_renotify}}
  
  -------------------------------------------------
  🕒 *Triggered at (UTC):* {{last_triggered_at}}`.trim();
};

/**
 * Creates a DataDog Watchdog Monitor with specified properties and default configurations.
 *
 * This function creates a DataDog Watchdog Monitor using the provided properties,
 * including environment, account ID, monitor arguments, and metric type. It constructs
 * a monitor name based on the metric type, validates the required parameters, and merges
 * them with default configurations to create the monitor.
 *
 * @param {CreateMonitorProps} props - Properties for creating the monitor.
 * @throws {Error} Throws an error if required parameters are missing.
 */
export const createDatadogWatchdogMonitor = (props: CreateMonitorProps) => {
  const {
    environment,
    accountId,
    monitorArgs: { query },
    metricType,
    serviceName,
  } = props;

  const monitorName = `${metricType.toLowerCase()} ${serviceName} ${environment} monitor`;

  if (!query) {
    throw new Error(`Query not provided for the monitor: ${monitorName}.`);
  }

  if (!query) {
    throw new Error(`Query not provided for the monitor: ${monitorName}.`);
  }

  const message = getDatadogWatchdogMessage(props);

  const mergedProps: datadog.MonitorArgs = {
    ...DEFAULT_WATCHDOG_MONITOR_PROPS,
    type: MONITOR_TYPE_EVENT_V2_ALERT,
    name: createDatadogWatchdogQueryName(props),
    query,
    message,
    escalationMessage: message,
    tags: getDatadogMonitorTags(environment, accountId),
  };

  new datadog.Monitor(monitorName, mergedProps);
};

/**
 * Creates a DataDog Anomaly Monitor for the specified account, environment, and metric type.
 *
 * This function creates a DataDog Anomaly Monitor based on the provided parameters.
 * It resolves the environment name, retrieves the corresponding watchdog monitor query,
 * and creates a DataDog Watchdog Monitor with the specified metric type and the resolved query.
 *
 * @param {string} accountId - The ID of the DataDog account.
 * @param {string} environment - The environment name.
 * @param {DatadogWatchdogMetricType} metricType - The type of DataDog anomaly metric.
 */
const createDatadogAnomalyMonitor = (
  accountId: string,
  environment: string,
  metricType: DatadogWatchdogMetricType,
) => {
  const resolvedEnvName = resolveEnvironmentName(environment);

  createDatadogWatchdogMonitor({
    accountId,
    environment: resolvedEnvName,
    serviceName: ALL_SERVICES,
    metricType,
    monitorArgs: {
      enabled: true,
      query: getWatchdogMonitorQueryByMetric(resolvedEnvName, metricType),
    },
  });
};

/**
 * Creates a DataDog Logs Anomaly Monitor for the specified account and environment.
 *
 * @param {string} accountId - The ID of the DataDog account.
 * @param {string} environment - The environment name.
 */
export const createDatadogLogsAnomalyMonitor = (accountId: string, environment: string) => {
  createDatadogAnomalyMonitor(accountId, environment, DATADOG_WATCHDOG_METRIC_TYPE_LOGS_ANOMALY);
};

/**
 * Creates a DataDog APM Anomaly Monitor for the specified account and environment.
 *
 * @param {string} accountId - The ID of the DataDog account.
 * @param {string} environment - The environment name.
 */
export const createDatadogAPMAnomalyMonitor = (accountId: string, environment: string) => {
  createDatadogAnomalyMonitor(accountId, environment, DATADOG_WATCHDOG_METRIC_TYPE_APM_ANOMALY);
};

/**
 * Creates a DataDog Infrastructure Anomaly Monitor for the specified account and environment.
 *
 * @param {string} accountId - The ID of the DataDog account.
 * @param {string} environment - The environment name.
 */
export const createDatadogInfrastructureAnomalyMonitor = (
  accountId: string,
  environment: string,
) => {
  createDatadogAnomalyMonitor(
    accountId,
    environment,
    DATADOG_WATCHDOG_METRIC_TYPE_INFRASTRUCTURE_ANOMALY,
  );
};
