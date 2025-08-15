import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CloudChatbotBuilder,
  createCloudLambda,
  createCloudQueue,
  createCloudStateMachine,
  createCloudTopic,
  createDatadogLogErrorsMonitor,
  createDynamoTable,
  createEventBusTopic,
  dynamoDBPermission,
  getLambdaFunctionByName,
  getTopicArn,
  invokeLambdaPermission,
  lambdaDbStreamEventStream,
  lambdaDynamoDBPermission,
  lambdaQueueSubscription,
  lambdaSnsTopicPermission,
  queueTopicSubscription,
  resolveEnvironmentName,
  SNS_ACTION_PUBLISH,
  stateMachineDynamoDBPermission,
  stateMachineExecutionPermission,
  stateMachineInvokeLambdaPermission,
  type CloudDashboardBuilder,
  type CloudDynamoTable,
  type CloudStateMachine,
  type Code,
} from "@core/pulumi";

import {
  BULK_ACTION_GENERAL_LOGS_INSIGHTS_NAME,
  BULK_ACTION_INFO_CREATED_UPDATED_QUEUE,
  BULK_ACTION_INFO_CREATED_UPDATED_TOPIC,
  BULK_ACTION_INFO_DBSTREAM_LAMBDA_CODE_PATH,
  BULK_ACTION_INFO_DBSTREAM_LAMBDA_NAME,
  BULK_ACTION_INFO_DYNAMODB_TABLE,
  BULK_ACTION_INFO_UPDATE_LAMBDA_CODE_PATH,
  BULK_ACTION_INFO_UPDATE_LAMBDA_NAME,
  BULK_ACTION_PUSHER_SECRET_NAME,
  BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_CODE_PATH,
  BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_NAME,
  BULK_ACTION_STATE_MACHINE_NAME,
  EXPENSES_LAMBDA_NAME,
  getBulkActionsGeneralLogsInsightsQuery,
  getBulkActionsLogErrorsMonitorQuery,
  getChatbotsToCreate,
  getChatbotsToSubscribeTo,
  LAMBDA_HANDLER,
  SEMAPHORE_UPDATE_LAMBDA_FILE_CODE_PATH,
  SEMAPHORE_UPDATE_LAMBDA_NAME,
  SEMAPHORE_UPDATED_QUEUE,
  type PusherConfig,
} from "./consts";
import { buildDefinition } from "./step-function";

/**
 * Constant for the bulk actions dashboard name.
 */
export const EXPENSES_BULK_ACTIONS_DASHBOARD_NAME = "BulkActions";

/**
 * Constant for the event store table name.
 */
export const TABLE_NAME_EVENT_STORE = "EventStore";

export type BulkActionsProps = {
  accountId: string;
  code: Code;
  configBucket: string;
  environment: string;
  region: aws.Region;
  serviceLambdaArn: string;
  serviceLambdaRoleId: pulumi.Output<string>;
  serviceName: string;
  slot: string;
  slotsCount: number;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  isStableDeploy?: boolean;
  s3BucketObjectRef?: aws.s3.BucketObjectv2;
};

/**
 * Function to get the event store cloud table.
 * @param {aws.Region} region - The AWS region. Required.
 * @param {string} accountId - The AWS account ID. Required.
 * @param {string} environment - The environment. Required.
 * @returns {Promise<CloudDynamoTable>} The cloud DynamoDB table.
 */
export const getEventStoreCloudTable = async ({
  serviceName,
  region,
  accountId,
  environment,
}): Promise<CloudDynamoTable> => {
  const name = TABLE_NAME_EVENT_STORE;
  const fullName = `${name}_${environment}`;
  const arn = `arn:aws:dynamodb:${region}:${accountId}:table/${fullName}`;
  const table = await aws.dynamodb.getTable({ name: fullName });

  return { table, name, shortName: name, fullName, serviceName, environment, arn };
};

