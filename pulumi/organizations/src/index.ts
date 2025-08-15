import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/organizations/src/swagger.json";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const devServiceAccountId = cfg.get("devServiceAccountId")! as string;

export = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    FRONTEGG_API_CLIENT_ID,
    FRONTEGG_API_KEY,
    FRONTEGG_API_GATEWAY_URL,
  } = process.env;

  if (
    !FEATURE_FLAGS_SDK_KEY ||
    !FRONTEGG_API_CLIENT_ID ||
    !FRONTEGG_API_KEY ||
    !FRONTEGG_API_GATEWAY_URL
  ) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY, FRONTEGG_API_CLIENT_ID, FRONTEGG_API_KEY, FRONTEGG_API_GATEWAY_URL environment variables are not set. These should come from doppler",
    );
  }

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "organizations",
    environmentVariables: {
      FEATURE_FLAGS_SDK_KEY,
      FRONTEGG_API_CLIENT_ID,
      FRONTEGG_API_KEY,
      FRONTEGG_API_GATEWAY_URL,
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
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-card-programs-lambda-policy", {
    role: lambdaRole.name,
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
  new aws.iam.RolePolicy("invoke-cards-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}*`],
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
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}*`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-general-ledger-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:generalledger-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-travel-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:travel-v3-0-${environment}*`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("invoke-cost-centers-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:costcenters-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-dwolla-lambda-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:dwolla-v3-0-${environment}*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.name,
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
    role: lambdaRole.name,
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
  new aws.iam.RolePolicy("invoke-expenses-lambda-policy", {
    role: lambdaRole.name,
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
  new aws.iam.RolePolicy("get-google-maps-secret-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["secretsmanager:GetSecretValue"],
          Resource: [`arn:aws:secretsmanager:${region}:${accountId}:secret:*`],
        },
      ],
    },
  });
  new aws.sns.TopicSubscription("sns-subscription-upsert-org", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-organization-upsert-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("upsert-org-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-upsert-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-set-org-status", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-organization-setstatus-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("set-org-status-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-setstatus-${environment}`,
  });
  new aws.lambda.Permission("set-org-statement-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:credit-statement-arrived-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-credit-statement-arrived", {
    topic: `arn:aws:sns:${region}:${accountId}:credit-statement-arrived-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.sns.TopicSubscription("sns-subscription-add-dwolla-funding-source", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-organization-addfundingsource-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-dwolla-funding-source-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-addfundingsource-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-remove-dwolla-funding-source", {
    topic: `arn:aws:sns:${region}:${accountId}:eventbus-organization-removefundingsource-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("remove-dwolla-funding-source-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-removefundingsource-${environment}`,
  });
  new aws.iam.RolePolicy("lambda-geti-2-c-proxy-policy", {
    role: lambdaRole.name,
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
  new aws.iam.RolePolicy("lambda-get-elastic-config-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/elastic/orgs-to-elastic-config.json`],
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
          Resource: [
            `arn:aws:s3:::${configBucket}/mongodb.json`,
            `arn:aws:s3:::${configBucket}/mongo-flags.json`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-get-billing-setup-object", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: ["arn:aws:s3:::comdata-verification/*"],
        },
      ],
    },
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
            `arn:aws:sqs:us-west-2:${accountId}:cid-${environment}-reimbursement-org-processor.fifo`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sqs-send-dwolla-transfer-policy", {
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
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:cid-${environment}-dwolla-transfer`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sqs-send-card-program-policy", {
    role: lambdaRole.name,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [
            `arn:aws:sqs:us-west-2:${accountId}:card-reissuance-card-program_${environment}`,
          ],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "reimbursement-org-event-stream-listener",
    {
      batchSize: 3,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: `arn:aws:sqs:us-west-2:${accountId}:cid-${environment}-reimbursement-org-processor.fifo`,
      functionName: lambda.arn.apply((v) => `${v}:stable`),
    },
    {
      dependsOn: lambda,
    },
  );
  new aws.sns.TopicSubscription("dwolla-event-fifo-subscription", {
    topic: `arn:aws:sns:${region}:${accountId}:dwolla-event-${environment}.fifo`,
    protocol: "sqs",
    endpoint: `arn:aws:sqs:us-west-2:${accountId}:cid-${environment}-reimbursement-org-processor.fifo`,
  });
  new aws.sqs.QueuePolicy("reimbursement-org-publish-permission", {
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage"],
          Resource: [
            `arn:aws:sqs:us-west-2:${accountId}:cid-${environment}-reimbursement-org-processor.fifo`,
          ],
        },
      ],
    },
    queueUrl: `https://sqs.us-west-2.amazonaws.com/${accountId}/cid-${environment}-reimbursement-org-processor.fifo`,
  });

  const verifyStatementsEvent = new aws.cloudwatch.EventRule("cloud-watch-event", {
    description:
      "Verify Statements event, triggers organizations service to verify credit statements for each org",
    isEnabled: environment === "prod", // enabled only on prod
    name: `VerifyStatements-${environment}`,
    scheduleExpression: "cron(0 10 ? * * *)",
  });

  new aws.lambda.Permission("cloud-watch-event-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "events.amazonaws.com",
    qualifier: "stable",
    sourceArn: verifyStatementsEvent.arn,
  });

  if (devServiceAccountId) {
    new aws.lambda.Permission("dev-services-invoke-permission", {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      principal: `arn:aws:iam::${devServiceAccountId}:root`,
      qualifier: "stable",
    });
  }
};
