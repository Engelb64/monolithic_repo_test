import type aws from "@pulumi/aws";
import type pulumi from "@pulumi/pulumi";

import type { GenericMetricAlarmConfig, LogAlarmConfig } from "../alarms";
import type { CloudResourceConfig } from "../types";
import type { ExtendedLogWidgetArgs } from "../widgets";
import { createCloudDashboard } from "./dashboard";
import type { CloudDashboard, CloudDashboardProps } from "./types";

/**
 * `CloudDashboardBuilder` is a class that provides a methodical approach to construct a `CloudDashboardProps`
 * object by progressively adding cloud resources and alarms. Once fully configured, it can
 * be used to instantiate a CloudDashboard.
 *
 * @property {CloudDashboardProps} props - The internal `CloudDashboardProps` configuration.
 * @property {Function} addCloudResource - Adds a cloud resource to the dashboard properties.
 * @property {Function} addMetricAlarm - Appends a metric alarm to the dashboard properties.
 * @property {Function} addLogAlarm - Adds a log alarm based on log metric filters to the dashboard properties.
 * @property {Function} addLogInsights - Adds a log insights based on log queries to the dashboard properties.
 * @property {Function} addAlarmActions - Adds the list of general actions (for all the alarms) to execute when alarms transition into an ALARM state.
 * @property {Function} build - Finalizes the configuration and creates the CloudDashboard.
 */
export class CloudDashboardBuilder {
  private props: CloudDashboardProps;

  constructor(
    name: string,
    region: aws.Region,
    accountId: string,
    serviceName: string,
    env: string,
  ) {
    this.props = {
      name,
      region,
      accountId,
      serviceName,
      env,
      resources: [],
      metricAlarms: [],
      logAlarms: [],
      logInsights: [],
      alarmActions: [],
    };
  }

  /**
   * Adds a cloud resource (e.g., Lambda, SQS, etc.) configuration to the monitoring.
   *
   * @param {CloudResourceConfig} resource - The cloud resource configuration.
   */
  addCloudResource(resource: CloudResourceConfig) {
    this.props.resources.push(resource);
  }

  /**
   * Appends an metric alarm configuration for metrics other than on the dashboard.
   *
   * @param {GenericMetricAlarmConfig} alarm - The metric alarm configuration.
   */
  addMetricAlarm(alarm: GenericMetricAlarmConfig) {
    // @ts-expect-error TS2532
    this.props.metricAlarms.push(alarm);
  }

  /**
   * Adds a log alarm based on log metric filters to the dashboard properties.
   *
   * @param {LogAlarmConfig} alarm - The log alarm configuration.
   */
  addLogAlarm(alarm: LogAlarmConfig) {
    // @ts-expect-error TS2532
    this.props.logAlarms.push(alarm);
  }

  /**
   *  Adds a log insights based on log queries to the dashboard properties.
   *
   * @param {ExtendedLogWidgetArgs} insights - The log insights configuration.
   */
  addLogInsights(insights: ExtendedLogWidgetArgs) {
    // @ts-expect-error TS2532
    this.props.logInsights.push(insights);
  }

  /**
   *  Adds the list of general actions (for all the alarms) to execute when alarms transition into an ALARM state from any other state. Each action is specified as an Amazon Resource Name (ARN).
   *
   * @param {ExtendedLogWidgetArgs} insights - The log insights configuration.
   */
  addAlarmActions(...actions: pulumi.Input<string>[]) {
    // @ts-expect-error TS2488
    this.props.alarmActions = [...this.props.alarmActions, ...actions];
  }

  /**
   * Finalizes the configuration and creates the CloudDashboard.
   *
   * @returns {CloudDashboard} - The created `CloudDashboard`.
   */
  build(): CloudDashboard {
    return createCloudDashboard(this.props);
  }
}
