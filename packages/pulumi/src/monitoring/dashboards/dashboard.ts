import type * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx/classic";

import {
  createGenericMetricAlarm,
  createLogFilterAlarm,
  getAlarmARNs,
  mergeAlarmActions,
} from "../alarms";
import {
  CLOUD_RESOURCE_TYPE_ALARMS,
  CLOUD_RESOURCE_TYPE_DYNAMODB,
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CLOUD_RESOURCE_TYPE_LOGS_INSIGHTS,
  CLOUD_RESOURCE_TYPE_SNS,
  CLOUD_RESOURCE_TYPE_SQS,
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS,
  type CloudResourceConfig,
  type CloudResourceGroup,
  type CloudResourceType,
  type ResourceWidgets,
} from "../types";
import {
  generateAlarmWidget,
  generateDynamodbWidgets,
  generateLambdaWidgets,
  generateLogWidget,
  generateSfnWidgets,
  generateSqsWidgets,
  generateTextWidget,
} from "../widgets";
import { generateSnsWidgets } from "../widgets/sns";
import type { CloudDashboard, CloudDashboardProps } from "./types";
import {
  buildDashboardArn,
  buildDashboardUrl,
  generateCloudResourceLinkMarkdown,
  generateSectionHeaderMarkdown,
} from "./utils";

/**
 * The `DASHBOARD_LAYOUT` array is used to define the order of the resources on the dashboard.
 */
const DASHBOARD_LAYOUT: string[] = [
  CLOUD_RESOURCE_TYPE_ALARMS,
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CLOUD_RESOURCE_TYPE_SQS,
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  CLOUD_RESOURCE_TYPE_SNS,
  CLOUD_RESOURCE_TYPE_DYNAMODB,
  CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS,
];

export const ALARM_WIDGET_LOG_FILTERS_NAME = "Log Filters";
export const ALARM_WIDGET_OTHER_METRICS_NAME = "Other";

/**
 * Creates a CloudWatch Dashboard using the provided configuration.
 *
 * The `createCloudDashboard` function is designed to offer a comprehensive approach to creating
 * a CloudWatch Dashboard tailored to your specified resources and alarms.
 *
 * Here's what the function does, step-by-step:
 * 1. Organizes cloud resources by type using the `organizeResourcesByType` helper function.
 * 2. Generates widgets and alarms for each of these organized resource groups.
 * 3. For any additional metric alarms not directly associated with the displayed resources,
 *    it creates and accumulates these alarms.
 * 4. Similarly, it creates alarms associated with log metric filters, if provided.
 * 5. If there are any generated or provided alarms, an alarm widget is created and placed
 *    at the beginning of the dashboard, ensuring immediate visibility.
 * 6. Finally, it creates and returns the CloudWatch Dashboard with the assembled widgets
 *    and alarms based on the provided region and name.
 *
 * @param {CloudDashboardProps} props - The properties required to create a CloudDashboard.
 * @returns {CloudDashboard} - The created CloudDashboard.
 */
export const createCloudDashboard = ({
  name,
  serviceName,
  region,
  accountId,
  env,
  resources = [],
  metricAlarms = [],
  logAlarms = [],
  logInsights = [],
  alarmActions = [],
}: CloudDashboardProps): CloudDashboard => {
  if (resources.length === 0) {
    throw new Error('The "resources" property must be provided and cannot be an empty array.');
  }

  if (alarmActions.length > 0) {
    resources.forEach((resource) => {
      const { metrics = [] } = resource;

      metrics.forEach((config) => {
        config.alarmConfig && mergeAlarmActions(config.alarmConfig, alarmActions);
      });
    });

    metricAlarms.forEach((alarmConfig) => {
      mergeAlarmActions(alarmConfig, alarmActions);
    });

    logAlarms.forEach((logAlarm) => {
      mergeAlarmActions(logAlarm.alarmConfig, alarmActions);
    });
  }

  const shortName = `${serviceName}-${name}`;
  const fullName = `${shortName}_${env}`;

  // Organize resources by their type and ensure they are ordered appropriately.
  const resourceGroups = organizeResourcesByType(resources);
  const widgets: awsx.cloudwatch.Widget[] = [];
  const alarmWidgets: awsx.cloudwatch.Widget[] = [];

  // Create widgets and alarms for every cloud resource group
  const groupAlarmWidgets = resourceGroups.flatMap((resourceGroup) => {
    const { widgets: groupWidgets, alarms: groupAlarms } = generateWidgetsAndAlarmsForGroup(
      resourceGroup,
      region,
      accountId,
    );

    widgets.push(...groupWidgets);

    if (groupAlarms?.length) {
      const alarmARNs = getAlarmARNs(groupAlarms);
      return generateAlarmWidget({ title: resourceGroup.resourceType, alarms: alarmARNs });
    }
    return [];
  });

  alarmWidgets.push(...groupAlarmWidgets);

  // Create additional alarms widgets for the metrics other than on the dashboard
  if (metricAlarms.length > 0) {
    const widgetConfig: awsx.cloudwatch.AlarmWidgetArgs = {
      title: ALARM_WIDGET_OTHER_METRICS_NAME,
      alarms: metricAlarms.map((alarmConfig) => createGenericMetricAlarm(alarmConfig).arn),
    };
    alarmWidgets.push(generateAlarmWidget(widgetConfig));
  }

  // Create alarms widget for the metric filters on the log groups
  if (logAlarms.length > 0) {
    const widgetConfig: awsx.cloudwatch.AlarmWidgetArgs = {
      title: ALARM_WIDGET_LOG_FILTERS_NAME,
      alarms: logAlarms.map((alarmConfig) => createLogFilterAlarm(alarmConfig).arn),
      height: 6,
    };

    alarmWidgets.push(generateAlarmWidget(widgetConfig));
  }

  // Create log widget for the log insights queries
  if (logInsights.length > 0) {
    const resourceTypeWidget = generateTextWidget({
      markdown: generateSectionHeaderMarkdown(CLOUD_RESOURCE_TYPE_LOGS_INSIGHTS),
    });
    const logWidgets = logInsights.map((config) => generateLogWidget(config));
    widgets.unshift(resourceTypeWidget, ...logWidgets);
  }

  // Generate the section header for the alarms
  if (alarmWidgets.length > 0) {
    const resourceTypeWidget = generateTextWidget({
      markdown: generateSectionHeaderMarkdown(CLOUD_RESOURCE_TYPE_ALARMS),
    });
    widgets.unshift(resourceTypeWidget, ...alarmWidgets);
  }

  const dashboard = new awsx.cloudwatch.Dashboard(`${shortName}-dashboard`, {
    name: fullName,
    region,
    widgets,
  });
  const arn = buildDashboardArn(region, accountId, fullName);
  const url = buildDashboardUrl(region, fullName);

  return { dashboard, name, fullName, shortName, serviceName, env, arn, url };
};

