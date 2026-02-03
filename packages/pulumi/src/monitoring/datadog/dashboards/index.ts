import * as datadog from "@pulumi/datadog";

import { resolveEnvironmentName, type EnvironmentName } from "../../../shared";
import servicesOverviewDashboardJson from "./templates/servicesoverview.json";

export const SERVICES_OVERVIEW_DASHBOARD_NAME = "CENTER AWS SERVICES";

/**
 * Type definition for properties required to create a dashboard in DataDog.
 *
 * This type outlines the essential information needed to configure a dashboard in DataDog,
 * focusing on the specific environment, the name of the dashboard, and the dashboard configuration.
 *
 * Properties:
 * - `environment`: The deployment environment where the monitor will be used (e.g., 'production', 'staging').
 *   This helps in contextualizing the monitor within the specific environment.
 * - `serviceName`: The name of the service to which the monitored resource belongs.
 * - `dashboardName`: The name of the dashboard. This is a string that uniquely identifies the dashboard
 *   within the DataDog environment. It can be used for referencing and managing the dashboard.
 * - `dashboard`: A string representation of the dashboard configuration. This could include
 *   the layout, widgets, queries, and other settings that define how the dashboard will be displayed
 *   and what data it will present.
 */
export type CreateDashboardFromJsonProps = {
  dashboard: string;
  dashboardName: string;
  environment: EnvironmentName;
  serviceName: string;
};

/**
 * Creates a DataDog dashboard from a JSON configuration.
 *
 * This function takes a set of properties as defined by `CreateDashboardFromJsonProps`
 * and uses them to create a new dashboard in DataDog. It leverages the DataDog SDK to
 * instantiate a `DashboardJson` object, which represents a dashboard configuration in DataDog.
 *
 * @param {CreateDashboardFromJsonProps} props - Properties for creating the dashboard.
 */
export const createDatadogDashboardFromJson = ({
  environment,
  serviceName,
  dashboardName,
  dashboard,
}: CreateDashboardFromJsonProps) => {
  const name = `${serviceName} ${dashboardName} ${environment} dashboard`;

  new datadog.DashboardJson(name, { dashboard });
};

/**
 * Creates a DataDog dashboard for providing an overview of Center AWS Services.
 *
 * This function prepares and deploys a specialized dashboard in DataDog designed to offer a comprehensive
 * overview of Center AWS Services. It is specifically tailored for monitoring across all environments and accounts.
 * The function takes two parameters: `serviceName` and `environment`, which are used to customize the dashboard.
 *
 * - `serviceName`: The name of the service.
 * - `environment`: The deployment environment (e.g., 'prod', 'stage').
 *
 * The dashboard is created by loading a predefined JSON configuration (`servicesOverviewDashboardJson`), which
 * is then stringified and passed to the `createDatadogDashboardFromJson` function. The `resolveEnvironmentName` function
 * is used to standardize the environment name before passing it to the dashboard creation function.
 */
export const createServicesOverviewDashboard = (serviceName: string, environment: string) => {
  const dashboardJsonString = JSON.stringify(servicesOverviewDashboardJson);
  const resolvedEnvName = resolveEnvironmentName(environment);

  createDatadogDashboardFromJson({
    serviceName,
    environment: resolvedEnvName,
    dashboardName: SERVICES_OVERVIEW_DASHBOARD_NAME,
    dashboard: dashboardJsonString,
  });
};
