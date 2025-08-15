import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  CloudDashboardBuilder,
  createServiceLambdaResources,
  DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS,
  env,
} from "@core/pulumi";

import swagger from "../../../apps/expenses/src/service/swagger.json";
import {
  createBulkActionsResources,
  EXPENSES_BULK_ACTIONS_DASHBOARD_NAME,
  type BulkActionsProps,
} from "./bulk-actions";
import {
  createExpenseTypeRecommenderDataResources,
  type ExpenseTypeRecommenderDataProps,
} from "./expense-type-recommender";
import * as IAM from "./IAM";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}

const EXPENSES_LAMBDA_FILE_CODE_PATH = "service";

const { region } = aws.config;
const slot = env.PULUMI_STAGE;
const code = "expenses";
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { FEATURE_FLAGS_SDK_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }
  const { lambda, lambdaRole, arn } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CIRCUIT_BREAKER_TIME_PERIOD: 10,
      CIRCUIT_BREAKER_NUMBER_OF_EVENTS: 10,
      CIRCUIT_BREAKER_IDENTICAL_EVENTS_THRESHOLD: 45,
      CID_ALLOW_SNS_REDIRECT: "true",
      CID_SEMAPHORE_TTL: 5,
      CID_LOG_LEVEL: "info",
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot,
    slotDomain,
    code,
    lambdaMemorySize: 2048,
    datadogMonitors: {
      [DATADOG_LAMBDA_METRIC_TYPE_CONCURRENT_EXECUTIONS]: {
        enabled: true,
        monitorThresholds: { critical: "2000", warning: "1500" },
      },
    },
    restConfig: {
      apiKeySource: "HEADER",
      endpointConfiguration: {
        types: "EDGE",
      },
      minimumCompressionSize: "500",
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
    codePath: EXPENSES_LAMBDA_FILE_CODE_PATH,
  });

  const { id: lambdaRoleId } = lambdaRole;

  IAM.apply(lambda, lambdaRoleId);

  new aws.sns.TopicSubscription("sns-subscription-expense-level-2-data-matched", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-level2datamatched-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-add-comment", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-addcomment-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("expense-add-flag-topic", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-addflag-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("expense-adjust-amount-topic", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-adjustamount-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-approve", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-approve-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-batch", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-batch-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-create", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-delete", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-delete-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-lock", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-lock-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-post", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-post-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-reject", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-reject-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-remove-flag", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-removeflag-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-send-back", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-sendback-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-set-approver", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-setapprover-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-settle", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-settle-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-submit", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-submit-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-update", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-expense-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-booking-created", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-booking-created-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-booking-updated", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-booking-updated-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-reimbursement-status", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-reimbursement-status-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("subscribe-to-receipt-attach-event", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-attach-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("subscribe-to-receipt-detach-event", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-detach-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("subscribe-to-receipt-detach-last-event", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-receipt-detachlast-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("subscribe-to-update-user-event", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-user-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-list-item-update", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-listitem-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.EventSourceMapping(
    "expenses-queue-event-stream-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: `arn:aws:sqs:${region}:${accountId}:cid-${environment}-expenses-processor`,
      functionName: lambda.arn.apply((v: string) => `${v}:stable`),
    },
    {
      dependsOn: lambda,
    },
  );

  new aws.sns.TopicSubscription("subscribe-to-web-hooks-transaction-event", {
    topic: `arn:aws:sns:${region}:${accountId}:card-transaction-${environment}`,
    protocol: "lambda",
    redrivePolicy: `{"deadLetterTargetArn":"arn:aws:sqs:${region}:${accountId}:card-transaction-${environment}-dlq"}`,
    endpoint: lambda.arn.apply((v: string) => `${v}:stable`),
  });

  new aws.sqs.QueuePolicy("expenses-receipt-generator-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [
            `arn:aws:sqs:${region}:${accountId}:receipts-automation-data-processor_${environment}`,
          ],
        },
      ],
    },
    queueUrl: `https://sqs.${region}.amazonaws.com/${accountId}/receipts-automation-generator_${environment}`,
  });

  new aws.iam.RolePolicy("expenses-sqs-tinybird", {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [
            `arn:aws:sqs:${region}:${accountId}:cid-${environment}-tinybird-expenses-queue`,
            `arn:aws:sqs:${region}:${accountId}:receipts-automation-data-processor_${environment}`,
          ],
        },
      ],
    },
  });
  const cloudDashboardBuilder: CloudDashboardBuilder = new CloudDashboardBuilder(
    EXPENSES_BULK_ACTIONS_DASHBOARD_NAME,
    region,
    accountId,
    serviceName,
    environment,
  );

  const bulkActionsConfig: BulkActionsProps = {
    region,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    cloudDashboardBuilder,
    serviceLambdaArn: arn,
    serviceLambdaRoleId: lambdaRoleId,
  };

  const expenseTypeRecommenderConfig: ExpenseTypeRecommenderDataProps = {
    region,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
  };

  try {
    await createExpenseTypeRecommenderDataResources(expenseTypeRecommenderConfig);
  } catch (error) {
    console.error(
      `Error occurred during expense type recommender resources creation: ${String(error)}`,
    );
  }

  try {
    await createBulkActionsResources(bulkActionsConfig);
    cloudDashboardBuilder.build();
  } catch (error) {
    console.error(`Error occurred during bulk actions resources creation: ${String(error)}`);
  }
};
