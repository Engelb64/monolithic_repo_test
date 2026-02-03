import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, dopplerValues, env } from "@core/pulumi";

import swagger from "../../../apps/travel/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const devServiceAccountId = cfg.require("devServiceAccountId");
const travelPoliciesSyncRuleEnabled = cfg.getBoolean("travelPoliciesSyncRuleEnabled");
const tripSyncRuleEnabled = cfg.getBoolean("tripSyncRuleEnabled");
const bookingRematchRuleEnabled = cfg.getBoolean("bookingRematchRuleEnabled");
const travelPoliciesSyncRuleRate = cfg.get("travelPoliciesSyncRuleRate");
const tripSyncRuleRate = cfg.get("tripSyncRuleRate");
const spotnanaBookingRematchRuleRate = cfg.get("spotnanaBookingRematchRuleRate");

// TODO: What are these for?
// const bookingMetricsRuleEnabled = cfg.getBoolean("bookingMetricsRuleEnabled");
// const bookingMetricsRuleRate = cfg.get("bookingMetricsRuleRate");

const bookingMetricsBucket = cfg.get("bookingMetricsBucket");

export = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    FRONTEGG_API_CLIENT_ID,
    FRONTEGG_API_KEY,
    FRONTEGG_API_GATEWAY_URL,
  } = dopplerValues(
    "FEATURE_FLAGS_SDK_KEY",
    "FRONTEGG_API_CLIENT_ID",
    "FRONTEGG_API_KEY",
    "FRONTEGG_API_GATEWAY_URL",
  );

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "travel",
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
      FEATURE_FLAGS_SDK_KEY,
      FRONTEGG_API_CLIENT_ID,
      FRONTEGG_API_KEY,
      FRONTEGG_API_GATEWAY_URL,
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

  new aws.iam.RolePolicy("invoke-expenses-lambdas-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-merchants-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:merchants-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("users-mapping-table-for-authorizer", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("feature-toggles-table-for-authorizer", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:BatchGetItem"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-cards-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:cards-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-organizations-lambdas-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-users-lambdas-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-receipts-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:receipts-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-utils-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:utils-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });

  const spotnanaOrgTripSyncRule = new aws.cloudwatch.EventRule(
    "spotnana-org-trip-sync-event-bridge-event",
    {
      isEnabled: tripSyncRuleEnabled,
      name: `travel-v3-0-${environment}-SpotnanaOrgTripSyncEventBridgeEvent`,
      scheduleExpression: tripSyncRuleRate,
    },
  );
  new aws.lambda.Permission(
    "invoke-spotnana-org-trip-sync-event",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: spotnanaOrgTripSyncRule.arn,
    },
    {
      dependsOn: spotnanaOrgTripSyncRule,
    },
  );
  new aws.cloudwatch.EventTarget(
    "spotnana-org-trip-sync-rule-target",
    {
      rule: spotnanaOrgTripSyncRule.name,
      input: JSON.stringify({ action: "TriggerOrgTripSync-Spotnana", source: "EventBridge" }),
      arn: lambda.arn.apply((v) => `${v}:stable`),
      targetId: `travel-v3-0-${environment}`,
    },
    {
      parent: spotnanaOrgTripSyncRule,
      dependsOn: spotnanaOrgTripSyncRule,
      deleteBeforeReplace: true,
    },
  );
  const spotnanaBookingRematchRule = new aws.cloudwatch.EventRule(
    "spotnana-booking-rematch-event-bridge-event",
    {
      isEnabled: bookingRematchRuleEnabled,
      name: `travel-v3-0-${environment}-spotnanaBookingRematchEventBridgeEvent`,
      scheduleExpression: spotnanaBookingRematchRuleRate,
    },
  );
  new aws.lambda.Permission(
    "invoke-spotnana-booking-rematch-event",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: spotnanaBookingRematchRule.arn,
    },
    {
      dependsOn: spotnanaBookingRematchRule,
    },
  );
  new aws.cloudwatch.EventTarget(
    "spotnana-booking-rematch-rule-target",
    {
      rule: spotnanaBookingRematchRule.name,
      input: JSON.stringify({
        action: "TriggerBookingRematch-Spotnana",
        source: "EventBridge",
        tmc: "spotnana",
      }),
      arn: lambda.arn.apply((v) => `${v}:stable`),
      targetId: `travel-v3-0-${environment}`,
    },
    {
      parent: spotnanaBookingRematchRule,
      dependsOn: spotnanaBookingRematchRule,
      deleteBeforeReplace: true,
    },
  );
  const spotnanaOrgTravelPoliciesSyncRule = new aws.cloudwatch.EventRule(
    "spotnana-org-travel-policies-sync-event-bridge-event",
    {
      isEnabled: travelPoliciesSyncRuleEnabled,
      name: `travel-v3-0-${environment}-SpotnanaOrgTravelPoliciesSyncEvent`,
      scheduleExpression: travelPoliciesSyncRuleRate,
    },
  );
  new aws.lambda.Permission(
    "invoke-spotnana-org-travel-policies-sync-event",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: spotnanaOrgTravelPoliciesSyncRule.arn,
    },
    {
      dependsOn: spotnanaOrgTravelPoliciesSyncRule,
    },
  );
  new aws.cloudwatch.EventTarget(
    "spotnana-org-travel-policies-sync-rule-target",
    {
      rule: spotnanaOrgTravelPoliciesSyncRule.name,
      input: JSON.stringify({
        action: "TriggerOrgTravelPoliciesSync-Spotnana",
        source: "EventBridge",
      }),
      arn: lambda.arn.apply((v) => `${v}:stable`),
      targetId: `travel-v3-0-${environment}`,
    },
    {
      parent: spotnanaOrgTravelPoliciesSyncRule,
      dependsOn: spotnanaOrgTravelPoliciesSyncRule,
      deleteBeforeReplace: true,
    },
  );

  new aws.lambda.EventSourceMapping("sqstmc-travel-policies-org-sync-event-stream-listener", {
    batchSize: 1,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-travel-policies-org-sync-processor`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.EventSourceMapping("sqstmc-trip-org-sync-event-stream-listener", {
    batchSize: 1,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-org-sync-processor`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.EventSourceMapping("sqs-travel-task-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-travel-tasks`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.EventSourceMapping("sqstmc-trip-details-sync-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-details-sync-processor`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.EventSourceMapping("sqs-tmc-receipt-event-stream-listener", {
    batchSize: 5,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-receipt`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.iam.RolePolicy("sqs-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-userchange-dlq.fifo`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-travel-tasks`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-org-sync-processor`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-org-sync-dlq`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-details-sync-processor`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-trips-details-sync-dlq`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-travel-policies-org-sync-processor`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-travel-policies-org-sync-dlq`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-expenses-processor`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-receipt`,
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-tmc-receipt-dlq`,
          ],
        },
      ],
    },
  });
  for (const eventType of ["create", "update"]) {
    new aws.sns.TopicSubscription(`sns-subscription-rule-${eventType}`, {
      topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-${eventType}-${environment}`,
      protocol: "lambda",
      endpoint: lambda.arn.apply((v) => `${v}:stable`),
    });
    new aws.lambda.Permission(`rule-${eventType}-sns-lambda-invoke-permission`, {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-${eventType}-${environment}`,
    });
  }
  new aws.sns.TopicSubscription("sns-subscription-update-org", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-organization-upsert-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.sns.TopicSubscription("sns-subscription-cost-center-create", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("cost-center-create-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-create-${environment}`,
  });
  new aws.lambda.Permission("rename-cost-center-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-rename-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-rename-cost-center", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-rename-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-cost-center-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-update-cost-center", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-org-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-organization-upsert-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-patch-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-patch-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("patch-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-patch-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-create-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("create-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-update-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-update-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-delete-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-delete-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("delete-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-delete-${environment}`,
  });
  new aws.sns.TopicSubscription("subscribe-to-tmc-receipt-event", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-tmc-receipt-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.sns.TopicSubscription("subscribe-to-expense-level-2-data-matched", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-level2datamatched-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("tmc-policies-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-tmc-policies-${environment}`,
  });
  new aws.sns.TopicSubscription("subscribe-to-tmc-policies-event", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-tmc-policies-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("expense-level-2-data-matched-topic-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-level2datamatched-${environment}`,
  });
  new aws.iam.RolePolicy("event-bus-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [`arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}`],
        },
        {
          Effect: "Allow",
          Action: ["dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/EventStore_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-write-s3-reports-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${bookingMetricsBucket}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject", "s3:CopyObject"],
          Resource: [`arn:aws:s3:::${bookingMetricsBucket}/${environment}/travel-metrics/*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-emails-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:emails-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-mongo-config-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/mongodb.json`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-get-config-file-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/elastic/travel-elastic-config.json`],
        },
      ],
    },
  });

  for (const eventType of ["adjustamount", "batch", "create", "delete", "settle", "update"]) {
    new aws.sns.TopicSubscription(`sns-subscription-expense-${eventType}`, {
      topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-${eventType}-${environment}`,
      protocol: "lambda",
      endpoint: lambda.arn.apply((v) => `${v}:stable`),
    });
    new aws.lambda.Permission(`expense-${eventType}-sns-lambda-invoke-permission`, {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-${eventType}-${environment}`,
    });
  }

  new aws.iam.RolePolicy("invoke-cost-centers-lambdas-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:costcenters-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.sns.TopicSubscription("sns-subscription-update-spenders-to-cost-center", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-spenders-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-spenders-to-cost-center-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-update-spenders-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-cost-center-add-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-adduser-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("cost-center-add-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-adduser-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-cost-center-remove-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-removeuser-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("cost-center-remove-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-removeuser-${environment}`,
  });
  new aws.iam.RolePolicy("invoke-oauth-lambdas-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            lambda.arn,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:oauth-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("secret-manager-access", {
    role: lambdaRole.name,
    policy: {
      Statement: [
        {
          Action: ["secretsmanager:GetSecretValue"],
          Effect: "Allow",
          Resource: [
            `arn:aws:secretsmanager:${awsRegion}:${accountId}:secret:tmc-access-key.${environment}.*`,
            // amadeus.client and amadeus.client.test
            `arn:aws:secretsmanager:${awsRegion}:${accountId}:secret:amadeus.client*`,
          ],
        },
      ],
      Version: "2012-10-17",
    },
  });
};