export const createBulkActionsResources = async (props: BulkActionsProps): Promise<boolean> => {
  const { cloudDashboardBuilder, serviceLambdaRoleId, environment, serviceName, accountId } = props;

  const secretVersion = await aws.secretsmanager.getSecretVersion({
    secretId: `${BULK_ACTION_PUSHER_SECRET_NAME}_${environment}`,
  });

  const pusherConfig: PusherConfig = JSON.parse(secretVersion.secretString);

  // DynamoDB
  const bulkActionsTable = createDynamoTable({
    ...props,
    name: BULK_ACTION_INFO_DYNAMODB_TABLE,
    streamEnabled: true,
  });

  const eventStoreTable = await getEventStoreCloudTable(props);

  // SNS
  const bulkActionInfoCreatedUpdatedSNSTopic = createCloudTopic({
    ...props,
    name: BULK_ACTION_INFO_CREATED_UPDATED_TOPIC,
    description: "Bulk Action Info Created/Updated SNS Topic",
  });

  // Add publish to this topic to the event store dbstream
  const semaphoreUpdatedSNSTopic = createEventBusTopic({
    ...props,
    entityType: "semaphore",
    eventType: "update",
    description: "Semaphore Updated SNS Topic",
  });

  // SQS
  const bulkActionInfoCreatedUpdatedQueue = createCloudQueue({
    ...props,
    name: BULK_ACTION_INFO_CREATED_UPDATED_QUEUE,
  }).attach(queueTopicSubscription({ topic: bulkActionInfoCreatedUpdatedSNSTopic }));

  const semaphoreUpdatedQueue = createCloudQueue({
    ...props,
    name: SEMAPHORE_UPDATED_QUEUE,
  }).attach(queueTopicSubscription({ topic: semaphoreUpdatedSNSTopic }));

  // Lambda
  const bulkActionRealtimeNotifierLambda = await createCloudLambda({
    ...props,
    codePath: BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_CODE_PATH,
    name: BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_NAME,
    nestedServiceName: BULK_ACTION_REALTIME_NOTIFIER_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      ...pusherConfig,
    },
  });

  bulkActionRealtimeNotifierLambda.attach(
    lambdaQueueSubscription({ queue: bulkActionInfoCreatedUpdatedQueue }),
    lambdaQueueSubscription({ queue: semaphoreUpdatedQueue }),
  );

  const semaphoreUpdateLambda = await createCloudLambda({
    ...props,
    codePath: SEMAPHORE_UPDATE_LAMBDA_FILE_CODE_PATH,
    name: SEMAPHORE_UPDATE_LAMBDA_NAME,
    nestedServiceName: SEMAPHORE_UPDATE_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
    },
  });

  semaphoreUpdateLambda.attach(lambdaDynamoDBPermission(eventStoreTable));

  const bulkActionInfoUpdateLambda = await createCloudLambda({
    ...props,
    codePath: BULK_ACTION_INFO_UPDATE_LAMBDA_CODE_PATH,
    name: BULK_ACTION_INFO_UPDATE_LAMBDA_NAME,
    nestedServiceName: BULK_ACTION_INFO_UPDATE_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      BULK_ACTION_INFO_TABLE_NAME: bulkActionsTable.fullName,
    },
  });

  bulkActionInfoUpdateLambda.attach(lambdaDynamoDBPermission(bulkActionsTable));

  const bulkActionInfoDbStreamLambda = await createCloudLambda({
    ...props,
    codePath: BULK_ACTION_INFO_DBSTREAM_LAMBDA_CODE_PATH,
    name: BULK_ACTION_INFO_DBSTREAM_LAMBDA_NAME,
    nestedServiceName: BULK_ACTION_INFO_DBSTREAM_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      BULK_ACTION_INFO_CREATED_UPDATED_TOPIC_ARN: bulkActionInfoCreatedUpdatedSNSTopic.arn,
    },
  });

  bulkActionInfoDbStreamLambda.attach(
    lambdaDynamoDBPermission(bulkActionsTable),
    lambdaDbStreamEventStream(bulkActionsTable),
    lambdaSnsTopicPermission(bulkActionInfoCreatedUpdatedSNSTopic, [SNS_ACTION_PUBLISH]),
  );

  const definition = buildDefinition();

  // Step Function
  const bulkActionStateMachine = createCloudStateMachine({
    ...props,
    name: BULK_ACTION_STATE_MACHINE_NAME,
    definition,
  }).attach(
    // permission to invoke expense service lambda
    (sm: CloudStateMachine) => {
      const { serviceLambdaArn } = props;

      invokeLambdaPermission({
        policyName: `expense-service-${sm.shortName}-lambda-invoke-policy`,
        role: sm.role,
        lambdaArn: serviceLambdaArn,
      });
    },
    stateMachineInvokeLambdaPermission(semaphoreUpdateLambda),
    stateMachineInvokeLambdaPermission(bulkActionInfoUpdateLambda),
    stateMachineDynamoDBPermission(eventStoreTable),
  );

  // permit service lambda to execute step function
  stateMachineExecutionPermission({
    policyName: "expenses-execute-state-function-policy",
    roleId: serviceLambdaRoleId,
    stateMachineArn: bulkActionStateMachine.arn,
  });

  // permit service lambda to write to bulk action info table
  dynamoDBPermission({
    policyName: "expenses-bulk-action-info-table-policy",
    roleId: serviceLambdaRoleId,
    table: bulkActionsTable,
  });

  if (cloudDashboardBuilder) {
    // add General Logs Insights to the CloudDashboard
    cloudDashboardBuilder.addLogInsights({
      title: BULK_ACTION_GENERAL_LOGS_INSIGHTS_NAME,
      query: getBulkActionsGeneralLogsInsightsQuery(environment),
      height: 15,
    });

    const expensesLambdaName = `${EXPENSES_LAMBDA_NAME}-${environment}`;
    const expensesLambdaLogGroupName = `/aws/lambda/${expensesLambdaName}`;
    const expensesLambda: aws.lambda.Function | undefined =
      await getLambdaFunctionByName(expensesLambdaName);

    // add Expenses Lambda to the CloudDashboard
    if (expensesLambda) {
      cloudDashboardBuilder.addCloudResource({
        resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
        resourceName: expensesLambda.name,
        resource: expensesLambda,
        logGroupName: pulumi.output(expensesLambdaLogGroupName),
      });

      // create a DataDog Logs Monitor specifically for monitoring log errors related to bulk actions in the Expenses Service.
      const resolvedEnvName = resolveEnvironmentName(environment);
      const searchQuery = getBulkActionsLogErrorsMonitorQuery(serviceName, resolvedEnvName);

      createDatadogLogErrorsMonitor({
        accountId,
        serviceName,
        searchQuery,
        environment: resolvedEnvName,
      });
    }

    // create AWS Chatbots with Slack Integration
    await configureChatbots(props);
  }

  return true;
};

