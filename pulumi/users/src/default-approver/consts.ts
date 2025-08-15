import type { EnvironmentName } from "@core/pulumi";

// DynamoDB
export const DEFAULT_APPROVER_DYNAMODB_TABLE = "defaultApprover";

export const DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME = `users-${DEFAULT_APPROVER_DYNAMODB_TABLE}`;

// SNS
export const DEFAULT_APPROVER_RECORD_CREATED_TOPIC = "defaultApproverRecordCreated";

export const DEFAULT_APPROVER_RECORD_UDPATED_TOPIC = "defaultApproverRecordUpdated";

export const DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED_TOPIC =
  "defaultApproverScheduledRecordCreated";

// SQS
export const DEFAULT_APPROVER_USER_UPDATE_QUEUE = "defaultApproverUserUpdate";
export const DEFAULT_APPROVER_SCHEDULED_QUEUE = "defaultApproverScheduled";

// Lambda
export const LAMBDA_HANDLER = "index.handler";

// export const DEFAULT_APPROVER_REALTIME_NOTIFIER_LAMBDA_NAME = "defaultApproverRealtimeNotifier";
// export const DEFAULT_APPROVER_REALTIME_NOTIFIER_LAMBDA_CODE_PATH =
//   "default-approver/cmd/defaultApproverRealtimeNotifier";

export const DEFAULT_APPROVER_UPSERT_LAMBDA_NAME = "defaultApproverUpsert";
export const DEFAULT_APPROVER_UPSERT_LAMBDA_CODE_PATH =
  "default-approver/cmd/defaultApproverUpsert";

export const DEFAULT_APPROVER_DBSTREAM_LAMBDA_NAME = "defaultApproverDBStream";
export const DEFAULT_APPROVER_DBSTREAM_LAMBDA_CODE_PATH =
  "default-approver/cmd/defaultApproverDBStream";

export const DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_NAME = "defaultApproverCreateEventBridge";
export const DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_CODE_PATH =
  "default-approver/cmd/defaultApproverCreateEventBridge";

export const DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_NAME =
  "DAUpdateRecordByScheduleEvent";
export const DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_CODE_PATH =
  "default-approver/cmd/defaultApproverUpdateRecordByScheduleEvent";

export const DEFAULT_APPROVER_UPDATE_USER_LAMBDA_NAME = "defaultApproverUpdateUser";
export const DEFAULT_APPROVER_UPDATE_USER_LAMBDA_CODE_PATH =
  "default-approver/cmd/defaultApproverUpdateUser";

export const USERS_LAMBDA_NAME = "users-v3-0";

export const DEFAULT_APPROVER_PUSHER_SECRET_NAME = "pusher-configuration";

export type PusherConfig = {
  PUSHER_APP_ID: string;
  PUSHER_CLUSTER: string;
  PUSHER_KEY: string;
  PUSHER_SECRET: string;
};

/**
 * The namespace for CloudWatch metrics related to default approver within the Users system.
 * This namespace groups all default approver-related metrics for easier identification and analysis.
 */
export const DEFAULT_APPROVER_METRICS_NAMESPACE = "USERS/DefaultApprovers";

/**
 * Interface for the configuration of a CloudWatch metric filter related to bulk actions.
 */
export type MetricFilterConfig = {
  filterName: string;
  filterPattern: string;
  metricName: string;
  metricNamespace: string;
};

/**
 * Generates a formatted filter name for CloudWatch metric filters.
 * This function dynamically constructs each filter name using predefined global constants
 * and a specific error name, ensuring a consistent naming convention across all filters.
 *
 * @param {string} errorName - The specific error name to be included in the filter name.
 * @returns {string} A formatted string representing the filter name.
 *
 * @example
 * const filterName = createFilterName("ApproveActionNotEnabledError");
 * // Returns: "[${DEFAULT_APPROVER_METRICS_NAMESPACE}] ${USERS_LAMBDA_NAME} ApproveActionNotEnabledError"
 */
export const createFilterName = (errorName: string) => {
  return `[${DEFAULT_APPROVER_METRICS_NAMESPACE}] ${USERS_LAMBDA_NAME} ${errorName}`;
};

/**
 * Generates a DataDog monitor query for tracking log errors related to bulk actions.
 *
 * @param {string} service - The service name.
 * @param {EnvironmentName} environment - The deployment environment.
 *
 * @returns {string} DataDog monitor query.
 */
export const getBulkActionsLogErrorsMonitorQuery = (
  service: string,
  environment: EnvironmentName,
) =>
  `service:${service} env:${environment} (createBulkActions* OR deleteBulkActionsByID* OR getBulkActionsByID*)`;

/**
 * Name for the general insights related to default approvers in CloudWatch Logs.
 * It is intended for capturing and analyzing general logs related to default approvers.
 */
