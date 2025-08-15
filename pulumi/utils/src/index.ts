import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/utils/src/swagger.json";

const stack = pulumi.getStack();
const cfg = new pulumi.Config();
const current = aws.getCallerIdentity({});
const { region } = aws.config;
const serviceName = cfg.get("serviceName")!;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const cognito = new pulumi.StackReference(`center/Cognito/${stack}`);
const userPoolID = cognito.getOutput("userPoolName");
const gprSQS = cfg.get("globalPolicyRunSQS")!;
const level2SQS = cfg.get("level2SQS")!;
const tmcTripsSQS = cfg.get("tmcTripsSQS")!;
const travelTasksSQS = cfg.get("travelTasksSQS")!;
const cardTransactionDLQ = cfg.get("cardTransactionDLQ")!;

export = async () => {
  const accountId = await current.then((curr) => curr.accountId);

  const { FEATURE_FLAGS_API_KEY } = process.env;
  if (!FEATURE_FLAGS_API_KEY) {
    throw new Error(
      "FEATURE_FLAGS_API_KEY environment variable is not set. This should come from doppler",
    );
  }
  const { FEATURE_FLAGS_SDK_KEY } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
      AWS_NODEJS_CONNECTION_REUSE_ENABLED: 1,
      FEATURE_FLAGS_API_KEY,
      FEATURE_FLAGS_SDK_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "utils",
    lambdaMemorySize: 1024,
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

  const invokeLambdaPolicy = (
    accountID: string,
    lambdaRoleID: pulumi.Output<string>,
    lambdaName: string,
  ) => {
    new aws.iam.RolePolicy(`invoke-${lambdaName}-lambda-policy`, {
      role: lambdaRoleID,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["lambda:InvokeFunction"],
            Resource: [
              `arn:aws:lambda:${region}:${accountID}:function:${lambdaName}-v3-0-${environment}*`,
            ],
          },
        ],
      },
    });
  };

  const publishSQSEvent = (
    accountID: string,
    lambdaRoleID: pulumi.Output<string>,
    queueName: string,
  ) => {
    new aws.iam.RolePolicy(`publish-${queueName}-policy`, {
      role: lambdaRoleID,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Action: ["sqs:SendMessage"],
            Resource: [`arn:aws:sqs:${region}:${accountID}:${queueName}`],
            Effect: "Allow",
            Sid: "",
          },
        ],
      },
    });
  };

  const sendReceiveSQSEvent = (
    accountID: string,
    lambdaRoleID: pulumi.Output<string>,
    queueName: string,
  ) => {
    new aws.iam.RolePolicy(`publish-${queueName}-policy`, {
      role: lambdaRoleID,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Action: [
              "sqs:ReceiveMessage",
              "sqs:SendMessage",
              "sqs:DeleteMessage",
              "sqs:GetQueueAttributes",
            ],
            Resource: [`arn:aws:sqs:${region}:${accountID}:${queueName}`],
            Effect: "Allow",
            Sid: "",
          },
        ],
      },
    });
  };

  new aws.iam.RolePolicy("lambda-get-config-files-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/slot/*`,
            `arn:aws:s3:::${configBucket}/cognito.json`,
            `arn:aws:s3:::${configBucket}/auth0.pem`,
            `arn:aws:s3:::${configBucket}/auth0-config.json`,
            `arn:aws:s3:::${configBucket}/create-expense-allowed-cards.json`,
          ],
        },
      ],
    },
  });

  invokeLambdaPolicy(accountId, lambdaRole.id, "cards");
  invokeLambdaPolicy(accountId, lambdaRole.id, "forms");
  invokeLambdaPolicy(accountId, lambdaRole.id, "expenses");
  invokeLambdaPolicy(accountId, lambdaRole.id, "transactions");
  invokeLambdaPolicy(accountId, lambdaRole.id, "users");
  invokeLambdaPolicy(accountId, lambdaRole.id, "organizations");

  new aws.iam.RolePolicy("cognito-admin-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Action: [
            "cognito-idp:AdminCreateUser",
            "cognito-idp:AdminSetUserPassword",
            "cognito-idp:AdminInitiateAuth",
            "cognito-idp:AdminRespondToAuthChallenge",
            "cognito-idp:AdminGetUser",
            "cognito-idp:AdminConfirmSignUp",
            "cognito-idp:AdminDisableUser",
            "cognito-idp:AdminEnableUser",
            "cognito-idp:AdminUpdateUserAttributes",
            "cognito-idp:AdminDeleteUser",
          ],
          Effect: "Allow",
          Resource: [
            userPoolID.apply((v) => `arn:aws:cognito-idp:${region}:${accountId}:userpool/${v}`),
          ],
        },
      ],
    },
  });

  publishSQSEvent(accountId, lambdaRole.id, gprSQS);
  sendReceiveSQSEvent(accountId, lambdaRole.id, level2SQS);
  sendReceiveSQSEvent(accountId, lambdaRole.id, tmcTripsSQS);
  sendReceiveSQSEvent(accountId, lambdaRole.id, travelTasksSQS);
  sendReceiveSQSEvent(accountId, lambdaRole.id, cardTransactionDLQ);

  new aws.iam.RolePolicy("se-sv-2-permissions", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Action: [
            "ses:DeleteSuppressedDestination",
            "ses:ListSuppressedDestinations",
            "ses:GetSuppressedDestination",
            "ses:PutSuppressedDestination",
          ],
          Resource: "*",
          Effect: "Allow",
        },
      ],
    },
  });

  // creating an EventBridge Rule is a multi-step process
  const transactionsRestoreEventRule = new aws.cloudwatch.EventRule(
    "transactions-restore",
    {
      description: "Restore card-transaction messages from SQS DLQ",
      isEnabled: false,
      name: `TransactionsRestore_${environment}`,
      scheduleExpression: "rate(5 minutes)",
    },
    {},
  );

  new aws.lambda.Permission(
    "invoke-transactions-restore-permission",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      principal: "events.amazonaws.com",
      qualifier: "stable",
      sourceArn: transactionsRestoreEventRule.arn,
      statementId: "Utils-v3-0-stage-InvokeTransactionsRestorePermission-ZHNM3Y9HZ0G4",
    },
    {
      dependsOn: [transactionsRestoreEventRule],
    },
  );

  const transactionRestoreEventTarget = new aws.cloudwatch.EventTarget(
    `transactionRestoreEventTarget_${environment}`,
    {
      arn: `arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}:stable`,
      input: '{ "action": "restoreTransactions" }',
      rule: `TransactionsRestore_${environment}`,
      targetId: `TransactionsRestore_${environment}`,
    },
    {
      dependsOn: [transactionsRestoreEventRule],
      deleteBeforeReplace: true,
    },
  );

  new aws.lambda.Permission(
    "transaction-restore-lambda-invoke-permission",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: transactionsRestoreEventRule.arn,
    },
    {
      dependsOn: [transactionsRestoreEventRule, transactionRestoreEventTarget],
    },
  );

  new aws.iam.RolePolicy(
    "sns-publish-policy",
    {
      name: "SNSPublishPolicy",
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["SNS:Publish"],
            Resource: [`arn:aws:sns:${region}:${accountId}:card-transaction-${environment}`],
          },
        ],
      },
      role: lambdaRole.id,
    },
    {
      protect: true,
    },
  );

  new aws.sns.TopicSubscription(
    "sns-subscription-patch-toggle",
    {
      endpoint: `arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}:stable`,
      protocol: "lambda",
      topic: `arn:aws:sns:${region}:${accountId}:eventbus-toggle-patch-${environment}`,
    },
    {
      protect: true,
    },
  );

  new aws.lambda.Permission("sns-lambda-invoke-permission-patch-toggle", {
    action: "lambda:InvokeFunction",
    function: `arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}`,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-toggle-patch-${environment}`,
  });

  new aws.sns.TopicSubscription(
    "sns-subscription-create-toggle",
    {
      endpoint: `arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}:stable`,
      protocol: "lambda",
      topic: `arn:aws:sns:${region}:${accountId}:eventbus-toggle-create-${environment}`,
    },
    {
      protect: true,
    },
  );

  new aws.lambda.Permission("sns-lambda-invoke-permission-create-toggle", {
    action: "lambda:InvokeFunction",
    function: `arn:aws:lambda:${region}:${accountId}:function:utils-v3-0-${environment}`,
    principal: "sns.amazonaws.com",
    qualifier: "stable",
    sourceArn: `arn:aws:sns:${region}:${accountId}:eventbus-toggle-create-${environment}`,
  });

  new aws.iam.RolePolicy("ModifyFeatureTogglesTable", {
    name: "ModifyFeatureTogglesPolicy",
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:Scan",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/FeatureToggles_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/FeatureToggles_${environment}/index/*`,
          ],
        },
      ],
    },
    role: lambdaRole.id,
  });

  new aws.iam.RolePolicy("ModifyUsersTable", {
    name: "ModifyUsersPolicy",
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:Scan",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/UsersMapping_${environment}/index/*`,
          ],
        },
      ],
    },
    role: lambdaRole.id,
  });
};
