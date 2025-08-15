import * as pulumi from "@pulumi/pulumi";

import { createDatadogLogsAnomalyMonitor, createServicesOverviewDashboard } from "@core/pulumi";

const cfg = new pulumi.Config();
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;

if (environment === "prod") {
  // Deploy the Services Overview Dashboard in DataDog only in the production environment.
  // This decision is made to avoid creating duplicate resources across different environments.
  // The dashboard is designed to cover all the environments by utilizing variables within the dashboard configuration.
  // This ensures a comprehensive view of Center AWS Services across various environments and accounts,
  // while maintaining a single, centralized dashboard in the production environment.
  // The configuration for this dashboard is loaded from a predefined JSON structure,
  // and it is deployed to DataDog using the createServicesOverviewDashboard function.
  createServicesOverviewDashboard(serviceName, environment);

  // This function creates a DataDog Logs Anomaly Monitor specifically designed for monitoring production services.
  createDatadogLogsAnomalyMonitor(accountId, environment);
}