export const DEFAULT_APPROVER_GENERAL_LOGS_INSIGHTS_NAME = "Default Approvers General Insights";

/**
 * Generate a query string to obtain insights from the logs of bulk actions, tailored to the specified environment.
 *
 * @param {string} environment - The environment for which to generate the query (e.g., "prod", "dev").
 * @returns {string} The generated query string.
 */
// export const getBulkActionsGeneralLogsInsightsQuery = (environment: string) => `
// SOURCE "/aws/vendedlogs/states/expenses-bulkActionStateMachine_${environment}-Logs"
// | SOURCE "/aws/lambda/expenses-semaphoreUpdate_${environment}"
// | SOURCE "/aws/lambda/expenses-v3-0-${environment}"
// | SOURCE "/aws/lambda/expenses-defaultApproverUpdate_${environment}"
// | SOURCE "/aws/lambda/expenses-bulkActionRealtimeNotifier_${environment}"
// | SOURCE "/aws/lambda/expenses-defaultApproverDBStream_${environment}"
// | fields @timestamp, requestid as requestID, logLevel, logBody, userid as loginID, service, alias as slot, meta.body.bulkAction as bulkAction, meta.body.status as status
// #| filter slot = ""
// #| filter loginID = ""
// #| filter requestID = ""
// | filter (
//     logBody like "REST-API: POST /v3.0/bulkactions"
//     or logBody like "METRIC: API POST /v3.0/bulkactions"
//     #or (logBody like "REST-API: POST /v3.0/" and logBody not like "REST-API: POST /v3.0/nextexpenseids")
//     #or (logBody like "REST-API: PUT /v3.0/" and logBody like "/status")
//     or logBody like "createBulkActions:"
//     or logBody like "defaultApproverDBStream"
//     or logBody like "defaultApproverUpdate"
//     or logBody like "bulkActionRealtimeNotifierControllerFunc"
//     or logBody like "defaultApproverDBStreamHandler"
//     or logBody like "BulkActionRealtimeNotifierHandler"
//     or logBody like "SemaphoreUpdateHandler"
// )
// | sort @timestamp asc
// | DISPLAY @timestamp, logLevel, requestID, loginID, service, slot, logBody, bulkAction, status
// `;

/**
 * Generate a query string to retrieve insights for the job status logs of bulk actions, tailored to the specified environment.
 *
 * @param {string} environment - The environment for which to generate the query (e.g., "prod", "dev").
 * @returns {string} The generated query string.
 */
// export const getBulkActionsJobStatusLogsInsightsQuery = (environment: string) => `
// SOURCE "/aws/lambda/expenses-defaultApproverDBStream_${environment}"
// fields
//     meta.oldImage.action as bulkAction,
//     (meta.newImage.completedAtUnix - meta.oldImage.startedAtUnix) / 1000 as durationSeconds,
//     meta.entityCount as entityCount,
//     (durationSeconds / entityCount) as averageDurationPerEntity,
//     meta.newImage.executionID as executionID,
//     meta.newImage.status as jobStatus,
//     logBody,
//     meta.newImage.orgID as orgID,
//     @timestamp
// | filter logBody like "dbstream event received"
// | sort @timestamp asc
// | DISPLAY @timestamp, executionID, orgID, bulkAction, jobStatus, durationSeconds, entityCount, averageDurationPerEntity
// `;

// Chatbot
// export const BULK_ACTIONS_ALARMS_CHATBOT_NAME_PROD = "bulkActions-alerts";
// export const GENERAL_ALARMS_CHATBOT_NAME_PROD = "dri-alerts";
// export const GENERAL_ALARMS_CHATBOT_NAME_NON_PROD = "dri-alerts-dev";

// export const BULK_ACTIONS_ALARMS_SLACK_CHANNEL_ID_PROD = "C066UN57G0Y"; // channel name: 'expenses-bulk-actions-alerts'
// export const GENERAL_ALARMS_SLACK_CHANNEL_ID_NON_PROD = "C064DJCACL9"; // channel name: 'dri-alerts-dev'
// export const GENERAL_ALARMS_SLACK_CHANNEL_ID_PROD = "CPXA2NTJM"; // channel name: 'dri-alerts'

// Chatbot SNS topics
// export const DEFAULT_APPROVER_ALARMS_TOPIC_NAME_PROD = "defaultApproverAlarms";
// export const GENERAL_ALARMS_TOPIC_NAME_PROD = "DriAlerts";
// export const GENERAL_ALARMS_TOPIC_NAME_NON_PROD = "driAlerts-dev";

// export const CENTER_SLACK_WORKSPACE_ID = "T06PPFT63";
// export const GENERAL_ALARMS_TOPIC_DESCRIPTION = "General Alarms SNS Topic.";
