import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import {
  createCloudLambda,
  lambdaDynamoDBPermission,
  type CloudDynamoTable,
  type Code,
} from "@core/pulumi";

import {
  LAMBDA_HANDLER,
  SANCTION_SCREENING_LAMBDA_CODE_PATH,
  SANCTION_SCREENING_LAMBDA_NAME,
  SANCTIONS_APPLICATION_NAME,
  SANCTIONS_CLIENT_IDENTIFIER,
  SANCTIONS_CPLI_UNIT_NAME,
  SANCTIONS_CPLI_UNIT_SUB_GROUP_NAME,
  SANCTIONS_GROUP_IDENTIFIER,
  SANCTIONS_PREDEFINED_SEARCH_NAME,
  SANCTIONS_RECORD_ASSIGN_TYPE,
  SANCTIONS_REPORT_GENERATION_INDICATOR,
  SANCTIONS_ROLE,
  SANCTIONS_USER_IDENTIFIER,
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

export type SanctionScreeningProps = {
  accountId: string;
  code: Code;
  configBucket: string;
  environment: string;
  featureFlagsApiKey: string;
  featureFlagsSdkKey: string;
  region: aws.Region;
  serviceLambdaRoleId: pulumi.Output<string>;
  serviceName: string;
  slot: string;
  slotsCount: number;
};

export const createSanctionScreeningResources = async (
  props: SanctionScreeningProps,
): Promise<boolean> => {
  const {
    accountId,
    code,
    configBucket,
    environment,
    featureFlagsApiKey,
    featureFlagsSdkKey,
    region,
    serviceLambdaRoleId,
    serviceName,
    slot,
    slotsCount,
  } = props;

  const sanctionScreeningDLQ = new aws.sqs.Queue(`sanction-screening-dlq-${environment}`, {
    name: `cid-${environment}-sanction-screening-dlq`,
    messageRetentionSeconds: 1209600, // 14 days
    tags: {
      env: environment,
      service: serviceName,
      purpose: "sanction-screening-dlq",
    },
  });

  const sanctionScreeningQueue = new aws.sqs.Queue(
    `sanction-screening-queue-${environment}`,
    {
      name: `cid-${environment}-sanction-screening-processor`,
      visibilityTimeoutSeconds: 330,
      delaySeconds: 30,
      messageRetentionSeconds: 1209600, // 14 days
      redrivePolicy: sanctionScreeningDLQ.arn.apply((dlqArn) =>
        JSON.stringify({
          deadLetterTargetArn: dlqArn,
          maxReceiveCount: 3,
        }),
      ),
      tags: {
        env: environment,
        service: serviceName,
        purpose: "sanction-screening",
      },
    },
    {
      dependsOn: [sanctionScreeningDLQ],
    },
  );

  const sanctionScreeningLambdaResponse = await createCloudLambda({
    code,
    codePath: SANCTION_SCREENING_LAMBDA_CODE_PATH,
    region,
    accountId,
    configBucket,
    environment,
    handler: LAMBDA_HANDLER,
    name: SANCTION_SCREENING_LAMBDA_NAME,
    serviceName: "users",
    slot,
    slotsCount,
    environmentVariables: {
      REGION: region,
      FEATURE_FLAGS_API_KEY: featureFlagsApiKey,
      FEATURE_FLAGS_SDK_KEY: featureFlagsSdkKey,
      SERVICE_NAME: serviceName,
      ENV: environment,
      SANCTION_SCREENING_QUEUE_URL: sanctionScreeningQueue.url,
      SANCTION_SCREENING_DLQ_URL: sanctionScreeningDLQ.url,
      SANCTIONS_APPLICATION_NAME,
      SANCTIONS_CLIENT_IDENTIFIER,
      SANCTIONS_CPLI_UNIT_NAME,
      SANCTIONS_CPLI_UNIT_SUB_GROUP_NAME,
      SANCTIONS_GROUP_IDENTIFIER,
      SANCTIONS_PREDEFINED_SEARCH_NAME,
      SANCTIONS_RECORD_ASSIGN_TYPE,
      SANCTIONS_REPORT_GENERATION_INDICATOR,
      SANCTIONS_ROLE,
      SANCTIONS_USER_IDENTIFIER: SANCTIONS_USER_IDENTIFIER[environment] as string,
    },
  });

  const { lambda: sanctionScreeningLambda, role: sanctionScreeningLambdaRole } =
    sanctionScreeningLambdaResponse;

  const sanctionScreeningLambdaSqsPolicy = new aws.iam.RolePolicy(
    "sanction-screening-lambda-sqs-policy",
    {
      role: sanctionScreeningLambdaRole.id,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: [
              "sqs:ReceiveMessage",
              "sqs:DeleteMessage",
              "sqs:GetQueueAttributes",
              "sqs:GetQueueUrl",
              "sqs:ChangeMessageVisibility",
            ],
            Resource: [sanctionScreeningQueue.arn, sanctionScreeningDLQ.arn],
          },
        ],
      },
    },
  );

  new aws.iam.RolePolicy("sanction-screening-lambda-database-policy", {
    role: sanctionScreeningLambdaRole.id,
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

  new aws.iam.RolePolicy("sanction-screening-invoke-lambda-policy", {
    role: sanctionScreeningLambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("apigee-credentials-secret-access", {
    role: sanctionScreeningLambdaRole.id,
    policy: {
      Statement: [
        {
          Action: [
            "secretsmanager:GetSecretValue",
            "secretsmanager:GetResourcePolicy",
            "secretsmanager:DescribeSecret",
            "secretsmanager:ListSecrets",
            "secretsmanager:ListSecretVersionIds",
          ],
          Effect: "Allow",
          Resource: [
            `arn:aws:secretsmanager:${region}:${accountId}:secret:apigee-aexp-credentials*`,
          ],
        },
      ],
      Version: "2012-10-17",
    },
  });

  new aws.lambda.EventSourceMapping(
    "sanction-screening-event-source-mapping",
    {
      eventSourceArn: sanctionScreeningQueue.arn,
      functionName: sanctionScreeningLambda.arn.apply((v) => `${v}:stable`),
      batchSize: 20,
      maximumBatchingWindowInSeconds: 30,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
    },
    {
      dependsOn: [
        sanctionScreeningLambdaSqsPolicy,
        sanctionScreeningQueue,
        sanctionScreeningLambda,
      ],
    },
  );

  new aws.iam.RolePolicy("main-lambda-sanction-screening-send-policy", {
    role: serviceLambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueUrl", "sqs:GetQueueAttributes"],
          Resource: sanctionScreeningQueue.arn,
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

  sanctionScreeningLambdaResponse.attach(lambdaDynamoDBPermission(eventStoreTable));

  return true;
};
