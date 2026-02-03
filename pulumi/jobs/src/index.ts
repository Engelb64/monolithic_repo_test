import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/jobs/src/swagger.json";

const cfg = new pulumi.Config();

const devServiceAccountId = cfg.require("devServiceAccountId") as string;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const virtualCardsBucket = cfg.require("virtualCardsBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "jobs",
    lambdaMemorySize: 1024,
    lambdaTimeout: 900,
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
  });

  new aws.iam.RolePolicy("users-mapping-table-for-authorizer", {
    role: lambdaRole.id,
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

  new aws.iam.RolePolicy("cards-table-query-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Cards_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Cards_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("feature-toggles-table-for-authorizer", {
    role: lambdaRole.id,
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

  new aws.iam.RolePolicy("sqs-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${environment}-job-in-queue-v3-e427e-8942-4485-b9cd`,
            `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${environment}-importer-queue-v3-e427e-8942-4485-b9cd`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-job-results-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5`,
            `arn:aws:s3:::cid-${environment}-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5/*`,
            `arn:aws:s3:::${configBucket}/feature-toggles.json`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("jobs-read-write-test-orgs-bucket", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject"],
          Resource: ["arn:aws:s3:::test-orgs-bucket/*"],
        },
      ],
    },
  });

  new aws.lambda.Permission("job-update-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-job-update-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-create-job", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-job-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("create-job-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-job-create-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-update-job", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-job-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-form-activate", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-form-activate-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("form-activate-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-form-activate-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-reporter-job-status-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-reporter-jobstatusupdate-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-approve-event", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-approve-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.iam.RolePolicy("sns-sftp-publish-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:eventbus-sftp-event-${environment}`],
        },
      ],
    },
  });

  new aws.lambda.Permission("sftp-event-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-sftp-event-${environment}`,
  });

  new aws.lambda.Permission("expense-approve-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-approve-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-expense-lock-event", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-lock-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("expense-lock-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-expense-lock-${environment}`,
  });

  new aws.lambda.Permission("job-reporter-status-update-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-reporter-jobstatusupdate-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-erp-connectors-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:erpconnectors-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-expenses-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-forms-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:forms-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-cards-lambda-policy", {
    role: lambdaRole.id,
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

  new aws.iam.RolePolicy("invoke-notifications-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:notifications-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-policies-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:policies-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-utils-lambda-policy", {
    role: lambdaRole.id,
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

  new aws.iam.RolePolicy("invoke-cost-centers-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:costcenters-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-database-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Jobs_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Jobs_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("virtual-cards-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${virtualCardsBucket}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:PutObject"],
          Resource: [`arn:aws:s3:::${virtualCardsBucket}`, `arn:aws:s3:::${virtualCardsBucket}/*`],
        },
      ],
    },
  });

  const triggerVirtualCardsExportRule = new aws.cloudwatch.EventRule(
    "trigger-virtual-cards-export-rule",
    {
      description: "A rule that triggers virtual cards export",
      isEnabled: environment === "prod",
      name: `TriggerVirtualCardsExport-${environment}`,
      scheduleExpression: "cron(0 10 ? * SUN *)",
    },
  );

  new aws.lambda.Permission("trigger-virtual-cards-export-rule-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: triggerVirtualCardsExportRule.arn,
  });

  new aws.cloudwatch.EventTarget("trigger-virtual-cards-export-rule-target", {
    rule: triggerVirtualCardsExportRule.name,
    input: JSON.stringify({
      action: "exportVirtualCards",
      data: { audience: ["centeridsupport@corpay.com", "support@getcenter.com"] },
    }),
    arn: lambda.arn.apply((v) => `${v}:stable`),
    targetId: `Jobs-v3-0-${environment}`,
  });

  const triggerRemindersCheckRule = new aws.cloudwatch.EventRule("trigger-reminders-check-rule", {
    description: "A rule that triggers reminders notifications",
    name: `TriggerRemindersCheck-${environment}`,
    scheduleExpression: "cron(0 13 * * ? *)",
  });

  new aws.lambda.Permission("trigger-reminders-check-rule-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: triggerRemindersCheckRule.arn,
  });

  new aws.cloudwatch.EventTarget("trigger-reminders-check-rule-target", {
    rule: triggerRemindersCheckRule.name,
    input: JSON.stringify({
      action: "notificationCheck",
      types: ["SUBMITTAL_REMINDERS", "APPROVAL_REMINDERS"],
    }),
    arn: lambda.arn.apply((v) => `${v}:stable`),
    targetId: `Jobs-v3-0-${environment}`,
  });

  const triggerLowAmountCheckRule = new aws.cloudwatch.EventRule("trigger-low-amount-check-rule", {
    description: "A rule that triggers low amount notifications",
    name: `TriggerLowAmountCheck-${environment}`,
    scheduleExpression: "cron(0 12 * * ? *)",
  });

  new aws.lambda.Permission("trigger-low-amount-check-rule-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: triggerLowAmountCheckRule.arn,
  });

  new aws.cloudwatch.EventTarget("trigger-low-amount-check-rule-target", {
    rule: triggerLowAmountCheckRule.name,
    input: JSON.stringify({
      action: "notificationCheck",
      types: ["LOW_CARD_BALANCE", "LOW_PROGRAM_FUNDS"],
    }),
    arn: lambda.arn.apply((v) => `${v}:stable`),
    targetId: `Jobs-v3-0-${environment}`,
  });

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });

  const triggerCardBalanceResetRule = new aws.cloudwatch.EventRule(
    "trigger-card-balance-reset-rule",
    {
      description:
        "A rule that triggers card balance reset by calling card details endpoint in Corpay for each active card",
      name: `TriggerCardBalanceReset-${environment}`,
      scheduleExpression: "cron(0 7 1 * ? *)",
    },
  );

  new aws.lambda.Permission("trigger-card-balance-reset-rule-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "events.amazonaws.com",
    sourceArn: triggerCardBalanceResetRule.arn,
  });

  new aws.cloudwatch.EventTarget("trigger-card-balance-reset-rule-target", {
    rule: triggerCardBalanceResetRule.name,
    input: JSON.stringify({
      action: "cardBalanceSync",
    }),
    arn: lambda.arn.apply((v) => `${v}:stable`),
    targetId: `Jobs-v3-0-${environment}`,
  });
};
