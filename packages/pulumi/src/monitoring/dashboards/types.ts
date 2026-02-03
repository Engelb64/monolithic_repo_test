import type aws from "@pulumi/aws";
import type awsx from "@pulumi/awsx/classic";
import type pulumi from "@pulumi/pulumi";

import type { GenericMetricAlarmConfig, LogAlarmConfig } from "../alarms";
import type { CloudResourceConfig } from "../types";
import type { ExtendedLogWidgetArgs } from "../widgets";

/**
 * Type for a CloudDashboard.
 *
 * @property {awsx.cloudwatch.Dashboard} dashboard - The CloudWatch dashboard.
 * @property {string} name - The name of the CloudWatch dashboard (ex. BulkActions)
 * @property {string} fullName - The full name of the dashboard (ex. expenses-BulkActions_prod)
 * @property {string} shortName - The short name of the lambda (ex. expenses-BulkActions)
 * @property {string} serviceName - The name of the service (ex. expenses)
 * @property {string} env - The environment (ex. prod)
 * @property {string} arn - The ARN of the CloudWatch dashboard.
 * @property {string} url - The URL of the CloudWatch dashboard.
 */
export type CloudDashboard = {
  arn: string;
  dashboard: awsx.cloudwatch.Dashboard;
  env: string;
  fullName: string;
  name: string;
  serviceName: string;
  shortName: string;
  url: string;
};

/**
 * The `CloudDashboardProps` type defines the properties of a CloudDashboard instance.
 *
 * @property {string} name - The name of the CloudWatch dashboard (ex. BulkActions) (Required)
 * @property {aws.Region} region - The AWS region where resources are deployed. (Required)
 * @property {string} accountId - The AWS account id where resources are deployed. (Required)
 * @property {string} serviceName - The name of the service (ex. expenses) (Required)
 * @property {string} env - The environment for the CloudWatch dashboard (ex. prod) (Required)
 * @property {CloudResourceConfig[]} resources - The resources to be monitored on the dashboard. (Required)
 * @property {GenericMetricAlarmConfig[]} [metricAlarms] - Additional alarm configurations for the metrics not inlcuded in the dashboard. (Optional)
 * @property {LogAlarmConfig[]} [logAlarms] - Alarms based on log metric filters. (Optional)
 * @property {ExtendedLogWidgetArgs[]} [logInsights] - Log insights based on log queries. (Optional)
 * @property {pulumi.Input<string>[]} [alarmActions] - The list of general actions (for all the alarms) to execute when alarms transition into an ALARM state from any other state. Each action is specified as an Amazon Resource Name (ARN). (Optional)
 */
export type CloudDashboardProps = {
  accountId: string;
  env: string;
  name: string;
  region: aws.Region;
  resources: CloudResourceConfig[];
  serviceName: string;
  alarmActions?: pulumi.Input<string>[];
  logAlarms?: LogAlarmConfig[];
  logInsights?: ExtendedLogWidgetArgs[];
  metricAlarms?: GenericMetricAlarmConfig[];
};
