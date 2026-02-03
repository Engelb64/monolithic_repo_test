import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const subscribedServices = cfg.get("subscribedServices")!;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    swagger: null,
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "log-filter",
    lambdaMemorySize: 2048,
    // disables Datadog logging and tracing for the Lambda function, aiming to
    // reduce noise and log usage there.
    environmentVariables: {
      DD_LOGS_ENABLED: false,
      DD_SERVERLESS_LOGS_ENABLED: false,
      DD_CAPTURE_LAMBDA_PAYLOAD: false,
      DD_LOGS_INJECTION: false,
      DD_TRACE_ENABLED: false,
    },
  });

  new aws.lambda.Permission("lambda-log-filter-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: `logs.${awsRegion}.amazonaws.com`,
    sourceArn: `arn:aws:logs:${awsRegion}:${accountId}:log-group:*`,
  });

  new aws.iam.RolePolicy("lambda-publish-to-sns-topic-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["SNS:Publish"],
          Resource: [`arn:aws:sns:${awsRegion}:${accountId}:log-exporting-dlq-${environment}`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-config-from-s3-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/log-filter/slack-error-reporting.json`,
            `arn:aws:s3:::${configBucket}/log-filter/jira-config.json`,
            `arn:aws:s3:::${configBucket}/log-filter/metrics-filter.json`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-write-to-s3-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:PutObject", "s3:PutObjectAcl"],
          Resource: "arn:aws:s3:::metrics-analytics-bucket/*",
        },
      ],
    },
  });

  new aws.lambda.FunctionEventInvokeConfig("lambda-invoke-config", {
    functionName: lambda.name,
    qualifier: "stable",
    maximumEventAgeInSeconds: 3600,
    maximumRetryAttempts: 1,
  });

  if (subscribedServices) {
    const services: string[] = JSON.parse(subscribedServices);

    for (const service of services) {
      new aws.cloudwatch.LogSubscriptionFilter(`${service}-log-filter-subscription`, {
        logGroup: `/aws/lambda/${service}-v3-0-${environment}`,
        filterPattern: "",
        destinationArn: lambda.arn.apply((v) => `${v}:stable`),
      });
    }
  }
};
