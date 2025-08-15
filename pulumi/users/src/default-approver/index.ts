import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  CLOUD_RESOURCE_TYPE_LAMBDA,
  createCloudLambda,
  createCloudQueue,
  createCloudTopic,
  createDatadogLogErrorsMonitor,
  createDynamoTable,
  getLambdaFunctionByName,
  lambdaDbStreamEventStream,
  lambdaDynamoDBPermission,
  lambdaQueueSubscription,
  lambdaSnsTopicPermission,
  queueTopicSubscription,
  resolveEnvironmentName,
  SNS_ACTION_PUBLISH,
  topicSubscription,
  type CloudDashboardBuilder,
  type CloudDynamoTable,
  type Code,
} from "@core/pulumi";

import { POLICY_EFFECT_ALLOW } from "../../../../packages/pulumi/src/iam";
import { AWS_API_VERSION } from "../../../../packages/pulumi/src/shared";
import { SNS_TOPIC_PROTOCOL_SQS } from "../../../../packages/pulumi/src/sns/topicsubscription";
import {
  DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_CODE_PATH,
  DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_NAME,
  DEFAULT_APPROVER_DBSTREAM_LAMBDA_CODE_PATH,
  DEFAULT_APPROVER_DBSTREAM_LAMBDA_NAME,
  DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME,
  DEFAULT_APPROVER_DYNAMODB_TABLE,
  DEFAULT_APPROVER_RECORD_CREATED_TOPIC,
  DEFAULT_APPROVER_RECORD_UDPATED_TOPIC,
  DEFAULT_APPROVER_SCHEDULED_QUEUE,
  DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED_TOPIC,
  DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_CODE_PATH,
  DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_NAME,
  DEFAULT_APPROVER_UPDATE_USER_LAMBDA_CODE_PATH,
  DEFAULT_APPROVER_UPDATE_USER_LAMBDA_NAME,
  DEFAULT_APPROVER_USER_UPDATE_QUEUE,
  LAMBDA_HANDLER,
  USERS_LAMBDA_NAME,
} from "./consts";

/**
 * Constant for the event store table name.
 */
export const TABLE_NAME_EVENT_STORE = "EventStore";

/**
 * Function to get the event store cloud table.
 * @param {aws.Region} region - The AWS region. Required.
 * @param {string} accountId - The AWS account ID. Required.
 * @param {string} environment - The environment. Required.
 * @returns {Promise<CloudDynamoTable>} The cloud DynamoDB table.
 */
