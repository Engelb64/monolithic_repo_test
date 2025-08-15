import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  createCloudLambda,
  createCloudQueue,
  createServiceLambdaResources,
  DB_ACTION_READ,
  dbStreamEventStream,
  env,
  getOutputValue,
  invokeLambdaPermission,
  lambdaQueueSubscription,
  ProjectName,
  queueTopicSubscription,
  secretsManagerGetValuePermission,
  SQS_ACTION_CHANGE_MESSAGE_VISIBILITY,
  SQS_ACTION_DELETE_MESSAGE,
  SQS_ACTION_GET_QUEUE_ATTRIBUTES,
  SQS_ACTION_GET_QUEUE_URL,
  SQS_ACTION_RECEIVE_MESSAGE,
  SQS_ACTION_SEND_MESSAGE,
  SQS_PUBLISH_ACTIONS,
  sqsQueuePermission,
  type TSharedResourcesOutputs,
  type TSQSTopicRefs,
} from "@core/pulumi";

import swagger from "../../../apps/cards/src/service/swagger.json";

/** Path inside of src/* that holds the legacy LambdaAPI cards service code */
const CARDS_LAMBDA_FILE_CODE_PATH = "service";

const cfg = new pulumi.Config();
const { region } = aws.config;
const code = "cards";
const current = aws.getCallerIdentity({});
const configBucket = cfg.require("configBucket") as string;
const cardSchedulesBucket = cfg.require("cardSchedulesBucket") as string;
const environment = cfg.require("env") as string;
const serviceName = cfg.require("serviceName") as string;
const slot = env.PULUMI_STAGE;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string, 10);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const devServiceAccountId = cfg.get("devServiceAccountId")!;

type TCardsPulumiOutput = {
  cardsApplyTemplateChangesQueue: TSQSTopicRefs;
  cardsCardTemplateChangedQueue: TSQSTopicRefs;
  cardsProcessorQueue: TSQSTopicRefs;
  cardsTemplateIDChangedQueue: TSQSTopicRefs;
};