/**
 * Generates CloudWatch widgets and alarms for a given cloud resource group.
 *
 * @param {CloudResourceGroup} resourceGroup - The resource group configuration.
 * @param {string} region - The AWS region.
 * @param {string} accountId - The AWS account id.
 * @returns { ResourceWidgets } - An object containing the generated metric widgets and potentially alarms.
 */
function generateWidgetsAndAlarmsForGroup(
  resourceGroup: CloudResourceGroup,
  region: string,
  accountId: string,
): ResourceWidgets {
  const widgets: awsx.cloudwatch.Widget[] = [];
  const alarms: aws.cloudwatch.MetricAlarm[] = [];

  // Generate the section header for the resource type
  const resourceTypeWidget = generateTextWidget({
    markdown: generateSectionHeaderMarkdown(resourceGroup.resourceType),
  });
  widgets.push(resourceTypeWidget);

  resourceGroup.resources.forEach((resource) => {
    const { widgets: resourceWidgets, alarms: resourceAlarms } =
      generateWidgetsAndAlarmsForResource(resource, region, accountId);

    widgets.push(...resourceWidgets);
    // @ts-expect-error TS2488
    alarms.push(...resourceAlarms);
  });

  return { widgets, alarms };
}

/**
 * Generates widgets and potentially alarms for a specific cloud resource.
 *
 * @param {CloudResourceConfig} resource - The cloud resource to generate widgets and alarms for.
 * @param {string} region - The AWS region.
 * @param {string} accountId - The AWS account id.
 * @returns { ResourceWidgets } - An object containing the generated metric widgets and potentially alarms.
 */
function generateWidgetsAndAlarmsForResource(
  resource: CloudResourceConfig,
  region: string,
  accountId: string,
): ResourceWidgets {
  const { resourceName, resourceType } = resource;

  // Generate the header for specific resource name
  const resourceNameWidget = generateTextWidget({
    markdown: generateCloudResourceLinkMarkdown(resourceName, resourceType, region, accountId),
    height: 2,
  });

  const { widgets, alarms } = createResourceMetricWidgets(resource);
  widgets.unshift(resourceNameWidget);

  return { widgets, alarms };
}

/**
 * Organizes the resources by the type and the order in dashboard.
 *
 * @param {CloudResourceConfig[]} resources - The resources to be organized.
 * @returns {OrganizedResourceGroup[]} The organized resources.
 */
function organizeResourcesByType(resources: CloudResourceConfig[]): CloudResourceGroup[] {
  const groupedResources = new Map<CloudResourceType, CloudResourceConfig[]>();

  resources.forEach((resource) => {
    if (!groupedResources[resource.resourceType]) {
      groupedResources[resource.resourceType] = [];
    }
    groupedResources[resource.resourceType].push(resource);
  });

  // Sort groups based on predefined order
  const organizedResources: CloudResourceGroup[] = DASHBOARD_LAYOUT.map((type) => {
    return {
      resourceType: type as CloudResourceType,
      resources: groupedResources[type] || [],
    };
  }).filter((group) => group.resources.length > 0);

  return organizedResources;
}

/**
 * Creates the widgets for the resource metrics.
 *
 * @param {CloudResourceConfig} resource - The resource for which to create the widgets.
 * @returns {ResourceWidgets} The created widget and alarms for the resource' metrics.
 */
function createResourceMetricWidgets(resource: CloudResourceConfig): ResourceWidgets {
  const { resourceType } = resource;

  switch (resourceType) {
    case CLOUD_RESOURCE_TYPE_LAMBDA:
      return generateLambdaWidgets(resource);
    case CLOUD_RESOURCE_TYPE_SQS:
    case CLOUD_RESOURCE_TYPE_SQS_DLQ:
      return generateSqsWidgets(resource);
    case CLOUD_RESOURCE_TYPE_DYNAMODB:
      return generateDynamodbWidgets(resource);
    case CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS:
      return generateSfnWidgets(resource);
    case CLOUD_RESOURCE_TYPE_SNS:
      return generateSnsWidgets(resource);
    default:
      throw new Error(`Unsupported resource type: ${resourceType}`);
  }
}
