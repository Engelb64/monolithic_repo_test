import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/diagnostic-pack/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const slackWEBHook = cfg.get("slackWEBHook")!;
const slackEDFHook = cfg.get("slackEDFHook")!;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      CID_SLACK_AUTH_TOKEN: "7L7fJXivAM00tgUJQSpkFHcz",
      CID_SLACK_BOT_TOKEN: "xoxb-6805537207-1630585441075-oYbHassa3ecM4nadOezatn9P",
      CID_SLACK_EDF_HOOK: slackEDFHook,
      CID_SLACK_WEB_HOOK: slackWEBHook,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "diagnostic-pack",
    lambdaMemorySize: 1024,
    lambdaTimeout: 30,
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

  new aws.sns.TopicSubscription("sns-subscription-apigw-alarms", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:dri-api-gateway-alarms-${environment}`,
    deliveryPolicy: JSON.stringify({
      healthyRetryPolicy: {
        minDelayTarget: 120,
        maxDelayTarget: 240,
        numRetries: 5,
        numMaxDelayRetries: 3,
        numNoDelayRetries: 0,
        numMinDelayRetries: 2,
        backoffFunction: "linear",
      },
      sicklyRetryPolicy: null,
      throttlePolicy: null,
      requestPolicy: null,
      guaranteed: false,
    }),
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:dri-api-gateway-alarms-${environment}`,
  });

  new aws.iam.RolePolicy("get-apis-list-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["apigateway:GET"],
          Resource: ["arn:aws:apigateway:us-west-2::/restapis"],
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
            `arn:aws:lambda:${awsRegion}:${accountId}:function:users-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:cards-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:policies-v3-0-${environment}*`,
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
          Action: ["dynamodb:GetItem", "dynamodb:Query"],
          Resource: ["*"],
        },
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:BatchGetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Monitoring_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Monitoring_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("read-logs-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "logs:Describe*",
            "logs:Get*",
            "logs:List*",
            "logs:StartQuery",
            "logs:StopQuery",
            "logs:TestMetricFilter",
            "logs:FilterLogEvents",
          ],
          Resource: "*",
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-configs-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/opensearch-monitoring.json`,
            `arn:aws:s3:::${configBucket}/comdata-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/comdata-config.json`,
            `arn:aws:s3:::${configBucket}/auth0-config.json`,
          ],
        },
      ],
    },
  });

  const monitoringJobRule = new aws.cloudwatch.EventRule("monitoring-job-rule", {
    isEnabled: true,
    name: `MonitoringJob_${environment}`,
    scheduleExpression: "rate(10 minutes)",
  });

  new aws.lambda.Permission(
    "invoke-monitoring-job-policy",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: monitoringJobRule.arn,
    },
    {
      dependsOn: monitoringJobRule,
    },
  );

  new aws.cloudwatch.EventTarget(
    "monitoring-job-rule-target",
    {
      rule: monitoringJobRule.name,
      input: JSON.stringify({ action: "checkStatus" }),
      arn: lambda.arn.apply((v) => `${v}:stable`),
      targetId: "MonitoringJob",
    },
    {
      parent: monitoringJobRule,
      dependsOn: monitoringJobRule,
      deleteBeforeReplace: true, // this is important becuase otherwise pulumi will delete target AFTER replace using the same name
    },
  );

  if (environment === "prod") {
    // we do not have dev/stage version of this SNS topic, so only PROD is subscribed and processing these messages
    new aws.sns.TopicSubscription("sns-subscription-email-delivery-failed", {
      topic: `arn:aws:sns:${awsRegion}:${accountId}:email-delivery-failure`,
      protocol: "lambda",
      endpoint: lambda.arn.apply((v) => `${v}:stable`),
    });

    new aws.lambda.Permission("sns-lambda-invoke-email-delivery-failed", {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:email-delivery-failure`,
    });
  }
};