export = async (): Promise<TCardsPulumiOutput> => {
  const { FEATURE_FLAGS_SDK_KEY, METRICS_API_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  if (!METRICS_API_KEY) {
    throw new Error(
      "METRICS_API_KEY environment variable is not set. This should come from doppler",
    );
  }

  const accountId = await current.then((curr) => curr.accountId);

  const serviceLambda = await createServiceLambdaResources({
    region,
    accountId,
    serviceName: "cards",
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot,
    code,
    lambdaMemorySize: 2048,
    codePath: CARDS_LAMBDA_FILE_CODE_PATH,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
      CIRCUIT_BREAKER_TIME_PERIOD: 10,
      CIRCUIT_BREAKER_NUMBER_OF_EVENTS: 10,
      CIRCUIT_BREAKER_IDENTICAL_EVENTS_THRESHOLD: 45,
      FEATURE_FLAGS_SDK_KEY,
      METRICS_API_KEY,
      CARD_SCHEDULES_BUCKET: cardSchedulesBucket,
    },
    stageConfig: {
      cacheTtlInSeconds: 300,
      dataTraceEnabled: true,
      loggingLevel: "INFO",
      requireAuthorizationForCacheControl: true,
      throttlingBurstLimit: 5000,
      throttlingRateLimit: 10000,
      unauthorizedCacheControlHeaderStrategy: "SUCCEED_WITH_RESPONSE_HEADER",
      metricsEnabled: environment === "prod",
    },
    restConfig: {
      apiKeySource: "HEADER",
      endpointConfiguration: {
        types: "EDGE",
      },
      minimumCompressionSize: "500",
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-update-user", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-user-update-${environment}`,
    protocol: "lambda",
    endpoint: `${serviceLambda.arn}:stable`,
  });
  new aws.sns.TopicSubscription("sns-subscription-card-change", {
    topic: `arn:aws:sns:${region}:${accountId}:card-change-${environment}`,
    protocol: "lambda",
    endpoint: `${serviceLambda.arn}:stable`,
    redrivePolicy: JSON.stringify({
      deadLetterTargetArn: `arn:aws:sqs:${region}:${accountId}:card-change-${environment}-dlq`,
    }),
  });
  new aws.lambda.Permission("card-change-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: `${serviceLambda.arn}:stable`,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:card-change-${environment}`,
    qualifier: "stable",
  });
  new aws.sns.TopicSubscription("sns-subscription-patch-user", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-user-patch-${environment}`,
    protocol: "lambda",
    endpoint: `${serviceLambda.arn}:stable`,
  });
  new aws.lambda.Permission("patch-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: `${serviceLambda.arn}:stable`,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-user-patch-${environment}`,
    qualifier: "stable",
  });
  new aws.sns.TopicSubscription("sns-subscription-update-org", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-organization-upsert-${environment}`,
    protocol: "lambda",
    endpoint: `${serviceLambda.arn}:stable`,
  });
  new aws.lambda.Permission("update-org-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: `${serviceLambda.arn}:stable`,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-upsert-${environment}`,
    qualifier: "stable",
  });
  new aws.lambda.Permission("update-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: `${serviceLambda.arn}:stable`,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-user-update-${environment}`,
    qualifier: "stable",
  });
  new aws.iam.RolePolicy("invoke-event-scheduler-lambda-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:event-scheduler-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: serviceLambda.role.name,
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
  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-card-templates-lambda-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:card-templates-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-card-programs-lambda-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:cardprograms-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-utils-lambda-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}*`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-database-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/Cards_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/Cards_${environment}/index/*`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
            `arn:aws:dynamodb:${region}:${accountId}:table/card-templates-CardTemplates_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/card-templates-CardTemplates_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-i-2-c-notifications-table-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/i2cNotifications`,
            `arn:aws:dynamodb:${region}:${accountId}:table/i2cNotifications/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-get-config-files-policy", {
    role: serviceLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/i2c-PIN-key.json`,
            `arn:aws:s3:::${configBucket}/i2c-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/comdata-config.json`,
            `arn:aws:s3:::${configBucket}/comdata-proxy-access.json`,
          ],
        },
      ],
    },
  });
  new aws.cloudwatch.EventRule("cloud-watch-event", {
    name: `CheckStuckCards-${environment}`,
    description: "CheckStuckCards Lambda trigger event",
    isEnabled: environment === "prod",
    scheduleExpression: "cron(0 0 ? * * *)",
  });

  const dailySendEmailRemindersEventRule = new aws.cloudwatch.EventRule(
    "cloud-watch-emails-event",
    {
      name: `SendScheduledEventReminders-${environment}`,
      description: "SendScheduledEventReminders Lambda trigger event",
      isEnabled: true,
      scheduleExpression: "cron(0 13 * * ? *)",
    },
  );

  new aws.lambda.Permission("invoke-daily-email-reminder-event", {
    action: "lambda:InvokeFunction",
    function: serviceLambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: dailySendEmailRemindersEventRule.arn,
  });

  new aws.cloudwatch.EventTarget("daily-email-reminder-rule-target", {
    rule: dailySendEmailRemindersEventRule.name,
    input: JSON.stringify({
      action: "SendScheduledEventReminders",
      source: "EventBridge",
    }),
    arn: `${serviceLambda.arn}:stable`,
    targetId: `cards-email-reminders-event-${environment}`,
  });

  new aws.sns.TopicSubscription("subscribe-to-web-hooks-transaction-event", {
    endpoint: `arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}:stable`,
    protocol: "lambda",
    redrivePolicy: JSON.stringify({
      deadLetterTargetArn: `arn:aws:sqs:${region}:${accountId}:card-transaction-balance-update-${environment}-dlq`,
    }),
    topic: `arn:aws:sns:${region}:${accountId}:card-transaction-${environment}`,
  });

  new aws.lambda.Permission("invoke-lambda-on-web-hooks-transaction-event", {
    action: "lambda:InvokeFunction",
    function: `${serviceLambda.arn}:stable`,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${region}:${accountId}:card-transaction-${environment}`,
    qualifier: "stable",
  });

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: serviceLambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });

  // This should be ported over to use the createDynamoTable function defined in the Pulumi package, however,
  // in said package GSIs are built using a standard format, which this legacy code does not follow.
  // Because of this we'll define the table, its attributes, and policy attachments manually.

  const cardsTable = new aws.dynamodb.Table(
    `Cards_${environment}`,
    {
      deletionProtectionEnabled: true,
      attributes: [
        {
          name: "timeStamp",
          type: "S",
        },
        {
          name: "ID",
          type: "S",
        },
        {
          name: "cardProgramInstanceID",
          type: "S",
        },
        {
          name: "cardholderID",
          type: "S",
        },
        {
          name: "defaultCostCenterID",
          type: "S",
        },
        {
          name: "cardReferenceID",
          type: "S",
        },
        {
          name: "cardFormat",
          type: "S",
        },
        {
          name: "isProvisioning",
          type: "S",
        },
        {
          name: "statusCode",
          type: "S",
        },
        {
          name: "templateID",
          type: "S",
        },
      ],
      streamEnabled: true,
      streamViewType: "NEW_AND_OLD_IMAGES",
      billingMode: "PAY_PER_REQUEST",
      globalSecondaryIndexes: [
        {
          hashKey: "statusCode",
          name: "statusCode-index",
          projectionType: "ALL",
        },
        {
          hashKey: "isProvisioning",
          name: "isProvisioning-timeStamp-index",
          projectionType: "ALL",
          rangeKey: "timeStamp",
        },
        {
          hashKey: "cardProgramInstanceID",
          name: "cardProgramInstanceID-index",
          projectionType: "ALL",
        },
        {
          hashKey: "cardProgramInstanceID",
          name: "cardProgramInstanceID-defaultCostCenterID-index",
          projectionType: "ALL",
          rangeKey: "defaultCostCenterID",
        },
        {
          hashKey: "cardholderID",
          name: "cardholderID-index",
          projectionType: "ALL",
        },
        {
          hashKey: "ID",
          name: "ID-index",
          projectionType: "ALL",
        },
        {
          hashKey: "cardFormat",
          name: "cardFormat-timeStamp-index",
          projectionType: "ALL",
          rangeKey: "timeStamp",
        },
        {
          hashKey: "templateID",
          rangeKey: "statusCode",
          name: "templateID-statusCode-index",
          nonKeyAttributes: ["ID", "orgID", "cardReferenceID"],
          projectionType: "INCLUDE",
        },
      ],
      hashKey: "cardReferenceID",
      name: `Cards_${environment}`,
      pointInTimeRecovery: {
        enabled: environment === "prod",
      },
      tags: {
        env: environment,
      },
      ttl: {
        attributeName: "",
      },
    },
    {
      protect: true,
      retainOnDelete: true,
    },
  );

  const cardsDynamoEventsBucket = new aws.s3.Bucket(
    "cards-dynamo-events-bucket",
    {
      bucket: `cards-dynamo-events-${environment}`,
    },
    {
      protect: true,
      retainOnDelete: true,
    },
  );

  const { cdcCardsSNSTopic, cdcCardTemplatesSNSTopic, cdcUserModifiedSNSTopic } =
    (await getOutputValue<TSharedResourcesOutputs["cdc"]>(ProjectName.shared, "cdc"))!;

  const { lambda: cdcLambda, role: cdcLambdaRole } = await createCloudLambda({
    code,
    codePath: "handlers/cdc/cdcCards",
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    name: "cdc-cards-lambda",
    serviceName: "cards",
    slot,
    slotsCount,
    oldNames: ["dynamo-stream-to-s3"],
    environmentVariables: {
      CDC_CARDS_SNS_ARN: cdcCardsSNSTopic.arn,
      CDC_CARDS_S3_BUCKET: cardsDynamoEventsBucket.bucket,
    },
  });

  const cdcLambdaRolePolicy = new aws.iam.RolePolicy(
    "cdc-cards-lambda-role-policy",
    {
      role: cdcLambdaRole.id,
      policy: {
        Version: AWS_API_VERSION,
        Statement: [
          {
            Effect: "Allow",
            Action: [
              "dynamodb:DescribeStream",
              "dynamodb:GetRecords",
              "dynamodb:GetShardIterator",
              "dynamodb:ListStreams",
            ],
            Resource: [cardsTable.arn, pulumi.interpolate`${cardsTable.arn}/*`],
          },
          {
            Effect: "Allow",
            Action: ["s3:ListBucket", "s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
            Resource: [
              cardsDynamoEventsBucket.arn,
              pulumi.interpolate`${cardsDynamoEventsBucket.arn}/*`,
            ],
          },
          {
            Effect: "Allow",
            Action: ["sns:Publish"],
            Resource: [cdcCardsSNSTopic.arn],
          },
        ],
      },
    },
    {
      dependsOn: [cardsDynamoEventsBucket],
      aliases: [{ name: "lambda-dynamo-access" }, { name: "cards-dynamo-events-bucket-policy" }],
    },
  );

  dbStreamEventStream({
    mappingName: "cdc-cards-dynamo-eventsource",
    tableStreamArn: cardsTable.streamArn, // the ARN of the DynamoDB Stream
    lambdaArn: cdcLambda.id.apply((v) => `${v}:stable`),
    dependsOn: [cdcLambda, cdcLambdaRolePolicy],
    oldNames: ["cardsStreamEventSourceMapping"],
  });

  const cardsTemplateIDChangedQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "template-changed",
  }).attach(
    queueTopicSubscription({
      topic: cdcCardsSNSTopic,
      filterPolicy: {
        // We only need certain events
        relevantEvents: {
          templateID: [{ exists: true }],
        },
      },
      filterPolicyScope: "MessageBody",
    }),
  );

  const cardsCardTemplateChangedQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "cardtemplate-changed",
  }).attach(
    queueTopicSubscription({
      topic: cdcCardTemplatesSNSTopic,
    }),
  );

  const cardsApplyTemplateChangesQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "apply-template-changes",
  });

  const cardsProcessorQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "processor",
  });

  serviceLambda.attach(
    lambdaQueueSubscription({
      queue: cardsTemplateIDChangedQueue,
      slot: "stable",
    }),
    lambdaQueueSubscription({
      queue: cardsCardTemplateChangedQueue,
      slot: "stable",
    }),
    lambdaQueueSubscription({
      queue: cardsApplyTemplateChangesQueue,
      slot: "stable",
    }),
  );

  new aws.iam.RolePolicy(
    "snow-dynamo-events-bucket-snowflake-policy",
    {
      role: "snowflake-role-prod",
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["s3:GetObject", "s3:GetObjectVersion", "s3:ListBucket"],
            Resource: [
              cardsDynamoEventsBucket.arn,
              pulumi.interpolate`${cardsDynamoEventsBucket.arn}/*`,
            ],
          },
        ],
      },
    },
    { dependsOn: [cardsDynamoEventsBucket] },
  );

  new aws.iam.RolePolicy("invoke-emails-lambdas-policy", {
    role: serviceLambda.role.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:emails-v3-0-${environment}*`],
        },
      ],
    },
  });

  sqsQueuePermission({
    policyName: `sqs-cards-processor-publish-policy_${environment}`,
    role: serviceLambda.role,
    queue: cardsProcessorQueue,
    effect: "Allow",
    actions: [
      SQS_ACTION_CHANGE_MESSAGE_VISIBILITY,
      SQS_ACTION_DELETE_MESSAGE,
      SQS_ACTION_GET_QUEUE_ATTRIBUTES,
      SQS_ACTION_GET_QUEUE_ATTRIBUTES,
      SQS_ACTION_GET_QUEUE_URL,
      SQS_ACTION_RECEIVE_MESSAGE,
      SQS_ACTION_SEND_MESSAGE,
    ],
  });

  sqsQueuePermission({
    policyName: `sqs-cards-apply-template-changes-publish-policy_${environment}`,
    role: serviceLambda.role,
    queue: cardsApplyTemplateChangesQueue,
    effect: "Allow",
    actions: SQS_PUBLISH_ACTIONS,
  });

  new aws.lambda.EventSourceMapping(
    "cards-processor-event-stream-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: cardsProcessorQueue.arn,
      functionName: `${serviceLambda.arn}:stable`,
    },
    {
      dependsOn: [cardsProcessorQueue.queue],
    },
  );

  new aws.iam.RolePolicy("sqs-send-reminders-cards-policy", {
    role: serviceLambda.role.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: "Allow",
          Action: [SQS_ACTION_SEND_MESSAGE, SQS_ACTION_GET_QUEUE_ATTRIBUTES],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:emails-processor_${environment}`],
        },
        {
          Effect: "Allow",
          Action: [SQS_ACTION_SEND_MESSAGE, SQS_ACTION_GET_QUEUE_ATTRIBUTES],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:notifications-processor_${environment}`],
        },
      ],
    },
  });

  const cardsEventSchedulesBucket = new aws.s3.Bucket(`${cardSchedulesBucket}-bucket`, {
    bucket: `${cardSchedulesBucket}-${environment}`,
  });

  new aws.iam.RolePolicy(
    `${cardSchedulesBucket}-bucket-policy`,
    {
      role: serviceLambda.role.id,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["s3:ListBucket", "s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
            Resource: [
              cardsEventSchedulesBucket.arn,
              pulumi.interpolate`${cardsEventSchedulesBucket.arn}/*`,
            ],
          },
        ],
      },
    },
    { dependsOn: [cardsEventSchedulesBucket] },
  );

  const CARD_CLEANUP_LAMBDA_NAME = "card-cleanup";
  const CARD_CLEANUP_LAMBDA_CODE_PATH = `handlers/${CARD_CLEANUP_LAMBDA_NAME}`;

  const cardCleanupLambda = await createCloudLambda({
    codePath: CARD_CLEANUP_LAMBDA_CODE_PATH,
    name: CARD_CLEANUP_LAMBDA_NAME,
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    environmentVariables: {
      ENV: environment,
      REGION: region || "us-west-2",
      FEATURE_FLAGS_SDK_KEY,
    },
    handler: "index.handler",
    serviceName,
    slot,
    slotsCount,
    code,
    reservedConcurrentExecutions: 100, // Process up to 100 cards/card requests concurrently
  });

  const cardCleanupQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "card-cleanup",
  });

  if (environment === "prod") {
    new aws.cloudwatch.MetricAlarm("card-cleanup-alarm", {
      name: "card-cleanup-alarm",
      alarmDescription: "Monitors cards that are failed to close on user archivation",
      metricName: "ApproximateNumberOfMessagesVisible",
      namespace: "AWS/SQS",
      statistic: "Sum",
      period: 300,
      evaluationPeriods: 1,
      threshold: 1,
      comparisonOperator: "GreaterThanOrEqualToThreshold",
      alarmActions: [],
      dimensions: {
        QueueName: cardCleanupQueue.dlq?.name || "",
      },
    });
  }

  cardCleanupLambda.attach(
    lambdaQueueSubscription({
      queue: cardCleanupQueue,
      batchSize: 1, // Process one card per invocation to utilize retries per card
    }),
  );

  invokeLambdaPermission({
    policyName: "invoke-cards-lambda-policy-card-cleanup",
    role: cardCleanupLambda.role,
    lambdaArn: `arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}`,
  });

  const USER_CLEANUP_DATA_GATHERER_LAMBDA_NAME = "user-cleanup-data-gatherer";
  const USER_CLEANUP_DATA_GATHERER_LAMBDA_CODE_PATH = `handlers/${USER_CLEANUP_DATA_GATHERER_LAMBDA_NAME}`;

  const userCleanupDataGathererLambda = await createCloudLambda({
    codePath: USER_CLEANUP_DATA_GATHERER_LAMBDA_CODE_PATH,
    name: USER_CLEANUP_DATA_GATHERER_LAMBDA_NAME,
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    environmentVariables: {
      ENV: environment,
      REGION: region || "us-west-2",
    },
    handler: "index.handler",
    serviceName,
    slot,
    slotsCount,
    code,
  });

  const userDataGathererQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "user-cleanup-data-gatherer",
  });

  userDataGathererQueue.attach(
    queueTopicSubscription({
      topic: cdcUserModifiedSNSTopic,
      filterPolicyScope: "MessageBody",
      filterPolicy: { changedFields: ["archived"] },
    }),
  );

  userCleanupDataGathererLambda.attach(lambdaQueueSubscription({ queue: userDataGathererQueue }));

  sqsQueuePermission({
    queue: cardCleanupQueue,
    actions: [SQS_ACTION_SEND_MESSAGE],
    policyName: `sqs-${cardCleanupQueue.name}-publish-policy`,
    role: userCleanupDataGathererLambda.role,
  });

  invokeLambdaPermission({
    policyName: "invoke-organizations-lambda-policy-user-cleanup-data-gatherer",
    role: userCleanupDataGathererLambda.role,
    lambdaArn: `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}`,
  });

  new aws.iam.RolePolicy("cards-table-policy-user-cleanup-data-gatherer", {
    role: userCleanupDataGathererLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [...DB_ACTION_READ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/Cards_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/Cards_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("config-table-policy-user-cleanup-data-gatherer", {
    role: userCleanupDataGathererLambda.role.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [...DB_ACTION_READ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/Config_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/Config_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  secretsManagerGetValuePermission({
    policyName: "cards-rest-api-credentials-policy",
    role: serviceLambda.role,
    secretArn: `arn:aws:secretsmanager:${region}:${accountId}:secret:corpay-cards-api.*`,
  });

  return {
    cardsTemplateIDChangedQueue: {
      name: cardsTemplateIDChangedQueue.name,
      arn: cardsTemplateIDChangedQueue.arn,
    },
    cardsApplyTemplateChangesQueue: {
      name: cardsApplyTemplateChangesQueue.name,
      arn: cardsApplyTemplateChangesQueue.arn,
    },
    cardsCardTemplateChangedQueue: {
      name: cardsCardTemplateChangedQueue.name,
      arn: cardsCardTemplateChangedQueue.arn,
    },
    cardsProcessorQueue: {
      name: cardsProcessorQueue.name,
      arn: cardsProcessorQueue.arn,
    },
  };
};
