import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  createCloudLambda,
  createCloudQueue,
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
  getTable,
  lambdaQueueSubscription,
  SQS_ACTION_SEND_MESSAGE,
  sqsQueuePermission,
} from "@core/pulumi";

import swagger from "../../../apps/card-reissuance/src/swagger.json";

const cfg = new pulumi.Config();

const code = "card-reissuance";
const slot = env.PULUMI_STAGE;
const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const triggerOrgEvaluationRuleRate = cfg.get("triggerOrgEvaluationRuleRate");
const CS_EMAILS_BUCKET = cfg.require("csEmailsBucket") as string;

export = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    REACT_APP_DEVELOPER_API: DEVELOPER_API,
    METRICS_API_KEY,
  } = process.env;
  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  if (!DEVELOPER_API) {
    throw new Error(
      "REACT_APP_DEVELOPER_API environment variable is not set. This should come from doppler",
    );
  }

  if (!METRICS_API_KEY) {
    throw new Error(
      "METRICS_API_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { lambdaRole: httpRouteLambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot,
    code,
    isSwaggerV3: true,
    codePath: "functions/reissuance",
    environmentVariables: {
      accountId,
      CID_ALLOW_SNS_REDIRECT: true,
      DEVELOPER_API,
      FEATURE_FLAGS_SDK_KEY,
      METRICS_API_KEY,
      CID_LOG_LEVEL: "verbose",
      CS_EMAILS_BUCKET,
    },
  });

  const { id: httpRouteLambdaRoleId } = httpRouteLambdaRole;

  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: httpRouteLambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}*`],
        },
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

  const cardReissuanceTable = createDynamoTable({
    serviceName,
    name: "management",
    region: region ?? "us-west-2",
    environment,
    accountId,
    gsiCount: 1,
  });

  const DB_ACTION_DELETE = ["dynamodb:DeleteItem"];

  dynamoDBPermission({
    policyName: "card-reissuance-table-policy",
    roleId: httpRouteLambdaRoleId,
    table: cardReissuanceTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const ORG_EVALUATOR_LAMBDA_NAME = "evaluator";
  const ORG_EVALUATOR_LAMBDA_CODE_PATH = "functions/evaluator";
  const {
    role: orgEvaluatorLambdaRole,
    lambda: orgEvaluatorLambda,
    attach,
  } = await createCloudLambda({
    codePath: ORG_EVALUATOR_LAMBDA_CODE_PATH,
    name: ORG_EVALUATOR_LAMBDA_NAME,
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    serviceName,
    slot,
    slotsCount,
    code,
    environmentVariables: {
      accountId,
      CID_ALLOW_SNS_REDIRECT: true,
      FEATURE_FLAGS_SDK_KEY,
      CID_LOG_LEVEL: "verbose",
      CS_EMAILS_BUCKET,
    },
  });
  const { id: orgEvaluatorLambdaRoleId } = orgEvaluatorLambdaRole;

  dynamoDBPermission({
    policyName: "card-reissuance-evaluator-table-policy",
    roleId: orgEvaluatorLambdaRoleId,
    table: cardReissuanceTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE],
  });

  // Eventbridge
  const triggerOrgEvaluationEvent = new aws.cloudwatch.EventRule(
    "trigger-org-evaluation-event-bridge-event",
    {
      isEnabled: true,
      name: `card-reissuance-v3-0-${environment}-TriggerOrgEvaluationEvent`,
      scheduleExpression: triggerOrgEvaluationRuleRate,
    },
  );
  new aws.lambda.Permission(
    "invoke-trigger-org-evaluation-event",
    {
      action: "lambda:InvokeFunction",
      function: orgEvaluatorLambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: triggerOrgEvaluationEvent.arn,
    },
    {
      dependsOn: triggerOrgEvaluationEvent,
    },
  );
  new aws.cloudwatch.EventTarget(
    "trigger-org-evaluation-rule-target",
    {
      rule: triggerOrgEvaluationEvent.name,
      input: JSON.stringify({
        action: "triggerOrgEvaluationEventEvent",
        source: "EventBridge",
      }),
      arn: orgEvaluatorLambda.arn.apply((v) => `${v}:stable`),
      targetId: `card-reissuance-evaluator-v3-0-${environment}`,
    },
    {
      parent: triggerOrgEvaluationEvent,
      dependsOn: triggerOrgEvaluationEvent,
      deleteBeforeReplace: true,
    },
  );

  const CARD_REISSUANCE_CREATOR_LAMBDA_NAME = "creator";
  const CARD_REISSUANCE_CREATOR_LAMBDA_CODE_PATH = "functions/creator";
  const { attach: attachReissuanceCreator, role: creatorLambdaRole } = await createCloudLambda({
    codePath: CARD_REISSUANCE_CREATOR_LAMBDA_CODE_PATH,
    name: CARD_REISSUANCE_CREATOR_LAMBDA_NAME,
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    serviceName,
    slot,
    slotsCount,
    code,
  });

  const configTable = await getTable(
    `Config_${environment}`,
    serviceName,
    region || "us-west-2",
    accountId,
    environment,
  );

  dynamoDBPermission({
    policyName: "card-reissuance-creator-config-policy",
    roleId: creatorLambdaRole.id,
    table: configTable,
    actions: [DB_ACTION_READ],
  });

  dynamoDBPermission({
    policyName: "card-reissuance-creator-table-policy",
    roleId: creatorLambdaRole.id,
    table: cardReissuanceTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE],
  });

  const cardProgramQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "card-program",
  });

  const COMMUNICATIONS_LAMBDA_NAME = "communications";
  const COMMUNICATIONS_LAMBDA_CODE_PATH = "functions/communications";
  const { attach: attachCommunicationsLambda, role: communicationsRole } = await createCloudLambda({
    codePath: COMMUNICATIONS_LAMBDA_CODE_PATH,
    name: COMMUNICATIONS_LAMBDA_NAME,
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    serviceName,
    slot,
    slotsCount,
    code,
    environmentVariables: {
      accountId,
      CID_ALLOW_SNS_REDIRECT: true,
      CID_LOG_LEVEL: "verbose",
      FEATURE_FLAGS_SDK_KEY,
      CS_EMAILS_BUCKET,
    },
  });
  new aws.iam.RolePolicy("card-reissuance-communications-lambda-cs-emails-policy", {
    role: communicationsRole.id,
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
          Resource: [
            `arn:aws:s3:::cid-${environment}-cs-emails-a7078089-c4d3-4d38-94e2-47abf58cac24/cid-cs-emails/*`,
          ],
        },
      ],
    },
  });
  const cardReissuanceCommunicationsQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: COMMUNICATIONS_LAMBDA_NAME,
  });

  dynamoDBPermission({
    policyName: "card-reissuance-communications-table-policy",
    roleId: communicationsRole.id,
    table: cardReissuanceTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE],
  });

  attachCommunicationsLambda(lambdaQueueSubscription({ queue: cardReissuanceCommunicationsQueue }));

  sqsQueuePermission({
    queue: cardReissuanceCommunicationsQueue,
    actions: [SQS_ACTION_SEND_MESSAGE],
    policyName: `reissuanceLambda-sqs-${cardReissuanceCommunicationsQueue.name}-policy`,
    role: httpRouteLambdaRole,
  });

  sqsQueuePermission({
    queue: cardReissuanceCommunicationsQueue,
    actions: [SQS_ACTION_SEND_MESSAGE],
    policyName: `communicationsLambda-sqs-${cardReissuanceCommunicationsQueue.name}-policy`,
    role: communicationsRole,
  });

  // allow to send from the automated daily EventBridge event (orgEvaluatorLambda)
  sqsQueuePermission({
    queue: cardReissuanceCommunicationsQueue,
    actions: [SQS_ACTION_SEND_MESSAGE],
    policyName: `orgEvaluatorLambda-sqs-${cardReissuanceCommunicationsQueue.name}-policy`,
    role: orgEvaluatorLambdaRole,
  });
  attachReissuanceCreator(lambdaQueueSubscription({ queue: cardProgramQueue }));

  new aws.iam.RolePolicy("invoke-cards-lambda-policy", {
    role: communicationsRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:card-reissuance-v3-0-${environment}*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:cards-v3-0-${environment}*`],
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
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

  new aws.iam.RolePolicy("sqs-send-reminders-card-reissuance-policy", {
    role: communicationsRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:cards-processor_${environment}`],
        },
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:emails-processor_${environment}`],
        },
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:notifications-processor_${environment}`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sqs-send-communications-card-reissuance-policy", {
    role: httpRouteLambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:emails-processor_${environment}`],
        },
        {
          Effect: "Allow",
          Action: ["sqs:SendMessage", "sqs:GetQueueAttributes"],
          Resource: [`arn:aws:sqs:us-west-2:${accountId}:notifications-processor_${environment}`],
        },
      ],
    },
  });
};
