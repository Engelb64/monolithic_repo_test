import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  awsRegion,
  createCloudQueue,
  createServiceLambdaResources,
  dopplerValue,
  env,
  POLICY_EFFECT_ALLOW,
} from "@core/pulumi";

import swagger from "../../../apps/emails/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const csEmailsBucket = cfg.require("csEmailsBucket") as string;
const allExpenseEmailsBucket = cfg.require("allExpenseEmailsBucket") as string;
const virtualCardsBucket = cfg.require("virtualCardsBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const FEATURE_FLAGS_SDK_KEY = dopplerValue("FEATURE_FLAGS_SDK_KEY");

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "emails",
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

  if (environment === "prod") {
    new aws.sns.TopicSubscription("sns-subscription-email-success", {
      topic: `arn:aws:sns:${awsRegion}:${accountId}:email-delivery-success`,
      protocol: "lambda",
      endpoint: lambda.arn.apply((v) => `${v}:stable`),
    });

    new aws.lambda.Permission("sns-invoke-lambda-email-success-policy", {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "sns.amazonaws.com",
      sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:email-delivery-success`,
    });

    new aws.ses.ReceiptRuleSet(
      "default-rule-set",
      { ruleSetName: "default-rule-set" },
      {
        protect: true,
      },
    );

    new aws.iam.Role(
      "SNSFailureFeedback",
      {
        assumeRolePolicy:
          '{"Statement":[{"Action":"sts:AssumeRole","Effect":"Allow","Principal":{"Service":"sns.amazonaws.com"}}],"Version":"2012-10-17"}',
        inlinePolicies: [
          {
            name: "oneClick_SNSFailureFeedback_1562715999368",
            policy:
              '{"Version":"2012-10-17","Statement":[{"Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents","logs:PutMetricFilter","logs:PutRetentionPolicy"],"Effect":"Allow","Resource":["*"]}]}',
          },
          {
            name: "oneClick_SNSFailureFeedback_1644265357300",
            policy:
              '{"Version":"2012-10-17","Statement":[{"Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents","logs:PutMetricFilter","logs:PutRetentionPolicy"],"Effect":"Allow","Resource":["*"]}]}',
          },
        ],
        name: "SNSFailureFeedback",
      },
      {
        protect: true,
      },
    );

    new aws.iam.Role(
      "SNSSuccessFeedback",
      {
        assumeRolePolicy:
          '{"Statement":[{"Action":"sts:AssumeRole","Effect":"Allow","Principal":{"Service":"sns.amazonaws.com"}}],"Version":"2012-10-17"}',
        inlinePolicies: [
          {
            name: "oneClick_SNSSuccessFeedback_1644265357299",
            policy:
              '{"Version":"2012-10-17","Statement":[{"Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents","logs:PutMetricFilter","logs:PutRetentionPolicy"],"Effect":"Allow","Resource":["*"]}]}',
          },
          {
            name: "oneClick_SNSSuccessFeedback_1562715999367",
            policy:
              '{"Version":"2012-10-17","Statement":[{"Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents","logs:PutMetricFilter","logs:PutRetentionPolicy"],"Effect":"Allow","Resource":["*"]}]}',
          },
        ],
        name: "SNSSuccessFeedback",
      },
      {
        protect: true,
      },
    );

    new aws.s3.Bucket(
      "all-expense-emails-bucket",
      {
        arn: `arn:aws:s3:::${allExpenseEmailsBucket}`,
        bucket: allExpenseEmailsBucket,
        hostedZoneId: "Z3BJ6K6RIION7M",
        requestPayer: "BucketOwner",
        serverSideEncryptionConfiguration: {
          rule: {
            applyServerSideEncryptionByDefault: {
              sseAlgorithm: "AES256",
            },
          },
        },
        versioning: {
          enabled: true,
        },
      },
      {
        protect: true,
      },
    );

    new aws.s3.BucketPolicy(
      "all-expense-emails-bucket-policy",
      {
        bucket: allExpenseEmailsBucket,
        policy: {
          Version: AWS_API_VERSION,
          Statement: [
            {
              Sid: "AllowSESPuts",
              Effect: POLICY_EFFECT_ALLOW,
              Principal: { Service: "ses.amazonaws.com" },
              Action: ["s3:PutObject", "s3:PutObjectAcl"],
              Resource: `arn:aws:s3:::${allExpenseEmailsBucket}/*`,
              Condition: {
                StringEquals: {
                  "aws:SourceAccount": accountId,
                },
                ArnLike: {
                  // Restrict to SES receipt rule sets in the same account & region
                  "aws:SourceArn": `arn:aws:ses:${awsRegion}:${accountId}:receipt-rule-set/*`,
                },
              },
            },
          ],
        },
      },
      {
        protect: true,
      },
    );

    new aws.ses.ReceiptRule(
      "expense-inbox-rule",
      {
        enabled: true,
        name: "expense-inbox-rule",
        recipients: ["expenses@app.centercard.com", "expenses@centercard.com"],
        ruleSetName: "default-rule-set",
        s3Actions: [
          {
            bucketName: allExpenseEmailsBucket,
            objectKeyPrefix: "unprocessed",
            position: 1,
          },
        ],
        scanEnabled: true,
        tlsPolicy: "Optional",
      },
      {
        protect: true,
      },
    );

    new aws.ses.ReceiptRule(
      "expense-inbox-rule-QA",
      {
        enabled: true,
        name: "expense-inbox-rule-QA",
        recipients: ["qa-expenses@app.getcenter.com"],
        ruleSetName: "default-rule-set",
        s3Actions: [
          {
            bucketName: allExpenseEmailsBucket,
            objectKeyPrefix: "test",
            position: 1,
          },
        ],
        scanEnabled: true,
        tlsPolicy: "Optional",
      },
      {
        protect: true,
      },
    );

    new aws.ses.ReceiptRule(
      "reply-to-support-rule",
      {
        enabled: true,
        name: "reply-to-support-rule",
        recipients: ["support@app.getcenter.com"],
        ruleSetName: "default-rule-set",
        s3Actions: [
          {
            bucketName: allExpenseEmailsBucket,
            objectKeyPrefix: "responses/",
            position: 1,
            topicArn: `arn:aws:sns:${awsRegion}:${accountId}:replyto-email-received`,
          },
        ],
        tlsPolicy: "Optional",
      },
      {
        protect: true,
      },
    );

    new aws.sns.Topic(
      "replyto-email-received",
      {
        displayName: "replyto-email-received",
        lambdaFailureFeedbackRoleArn: `arn:aws:iam::${accountId}:role/SNSFailureFeedback`,
        lambdaSuccessFeedbackRoleArn: `arn:aws:iam::${accountId}:role/SNSSuccessFeedback`,
        lambdaSuccessFeedbackSampleRate: 100,
        name: "replyto-email-received",
        policy:
          '{"Id":"__default_policy_ID","Statement":[{"Action":["SNS:GetTopicAttributes","SNS:SetTopicAttributes","SNS:AddPermission","SNS:RemovePermission","SNS:DeleteTopic","SNS:Subscribe","SNS:ListSubscriptionsByTopic","SNS:Publish"],"Condition":{"StringEquals":{"AWS:SourceOwner":"563373298995"}},"Effect":"Allow","Principal":{"AWS":"*"},"Resource":"arn:aws:sns:us-west-2:563373298995:replyto-email-received","Sid":"__default_statement_ID"}],"Version":"2008-10-17"}',
      },
      {
        protect: true,
      },
    );
  }

  new aws.sns.TopicSubscription("sns-subscription-email-response", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:replyto-email-received`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-invoke-lambda-email-response-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:replyto-email-received`,
  });

  new aws.sns.TopicSubscription("sns-subscription-add-card", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-createcardapprovalrequest-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("add-card-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-createcardapprovalrequest-${environment}`,
  });

  new aws.sns.TopicSubscription("sns-subscription-send-reminders", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:emails-send-reminders-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-invoke-lambda-send-reminders-policy", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:emails-send-reminders-${environment}`,
  });

  new aws.iam.RolePolicy("sns-publish-to-send-reminders-topics", {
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

  new aws.iam.RolePolicy("lambda-get-smtp-config-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/emails/*`,
            `arn:aws:s3:::${configBucket}/email-templates/*`,
            `arn:aws:s3:::${configBucket}/decline-alerts-templates/*`,
            `arn:aws:s3:::${configBucket}/smtp.json`,
            `arn:aws:s3:::${configBucket}/WelcomeEmail.html`,
            `arn:aws:s3:::${configBucket}/WelcomeEmailSSOEnabled.html`,
            `arn:aws:s3:::${configBucket}/WelcomeEmail-2023.html`,
            `arn:aws:s3:::${configBucket}/WelcomeEmailVirtualCard.html`,
            `arn:aws:s3:::${configBucket}/ReplacementEmailVirtualCard.html`,
            `arn:aws:s3:::${configBucket}/WelcomeEmailSSOEnabled-2023.html`,
            `arn:aws:s3:::${configBucket}/IssueVirtualCardEmail.html`,
            `arn:aws:s3:::${configBucket}/CardOrderingEmail.html`,
            `arn:aws:s3:::${configBucket}/LowBalanceEmail.html`,
            `arn:aws:s3:::${configBucket}/LowAccountBalanceEmail.html`,
            `arn:aws:s3:::${configBucket}/PasswordLinkEmail.html`,
            `arn:aws:s3:::${configBucket}/PasswordChangedEmail.html`,
            `arn:aws:s3:::${configBucket}/ReceiptForwardingEmail.html`,
            `arn:aws:s3:::${configBucket}/emails-template-snippets.json`,
            `arn:aws:s3:::${configBucket}/emails-config.json`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-list-email-templates-config-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::${configBucket}/email-templates/*`,
            `arn:aws:s3:::${configBucket}/*`,
            `arn:aws:s3:::${configBucket}`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-cs-emails-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "s3:GetObject",
            "s3:GetObjectVersion",
            "s3:ListBucket",
            "s3:PutObject",
            "s3:DeleteObject",
          ],
          Resource: [`arn:aws:s3:::${csEmailsBucket}/cid-cs-emails/*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-integration-creds-and-responses-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:GetObjectVersion", "s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::${configBucket}/${environment}-cards-integration-creds.json`,
            `arn:aws:s3:::${allExpenseEmailsBucket}/responses*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${allExpenseEmailsBucket}`],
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
            `arn:aws:lambda:${awsRegion}:${accountId}:function:oauth-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:communicationpreferences-v3-0-${environment}*`,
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
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-email-processor.fifo`,
          ],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping("reimbursement-email-event-stream-listener", {
    batchSize: 3,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-email-processor.fifo`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.sns.TopicSubscription("dwolla-event-fifo-subscription", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:dwolla-event-${environment}.fifo`,
    protocol: "sqs",
    endpoint: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-email-processor.fifo`,
  });

  new aws.sns.TopicSubscription("sns-subscription-virtual-cards-exported", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-virtual-cards-exported-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-virtual-cards-exported", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-virtual-cards-exported-${environment}`,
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
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${virtualCardsBucket}`, `arn:aws:s3:::${virtualCardsBucket}/*`],
        },
      ],
    },
  });

  new aws.sns.TopicSubscription("sns-subscription-replace-lost-or-stolen-card", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-replacelostorstolencard-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-lambda-invoke-permission-replace-lost-or-stolen-card", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-replacelostorstolencard-${environment}`,
  });

  const { queue: emailProcessorQueue, arn: emailProcessorQueueArn } = createCloudQueue({
    accountId,
    environment,
    region: awsRegion || "us-west-2",
    serviceName,
    // visibilityTimeoutSeconds: 900, // Set visibility timeout to 900 seconds
    name: "processor",
  });

  const rolePolicy = new aws.iam.RolePolicy(`sqs-email-processor-policy_${environment}`, {
    role: lambdaRole.name,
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
          Resource: [emailProcessorQueueArn],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "email-processor-event-stream-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: emailProcessorQueueArn,
      functionName: lambda.arn.apply((v) => `${v}:stable`),
    },
    {
      dependsOn: [emailProcessorQueue, rolePolicy],
    },
  );

  /* The following resources are intended to setup Frontegg's email server
     The User's Access Keys must be manually created on AWS console, and then
     populate the values inside Frontegg's Dashboard setup page:
     https://portal.us.frontegg.com/<environment>/emails
     See FIR-904 ticket for more information.
  */
  const emailSESSendPolicy = new aws.iam.Policy(`email-ses-send-access-policy-${environment}`, {
    name: `email-ses-send-access-policy-${environment}`,
    path: "/",
    description: "allow access to send emails using ses",
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Sid: "AllowAccessToSendEmailsThroughSES",
          Effect: POLICY_EFFECT_ALLOW,
          Action: ["ses:SendEmail", "ses:SendRawEmail"],
          Resource: [
            `arn:aws:ses:${awsRegion}:${accountId}:identity/*`,
            `arn:aws:ses:${awsRegion}:${accountId}:configuration-set/*`,
          ],
        },
      ],
    },
  });

  const emailSESSendGroup = new aws.iam.Group(`email-ses-send-${environment}`, {
    name: `email-ses-send-${environment}`,
    path: "/",
  });

  new aws.iam.GroupPolicyAttachment(`email-ses-send-access-group-attach-${environment}`, {
    group: emailSESSendGroup.name,
    policyArn: emailSESSendPolicy.arn,
  });

  const emailSESFronteggUser = new aws.iam.User(`ses-frontegg-user-${environment}`, {
    name: `ses-frontegg-user-${environment}`,
    tags: {
      env: environment,
      service: "frontegg",
    },
  });

  new aws.iam.GroupMembership(`email-ses-send-group-membership-${environment}`, {
    group: emailSESSendGroup.name,
    users: [emailSESFronteggUser.name],
  });
};
