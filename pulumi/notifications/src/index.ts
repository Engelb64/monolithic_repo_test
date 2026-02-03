import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  awsRegion,
  createCloudQueue,
  createServiceLambdaResources,
  dopplerValue,
  env,
} from "@core/pulumi";

import swagger from "../../../apps/notifications/src/swagger.json";

const cfg = new pulumi.Config();
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const slackErrorsWebHook = cfg.get("slackErrorsWebHook")!;

export = async () => {
  const FEATURE_FLAGS_SDK_KEY = dopplerValue("FEATURE_FLAGS_SDK_KEY");

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_SLACK_ERR_HOOK: slackErrorsWebHook,
      CID_ALLOW_SNS_REDIRECT: "true",
      CID_LOG_LEVEL: "verbose",
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "notifications",
    configBucket,
    baseDomain,
    slotDomain,
    lambdaMemorySize: 1024,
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

  new aws.iam.RolePolicy("lambda-geti-2-c-proxy-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/i2c-proxy-access.json`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sns-publish-to-platform-endpoint-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase_Stage`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/GCM/Firebase_Dev`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS_STAGE`,
            `arn:aws:sns:${awsRegion}:${accountId}:app/APNS/APNS_DEV`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sns-publish-to-notifications-topics", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:emails-send-reminders-${environment}`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-expenses-lambdas-policy", {
    role: lambdaRole.id,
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

  const eventbusTopics = [
    "card-updatecardstatus",
    "card-issuecard",
    "card-ispendingclose",
    "card-createcardapprovalrequest",
    "expense-create",
    "expense-sendnotificationtoapprover",
    "expense-batch",
    "expense-sendback",
    "user-delete",
  ];

  for (const topic of eventbusTopics) {
    new aws.sns.TopicSubscription(`sns-subscription-${topic}`, {
      topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-${topic}-${environment}`,
      protocol: "lambda",
      endpoint: lambda.arn.apply((v) => `${v}:stable`),
    });

    new aws.lambda.Permission(`sns-lambda-invoke-permission-${topic}`, {
      action: "lambda:InvokeFunction",
      function: lambda.arn.apply((v) => `${v}:stable`),
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-${topic}-${environment}`,
    });
  }

  new aws.sns.TopicSubscription("sns-subscription-decline-topic", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:card-transaction-declined-${environment}`,
    protocol: "lambda",
    redrivePolicy: JSON.stringify({
      deadLetterTargetArn: `arn:aws:sqs:${awsRegion}:${accountId}:card-transaction-declined-${environment}-dlq`,
    }),
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("card-transaction-declined-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:card-transaction-declined-${environment}`,
  });

  new aws.iam.RolePolicy("invoke-cards-lambdas-policy", {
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

  new aws.iam.RolePolicy("invoke-emails-lambdas-policy", {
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

  new aws.iam.RolePolicy("invoke-organizations-lambdas-policy", {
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

  new aws.iam.RolePolicy("invoke-users-lambdas-policy", {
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
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Notifications_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Notifications_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-mongo-config-policy", {
    role: lambdaRole.id,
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

  const { queue: notificationProcessorQueue, arn: notificationProcessorQueueArn } =
    createCloudQueue({
      accountId,
      environment,
      region: awsRegion || "us-west-2",
      serviceName,
      name: "processor",
    });

  const rolePolicy = new aws.iam.RolePolicy(`sqs-notification-processor-policy_${environment}`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "sqs:DeleteMessage",
            "sqs:GetQueueUrl",
            "sqs:ChangeMessageVisibility",
            "sqs:ReceiveMessage",
            "sqs:SendMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [notificationProcessorQueueArn],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "notification-processor-event-stream-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: notificationProcessorQueueArn,
      functionName: lambda.arn.apply((v) => `${v}:stable`),
    },
    {
      dependsOn: [notificationProcessorQueue, rolePolicy],
    },
  );
};