const getEventStoreCloudTable = async ({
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

export type DefaultApproverProps = {
  accountId: string;
  code: Code;
  configBucket: string;
  environment: string;
  featureFlagsSdkKey: string;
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

export const createDefaultApproverResources = async (
  props: DefaultApproverProps,
): Promise<boolean> => {
  const {
    cloudDashboardBuilder,
    // serviceLambdaRoleId,
    environment,
    serviceName,
    accountId,
    region,
    featureFlagsSdkKey,
  } = props;

  // DynamoDB
  const defaultApproverDynamoTable = createDynamoTable({
    ...props,
    name: DEFAULT_APPROVER_DYNAMODB_TABLE,
    streamEnabled: true,
    gsiCount: 1,
  });

  // SNS
  const defaultApproverCreatedSNSTopic = createCloudTopic({
    ...props,
    name: DEFAULT_APPROVER_RECORD_CREATED_TOPIC,
    description: "Default Approver Created SNS Topic",
  });

  const defaultApproverUpdatedSNSTopic = createCloudTopic({
    ...props,
    name: DEFAULT_APPROVER_RECORD_UDPATED_TOPIC,
    description: "Default Approver Updated SNS Topic",
  });

  const defaultApproverScheduledSNSTopic = createCloudTopic({
    ...props,
    name: DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED_TOPIC,
    description: "Default Approver Scheduled SNS Topic",
  });

  // SQS

  // create queue and subscribe to sns topic
  const defaultApproverScheduledQueue = createCloudQueue({
    ...props,
    name: DEFAULT_APPROVER_SCHEDULED_QUEUE,
  }).attach(queueTopicSubscription({ topic: defaultApproverScheduledSNSTopic }));

  const defaultApproverUserUpdateQueue = createCloudQueue({
    ...props,
    name: DEFAULT_APPROVER_USER_UPDATE_QUEUE,
  });

  // attach and helper function queueTopicSubscription does not support one queue -> two sns subscription access policy.
  // creating this scenario separately and apply to queue
  topicSubscription({
    topicArn: defaultApproverCreatedSNSTopic.arn,
    subscriptionName: `${defaultApproverUserUpdateQueue.name}-${defaultApproverCreatedSNSTopic.name}-subscription`,
    arn: defaultApproverUserUpdateQueue.queue.arn,
    protocol: SNS_TOPIC_PROTOCOL_SQS,
  });

  topicSubscription({
    topicArn: defaultApproverUpdatedSNSTopic.arn,
    subscriptionName: `${defaultApproverUserUpdateQueue.name}-${defaultApproverUpdatedSNSTopic.name}-subscription`,
    arn: defaultApproverUserUpdateQueue.queue.arn,
    protocol: SNS_TOPIC_PROTOCOL_SQS,
  });

  // // Define a policy allowing SNS topics to send messages to the SQS queue
  const snsUpdateUserQueuePolicy = (queueArn: pulumi.Input<string>) =>
    JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: "*",
          Action: "sqs:SendMessage",
          Resource: queueArn,
          Condition: {
            ArnEquals: {
              "aws:SourceArn": [
                defaultApproverCreatedSNSTopic.arn,
                defaultApproverUpdatedSNSTopic.arn,
              ],
            },
          },
        },
      ],
    });

  // Attach the policy to the SQS queue
  new aws.sqs.QueuePolicy("updateUserQueuePolicy", {
    queueUrl: defaultApproverUserUpdateQueue.queue.id,
    policy: defaultApproverUserUpdateQueue.queue.arn.apply(snsUpdateUserQueuePolicy),
  });

  // lambda after sns and sqs to update user
  const defaultApproverUpdateUserLambda = await createCloudLambda({
    ...props,
    codePath: DEFAULT_APPROVER_UPDATE_USER_LAMBDA_CODE_PATH,
    name: DEFAULT_APPROVER_UPDATE_USER_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      REGION: region,
      DEFAULT_APPROVER_TABLE_NAME: DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME,
      ENV: environment,
      FEATURE_FLAGS_SDK_KEY: featureFlagsSdkKey,
    },
  });

  new aws.iam.RolePolicy("default-approver-update-user-lambda-database-policy", {
    role: defaultApproverUpdateUserLambda.role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-expenses-lambda-policy", {
    role: defaultApproverUpdateUserLambda.role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-jobs-lambda-policy", {
    role: defaultApproverUpdateUserLambda.role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:jobs-v3-0-${environment}*`],
        },
      ],
    },
  });

  const eventStoreTable = await getEventStoreCloudTable({
    serviceName,
    accountId,
    environment,
    region,
  });

  defaultApproverUpdateUserLambda.attach(
    lambdaDynamoDBPermission(defaultApproverDynamoTable),
    lambdaDynamoDBPermission(eventStoreTable),
    lambdaQueueSubscription({ queue: defaultApproverUserUpdateQueue }),
  );

  const defaultApproverDbStreamLambda = await createCloudLambda({
    ...props,
    codePath: DEFAULT_APPROVER_DBSTREAM_LAMBDA_CODE_PATH,
    name: DEFAULT_APPROVER_DBSTREAM_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      REGION: region,
      DEFAULT_APPROVER_TABLE_NAME: defaultApproverDynamoTable.name,
      ENV: environment,
      DEFAULT_APPROVER_CREATED_TOPIC_ARN: defaultApproverCreatedSNSTopic.arn,
      DEFAULT_APPROVER_UPDATED_TOPIC_ARN: defaultApproverUpdatedSNSTopic.arn,
      DEFAULT_APPROVER_SCHEDULED_TOPIC_ARN: defaultApproverScheduledSNSTopic.arn,
    },
  });

  defaultApproverDbStreamLambda.attach(
    lambdaDbStreamEventStream(defaultApproverDynamoTable),
    lambdaSnsTopicPermission(defaultApproverCreatedSNSTopic, [SNS_ACTION_PUBLISH]),
    lambdaSnsTopicPermission(defaultApproverUpdatedSNSTopic, [SNS_ACTION_PUBLISH]),
    lambdaSnsTopicPermission(defaultApproverScheduledSNSTopic, [SNS_ACTION_PUBLISH]),
  );

  // update dynamo record lambda scheduler access role
  const eventSchedulerRole = new aws.iam.Role(
    "default-approver-event-scheduler-invoke-lambda-role",
    {
      assumeRolePolicy: {
        Version: AWS_API_VERSION,
        Statement: [
          {
            Effect: POLICY_EFFECT_ALLOW,
            Principal: {
              Service: ["lambda.amazonaws.com", "scheduler.amazonaws.com"],
            },
            Action: "sts:AssumeRole",
          },
        ],
      },
    },
  );

  // lambda after event bridge
  const defaultApproverUpdateRecordByScheduleEventLambda = await createCloudLambda({
    ...props,
    codePath: DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_CODE_PATH,
    name: DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      REGION: region,
      DEFAULT_APPROVER_TABLE_NAME: DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME,
      ENV: environment,
    },
  });

  defaultApproverUpdateRecordByScheduleEventLambda.attach(
    lambdaDynamoDBPermission(defaultApproverDynamoTable),
  );

  const schedulerPolicy = new aws.iam.Policy(
    `default-approver-schedule-access-policy-${environment}`,
    {
      name: `default-approver-schedule-access-policy-${environment}`,
      path: "/",
      description: "allow default approver lambdas to act on schedules",
      policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "AllowAccountToManageSchedulesTheyCreated",
            Effect: "Allow",
            Action: [
              "scheduler:ListSchedules",
              "scheduler:GetSchedule",
              "scheduler:CreateSchedule",
              "scheduler:UpdateSchedule",
              "scheduler:DeleteSchedule",
            ],
            Resource: "*",
          },
        ],
      }),
    },
  );

  // give role policy access to lambda after its creation (need ARN of lambda)
  new aws.iam.RolePolicy("default-approver-scheduler-lambda-invoke-role", {
    role: eventSchedulerRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: "lambda:InvokeFunction",
          Resource: defaultApproverUpdateRecordByScheduleEventLambda.arn,
        },
      ],
    },
  });

  // lambda after sns and sqs to create event bridge schedule
  const defaultApproverCreateEventBridgeLambda = await createCloudLambda({
    ...props,
    codePath: DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_CODE_PATH,
    name: DEFAULT_APPROVER_CREATE_EVENT_BRIDGE_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      REGION: region,
      DEFAULT_APPROVER_TABLE_NAME: DEFAULT_APPROVER_DYNAMODB_FULL_TABLE_NAME,
      ENV: environment,
      DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_ARN:
        defaultApproverUpdateRecordByScheduleEventLambda.arn,
      DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_ROLE_ARN: eventSchedulerRole.arn,
    },
  });

  defaultApproverCreateEventBridgeLambda.attach(
    lambdaQueueSubscription({ queue: defaultApproverScheduledQueue }),
  );

  new aws.iam.RolePolicy("default-approver-create-schedule-pass-policy", {
    role: defaultApproverCreateEventBridgeLambda.role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Action: ["iam:PassRole"],
          Effect: "Allow",
          Resource: [eventSchedulerRole.arn],
        },
      ],
    },
  });

  // attach scheduler policy to  create event lambda
  new aws.iam.RolePolicy("default-approver-create-event-schedule-policy", {
    role: defaultApproverCreateEventBridgeLambda.role.id,
    policy: schedulerPolicy.policy,
  });

  // attach scheduler policy to  updateRecord lambda
  new aws.iam.RolePolicy("default-approver-update-record-scheduler-policy", {
    role: defaultApproverUpdateRecordByScheduleEventLambda.role.id,
    policy: schedulerPolicy.policy,
  });

  if (cloudDashboardBuilder) {
    // add General Logs Insights to the CloudDashboard
    // cloudDashboardBuilder.addLogInsights({
    //   title: DEFAULT_APPROVER_GENERAL_LOGS_INSIGHTS_NAME,
    //   query: getBulkActionsGeneralLogsInsightsQuery(environment),
    //   height: 15,
    // });

    const usersLambdaName = `${USERS_LAMBDA_NAME}-${environment}`;
    const usersLambdaLogGroupName = `/aws/lambda/${usersLambdaName}`;
    const usersLambda: aws.lambda.Function | undefined =
      await getLambdaFunctionByName(usersLambdaName);

    // add users Lambda to the CloudDashboard
    if (usersLambda) {
      cloudDashboardBuilder.addCloudResource({
        resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
        resourceName: usersLambda.name,
        resource: usersLambda,
        logGroupName: pulumi.output(usersLambdaLogGroupName),
      });

      // create a DataDog Logs Monitor specifically for monitoring log errors related to bulk actions in the Expenses Service.
      const resolvedEnvName = resolveEnvironmentName(environment);
      //   const searchQuery = getBulkActionsLogErrorsMonitorQuery(serviceName, resolvedEnvName);

      createDatadogLogErrorsMonitor({
        accountId,
        serviceName,
        // searchQuery,
        environment: resolvedEnvName,
      });
    }

    // create AWS Chatbots with Slack Integration
    // await configureChatbots(props);
  }

  return true;
};
