import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { POLICY_EFFECT_ALLOW } from "../iam";
import {
  CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS,
  createDatadogStateMachineMetricMonitors,
  type CloudDashboardBuilder,
  type DatadogMonitorArgs,
  type LogAlarmConfig,
  type LogAlarmWithOptLogGroupConfig,
  type MetricConfig,
} from "../monitoring";
import {
  AWS_API_VERSION,
  resolveEnvironmentName,
  type AttachFunc,
  type AttachmentFunc,
} from "../shared";

export const STEP_FUNCTION_TYPE_STANDARD = "STANDARD";
export const STEP_FUNCTION_TYPE_EXPRESS = "EXPRESS";

export type StepFunctionType =
  | typeof STEP_FUNCTION_TYPE_STANDARD
  | typeof STEP_FUNCTION_TYPE_EXPRESS;

export const STEP_FUNCTION_LOG_LEVEL_ALL = "ALL";
export const STEP_FUNCTION_LOG_LEVEL_ERROR = "ERROR";
export const STEP_FUNCTION_LOG_LEVEL_FATAL = "FATAL";
export const STEP_FUNCTION_LOG_LEVEL_OFF = "OFF";

export type StepFunctionLogLevel =
  | typeof STEP_FUNCTION_LOG_LEVEL_ALL
  | typeof STEP_FUNCTION_LOG_LEVEL_ERROR
  | typeof STEP_FUNCTION_LOG_LEVEL_FATAL
  | typeof STEP_FUNCTION_LOG_LEVEL_OFF;

/**
 * Type for the properties required to create a State Machine.
 * @property {string} name - The name of the state machine (ex. bulkActionStateMachine) Required.
 * @property {string} environment - The environment (ex. prod) Required.
 * @property {string} region - The AWS region. Required.
 * @property {string} accountId - The AWS account ID. Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {{}} definition - The definition of the state machine. Required.
 * @property {StepFunctionType} type - The type of the state machine. Optional.
 * @property {{ level?: StepFunctionLogLevel; includeExecutionData?: boolean; }} logging - The logging configuration. Optional.
 * @property {CloudDashboardBuilder} cloudDashboardBuilder - The CloudDashboardBuilder instance to add State Machine to CloudDasboard. Optional.
 * @property {DatadogMonitorArgs} datadogMonitors - The configuration for specific Lambda monitor types, such as its query, thresholds, and additional arguments. Optional.
 * @property {MetricConfig[]} metrics - Custom monitoring metrics configurations. Optional.
 * @property {LogAlarmWithOptLogGroupConfig[]} logAlarms - Alarms based on log metric filters. Optional.
 */
export type StateMachineProps = {
  accountId: string;
  definition: Record<string, any>;
  environment: string;
  name: string;
  region: string;
  serviceName: string;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  datadogMonitors?: DatadogMonitorArgs;
  logAlarms?: LogAlarmWithOptLogGroupConfig[];
  logging?: {
    includeExecutionData?: boolean;
    level?: StepFunctionLogLevel;
  };
  metrics?: MetricConfig[];
  type?: StepFunctionType;
};

/**
 * Type for the properties of a cloud State Machine.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} fullName - The full name of the state machine (ex. expenses-bulkActionStateMachine_prod) Required.
 * @property {string} shortName - The short name of the state machine (ex. expenses-bulkActionStateMachine) Required.
 * @property {string} environment - The environment (ex. prod) Required.
 * @property {aws.sfn.StateMachine} stateMachine - The State Machine. Required.
 * @property {AttachFunc<CloudStateMachine>} attach - The attach function. Required.
 * @property {aws.iam.Role} role - The IAM role. Required.
 * @property {string} arn - The ARN of the state machine. Required.
 */
export type CloudStateMachine = {
  arn: string;
  attach: AttachFunc<CloudStateMachine>;
  environment: string;
  fullName: string;
  role: aws.iam.Role;
  serviceName: string;
  shortName: string;
  stateMachine: aws.sfn.StateMachine;
};

