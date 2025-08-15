import type { EnvironmentName } from "@core/pulumi";

// DynamoDB
export const BULK_ACTION_INFO_DYNAMODB_TABLE = "bulkActionInfo";

// SNS
export const BULK_ACTION_INFO_CREATED_UPDATED_TOPIC = "bulkActionInfoCreatedUpdated";

// SQS
export const BULK_ACTION_INFO_CREATED_UPDATED_QUEUE = "bulkActionInfoCreatedUpdated";
export const SEMAPHORE_UPDATED_QUEUE = "semaphoreUpdated";
export const SEMAPHORE_UPDATE_FAILURE_QUEUE = "semaphoreUpdateFailure";

// Lambda
export const LAMBDA_HANDLER = "index.handler";

export const SEMAPHORE_UPDATE_LAMBDA_NAME = "semaphoreUpdate";
export const SEMAPHORE_UPDATE_LAMBDA_FILE_CODE_PATH = "bulk-actions/cmd/semaphoreUpdate";

export const BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_NAME = "bulkActionRealtimeNotifier";
export const BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_CODE_PATH =
  "bulk-actions/cmd/bulkActionRealtimeNotifier";

export const BULK_ACTION_INFO_UPDATE_LAMBDA_NAME = "bulkActionInfoUpdate";
export const BULK_ACTION_INFO_UPDATE_LAMBDA_CODE_PATH = "bulk-actions/cmd/bulkActionInfoUpdate";

export const BULK_ACTION_INFO_DBSTREAM_LAMBDA_NAME = "bulkActionInfoDBStream";
export const BULK_ACTION_INFO_DBSTREAM_LAMBDA_CODE_PATH = "bulk-actions/cmd/bulkActionInfoDBStream";

export const EXPENSES_LAMBDA_NAME = "expenses-v3-0";

// Step Functions
export const BULK_ACTION_STATE_MACHINE_NAME = "bulkActionStateMachine";

export const BULK_ACTION_PUSHER_SECRET_NAME = "pusher-configuration";

export type PusherConfig = {
  PUSHER_APP_ID: string;
  PUSHER_CLUSTER: string;
  PUSHER_KEY: string;
  PUSHER_SECRET: string;
};

/**
 * The namespace for CloudWatch metrics related to bulk actions within the Expenses system.
 * This namespace groups all bulk action-related metrics for easier identification and analysis.
 */
export const BULK_ACTION_METRICS_NAMESPACE = "EXPENSES/BulkActions";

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
 * // Returns: "[${BULK_ACTION_METRICS_NAMESPACE}] ${EXPENSES_LAMBDA_NAME} ApproveActionNotEnabledError"
 */