/**
 * Configure and create Chatbots as well as subscribe them to SNS Topics.
 *
 * @param {BulkActionsProps} props - Configuration properties for bulk actions.
 */
const configureChatbots = async (props: BulkActionsProps) => {
  const { environment, region, accountId, cloudDashboardBuilder } = props;

  // Create Chatbots
  const chatbotsToCreate = getChatbotsToCreate(environment);

  chatbotsToCreate?.forEach(({ chatbotName, topicName, slackChannelId, slackWorkspaceId }) => {
    const chatbotTopic = createCloudTopic({
      ...props,
      name: topicName,
      description: `${topicName} SNS Topic for Chatbot ${chatbotName}`,
    });

    const chatbotBuilder = new CloudChatbotBuilder({
      ...props,
      name: chatbotName,
      slackWorkspaceId,
      slackChannelId,
    });

    const { arn } = chatbotTopic.topic;

    chatbotBuilder.addSnsTopics(arn);
    chatbotBuilder.build();

    cloudDashboardBuilder?.addAlarmActions(arn);
  });

  // Subscribe to Chatbots
  const chatbotsToSubscribe = getChatbotsToSubscribeTo(environment);

  const subscriptionPromises = chatbotsToSubscribe?.map(async ({ chatbotName, topicName }) => {
    try {
      const chatbot = await CloudChatbotBuilder.getChatbot(chatbotName, accountId);

      const { snsTopicArns = [] } = chatbot;
      if (snsTopicArns.length === 0) {
        throw new Error(`No SNS topics associated with the Chatbot ${chatbotName}.`);
      }

      const topicToSubscribeArn = getTopicArn(region, accountId, topicName);

      if (!snsTopicArns.includes(topicToSubscribeArn)) {
        throw new Error(
          `The SNS topic ${topicToSubscribeArn} is not associated with the Chatbot ${chatbotName}.`,
        );
      }

      cloudDashboardBuilder?.addAlarmActions(topicToSubscribeArn);
    } catch (error) {
      if (error instanceof Error) {
        console.error(
          `Failed to subscribe to the topic ${topicName} of Chatbot ${chatbotName}. Error: ${error.message}`,
        );
      }
    }
  });

  await Promise.all(subscriptionPromises);
};