export const createCloudStateMachine = (props: StateMachineProps): CloudStateMachine => {
  const {
    name,
    environment,
    region,
    accountId,
    serviceName,
    definition,
    cloudDashboardBuilder,
    datadogMonitors,
    metrics,
    logAlarms,
    type = STEP_FUNCTION_TYPE_STANDARD,
    logging = { level: STEP_FUNCTION_LOG_LEVEL_ALL, includeExecutionData: true },
  } = props;

  const shortName = `${serviceName}-${name}`;
  const fullName = `${shortName}_${environment}`;
  const resolvedEnvName = resolveEnvironmentName(environment);

  // Create a CloudWatch log group for the state machine
  const logGroup = new aws.cloudwatch.LogGroup(`${shortName}-state-machine-log-group`, {
    name: `/aws/vendedlogs/states/${fullName}-Logs`,
    retentionInDays: 90,
    tags: {
      env: resolvedEnvName,
    },
  });

  // Create a role with permission to write logs to the logGroup
  const role = new aws.iam.Role(`${shortName}-state-machine-role`, {
    assumeRolePolicy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Action: "sts:AssumeRole",
          Principal: {
            Service: "states.amazonaws.com",
          },
          Effect: POLICY_EFFECT_ALLOW,
        },
      ],
    },
  });

  new aws.iam.RolePolicy(`${shortName}-state-machine-policy`, {
    role,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Action: [
            "logs:CreateLogDelivery",
            "logs:CreateLogStream",
            "logs:GetLogDelivery",
            "logs:UpdateLogDelivery",
            "logs:DeleteLogDelivery",
            "logs:ListLogDeliveries",
            "logs:PutLogEvents",
            "logs:PutResourcePolicy",
            "logs:DescribeResourcePolicies",
            "logs:DescribeLogGroups",
          ],
          Resource: "*",
          Effect: POLICY_EFFECT_ALLOW,
        },
      ],
    },
  });

  // Define the logging configuration
  const loggingConfiguration: aws.sfn.StateMachineArgs["loggingConfiguration"] = {
    logDestination: pulumi.interpolate`${logGroup.arn}:*`,
    includeExecutionData: logging.includeExecutionData,
    level: logging.level,
  };

  const stateMachine = new aws.sfn.StateMachine(`${shortName}-state-machine`, {
    name: fullName,
    roleArn: role.arn,
    definition: JSON.stringify(definition),
    loggingConfiguration,
    type,
    tags: {
      DD_TRACE_ENABLED: String(true),
      env: resolvedEnvName,
      service: serviceName,
    },
  });

  // Set up DataDog monitoring for the State Machine.
  // The function will use default monitor configurations unless specific monitorArgs are provided.
  createDatadogStateMachineMetricMonitors({
    accountId,
    environment,
    serviceName,
    resourceName: fullName,
    monitors: datadogMonitors,
  });

  const arn = `arn:aws:states:${region}:${accountId}:stateMachine:${fullName}`;

  // Add the State Machine to the CloudWatch dashboard.
  if (cloudDashboardBuilder) {
    cloudDashboardBuilder.addCloudResource({
      resourceType: CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS,
      resourceName: stateMachine.name,
      resource: stateMachine,
      logGroupName: logGroup.name,
      metrics,
    });

    // Create alarms based on a provided log metric filters
    logAlarms?.forEach(({ filterConfig, alarmConfig }: LogAlarmWithOptLogGroupConfig) => {
      const alarm: LogAlarmConfig = {
        filterConfig: { ...filterConfig, logGroupName: logGroup.name },
        alarmConfig,
      };

      cloudDashboardBuilder.addLogAlarm(alarm);
    });
  }

  const attach: AttachFunc<CloudStateMachine> = (
    ...funcs: AttachmentFunc<CloudStateMachine>[]
  ): CloudStateMachine => {
    funcs.forEach((func) => {
      func(result);
    });

    return result;
  };

  const result = { fullName, serviceName, environment, stateMachine, shortName, attach, role, arn };

  return result;
};