export const createFilterName = (errorName: string) => {
  return `[${BULK_ACTION_METRICS_NAMESPACE}] ${EXPENSES_LAMBDA_NAME} ${errorName}`;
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
 * Name for the general insights related to bulk actions in CloudWatch Logs.
 * It is intended for capturing and analyzing general logs related to bulk actions.
 */
export const BULK_ACTION_GENERAL_LOGS_INSIGHTS_NAME = "Bulk Actions General Insights";

/**
 * Name for the job status insights related to bulk actions in CloudWatch Logs.
 * This is used for monitoring and analyzing logs specific to the status of bulk action jobs.
 */
export const BULK_ACTION_JOB_STATUS_LOGS_INSIGHTS_NAME = "Bulk Actions Job Status Insights";

/**
 * Generate a query string to obtain insights from the logs of bulk actions, tailored to the specified environment.
 *
 * @param {string} environment - The environment for which to generate the query (e.g., "prod", "dev").
 * @returns {string} The generated query string.
 */
export const getBulkActionsGeneralLogsInsightsQuery = (environment: string) => `
SOURCE "/aws/vendedlogs/states/expenses-bulkActionStateMachine_${environment}-Logs" 
| SOURCE "/aws/lambda/expenses-semaphoreUpdate_${environment}" 
| SOURCE "/aws/lambda/expenses-v3-0-${environment}" 
| SOURCE "/aws/lambda/expenses-bulkActionInfoUpdate_${environment}" 
| SOURCE "/aws/lambda/expenses-bulkActionRealtimeNotifier_${environment}" 
| SOURCE "/aws/lambda/expenses-bulkActionInfoDBStream_${environment}" 
| fields @timestamp, requestid as requestID, logLevel, logBody, userid as loginID, service, alias as slot, meta.body.bulkAction as bulkAction, meta.body.status as status
#| filter slot = ""
#| filter loginID = ""
#| filter requestID = ""
| filter (
    logBody like "REST-API: POST /v3.0/bulkactions" 
    or logBody like "METRIC: API POST /v3.0/bulkactions"
    #or (logBody like "REST-API: POST /v3.0/" and logBody not like "REST-API: POST /v3.0/nextexpenseids")
    #or (logBody like "REST-API: PUT /v3.0/" and logBody like "/status")
    or logBody like "createBulkActions:" 
    or logBody like "bulkActionInfoDBStream"
    or logBody like "bulkActionInfoUpdate"
    or logBody like "bulkActionRealtimeNotifierControllerFunc"
    or logBody like "BulkActionInfoDBStreamHandler"
    or logBody like "BulkActionRealtimeNotifierHandler"
    or logBody like "SemaphoreUpdateHandler"
)
| sort @timestamp asc
| DISPLAY @timestamp, logLevel, requestID, loginID, service, slot, logBody, bulkAction, status
`;

/**
 * Generate a query string to retrieve insights for the job status logs of bulk actions, tailored to the specified environment.
 *
 * @param {string} environment - The environment for which to generate the query (e.g., "prod", "dev").
 * @returns {string} The generated query string.
 */
export const getBulkActionsJobStatusLogsInsightsQuery = (environment: string) => `
SOURCE "/aws/lambda/expenses-bulkActionInfoDBStream_${environment}" 
fields 
    meta.oldImage.action as bulkAction, 
    (meta.newImage.completedAtUnix - meta.oldImage.startedAtUnix) / 1000 as durationSeconds,
    meta.entityCount as entityCount,
    (durationSeconds / entityCount) as averageDurationPerEntity,
    meta.newImage.executionID as executionID,
    meta.newImage.status as jobStatus,
    logBody,
    meta.newImage.orgID as orgID,
    @timestamp
| filter logBody like "dbstream event received"
| sort @timestamp asc
| DISPLAY @timestamp, executionID, orgID, bulkAction, jobStatus, durationSeconds, entityCount, averageDurationPerEntity
`;

// Chatbot
export const BULK_ACTIONS_ALARMS_CHATBOT_NAME_PROD = "bulkActions-alerts";
export const GENERAL_ALARMS_CHATBOT_NAME_PROD = "dri-alerts";
export const GENERAL_ALARMS_CHATBOT_NAME_NON_PROD = "dri-alerts-dev";

export const BULK_ACTIONS_ALARMS_SLACK_CHANNEL_ID_PROD = "C066UN57G0Y"; // channel name: 'expenses-bulk-actions-alerts'
export const GENERAL_ALARMS_SLACK_CHANNEL_ID_NON_PROD = "C064DJCACL9"; // channel name: 'dri-alerts-dev'
export const GENERAL_ALARMS_SLACK_CHANNEL_ID_PROD = "CPXA2NTJM"; // channel name: 'dri-alerts'

// Chatbot SNS topics
export const BULK_ACTIONS_ALARMS_TOPIC_NAME_PROD = "bulkActionAlarms";
export const GENERAL_ALARMS_TOPIC_NAME_PROD = "DriAlerts";
export const GENERAL_ALARMS_TOPIC_NAME_NON_PROD = "driAlerts-dev";

export const CENTER_SLACK_WORKSPACE_ID = "T06PPFT63";
export const GENERAL_ALARMS_TOPIC_DESCRIPTION = "General Alarms SNS Topic.";

/**
 * Represents the properties of a Chatbot.
 */
export type ChatbotProps = {
  chatbotName: string;
  // The name of the SNS Topic associated with the Chatbot.
  slackChannelId: string;
  // The ID of the Slack channel for Chatbot notifications.
  slackWorkspaceId: string;
  // The name of the Chatbot.
  topicName: string; // The ID of the Slack workspace where the Chatbot operates.
};

/**
 * Generates Chatbot properties based on provided parameters.
 *
 * @param {string} name - The name of the Chatbot.
 * @param {string} topicName - The name of the associated SNS Topic.
 * @param {string} slackChannelId - The ID of the Slack channel.
 * @returns {ChatbotProps} - Chatbot properties.
 */
export const getChatbotProps = (
  name: string,
  topicName: string,
  slackChannelId: string,
): ChatbotProps => {
  return {
    chatbotName: name,
    topicName,
    slackChannelId,
    slackWorkspaceId: CENTER_SLACK_WORKSPACE_ID, // Default Slack workspace ID.
  };
};

/**
 * Retrieves an array of Chatbot properties to subscribe to based on the environment.
 *
 * @param {string} environment - The environment identifier (e.g., 'prod', 'dev').
 * @returns {ChatbotProps[]} - Array of Chatbot properties to subscribe to.
 */
export const getChatbotsToSubscribeTo = (environment: string): ChatbotProps[] => {
  return environment === "prod"
    ? [
        getChatbotProps(
          GENERAL_ALARMS_CHATBOT_NAME_PROD,
          GENERAL_ALARMS_TOPIC_NAME_PROD,
          GENERAL_ALARMS_SLACK_CHANNEL_ID_PROD,
        ),
      ]
    : [
        getChatbotProps(
          GENERAL_ALARMS_CHATBOT_NAME_NON_PROD,
          GENERAL_ALARMS_TOPIC_NAME_NON_PROD,
          GENERAL_ALARMS_SLACK_CHANNEL_ID_NON_PROD,
        ),
      ];
};

/**
 * Retrieves an array of Chatbot properties to create based on the environment.
 *
 * @param {string} environment - The environment identifier (e.g., 'prod', 'dev').
 * @returns {ChatbotProps[]} - Array of Chatbot properties to create.
 */
export const getChatbotsToCreate = (environment: string): ChatbotProps[] => {
  return environment === "prod"
    ? [
        getChatbotProps(
          BULK_ACTIONS_ALARMS_CHATBOT_NAME_PROD,
          BULK_ACTIONS_ALARMS_TOPIC_NAME_PROD,
          BULK_ACTIONS_ALARMS_SLACK_CHANNEL_ID_PROD,
        ),
      ]
    : [];
};
