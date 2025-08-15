import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  createCloudLambda,
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
  POLICY_EFFECT_ALLOW,
} from "@core/pulumi";

import swagger from "../../../apps/event-scheduler/src/swagger.json";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}

const code = "event-scheduler";
const slot = env.PULUMI_STAGE;
const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const eventSchedulerRole = new aws.iam.Role("event-scheduler-invoke-lambda-role", {
    assumeRolePolicy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Principal: {
            Service: ["lambda.amazonaws.com", "scheduler.amazonaws.com"],
          },
          Action: "sts:AssumeRole",
        },
      ],
    },
  });

  const sqsAccessRole = new aws.iam.Role("sqs-access-role", {
    assumeRolePolicy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Principal: {
            Service: ["lambda.amazonaws.com", "scheduler.amazonaws.com"],
          },
          Action: "sts:AssumeRole",
        },
      ],
    },
  });

  const deadLetterQueueName = `event-scheduler-scheduled-events-${environment}-dlq`;
  const dlq = new aws.sqs.Queue(deadLetterQueueName, {
    name: deadLetterQueueName,
    messageRetentionSeconds: 1209600, // 14 days
  });

  const eventSchedulerEventQueue = new aws.sqs.Queue("event-scheduler-event-queue", {
    name: `cid-${environment}-event-scheduler-event-queue`,
    visibilityTimeoutSeconds: 300,
    redrivePolicy: dlq.arn.apply((arn) =>
      JSON.stringify({
        deadLetterTargetArn: arn,
        maxReceiveCount: 5,
      }),
    ),
  });

  new aws.sqs.QueuePolicy("event-scheduler-event-queue-publish-permission", {
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: ["sqs:SendMessage"],
          Resource: [eventSchedulerEventQueue.arn],
        },
      ],
    },
    queueUrl: eventSchedulerEventQueue.url,
  });

  // lambda after event bridge
  const eventSchedulerEventHandlerLambda = await createCloudLambda({
    region,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    codePath: "functions/event-scheduler-event-handler",
    name: "eventSchedulerEventHandler",
    handler: "index.handler",
  });
  const rolePolicy = new aws.iam.RolePolicy("event-scheduler-sqs-policy", {
    role: sqsAccessRole,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [eventSchedulerEventQueue.arn],
        },
      ],
    },
  });

  const { lambdaRole } = await createServiceLambdaResources({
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
    environmentVariables: {
      REGION: region,
      ENV: environment,
      QUEUE_ARN: eventSchedulerEventQueue.arn,
      QUEUE_ROLE_ARN: sqsAccessRole.arn,
      DLQ_ARN: dlq.arn,
    },
  });

  const { id: lambdaRoleId } = lambdaRole;

  const eventSchedulerTable = createDynamoTable({
    serviceName,
    name: "scheduled-events",
    region,
    environment,
    accountId,
    gsiCount: 2,
  });

  dynamoDBPermission({
    policyName: "event-scheduler-scheduled-events-table-policy",
    roleId: lambdaRoleId,
    table: eventSchedulerTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE],
  });

  new aws.iam.RolePolicy("event-scheduler-create-schedule-pass-policy", {
    role: lambdaRoleId,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Action: ["iam:PassRole"],
          Effect: POLICY_EFFECT_ALLOW,
          Resource: [eventSchedulerRole.arn, sqsAccessRole.arn],
        },
      ],
    },
  });

  dynamoDBPermission({
    policyName: "event-scheduler-handler-scheduled-events-table-policy",
    roleId: eventSchedulerEventHandlerLambda.role.id,
    table: eventSchedulerTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE],
  });

  const schedulerPolicy = new aws.iam.Policy(
    `event-scheduler-schedule-access-policy-${environment}`,
    {
      name: `event-scheduler-schedule-access-policy-${environment}`,
      path: "/",
      description: "allow event scheduler lambdas to act on schedules",
      policy: JSON.stringify({
        Version: AWS_API_VERSION,
        Statement: [
          {
            Sid: "AllowAccountToManageSchedulesTheyCreated",
            Effect: POLICY_EFFECT_ALLOW,
            Action: [
              "scheduler:ListSchedules",
              "scheduler:GetSchedule",
              "scheduler:CreateSchedule",
              "scheduler:UpdateSchedule",
              "scheduler:DeleteSchedule",
            ],
            Resource: "*",
          },
        ],
      }),
    },
  );

  // give role policy access to lambda after its creation (need ARN of lambda)
  new aws.iam.RolePolicy("event-scheduler-lambda-invoke-role", {
    role: eventSchedulerEventHandlerLambda.role.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: "lambda:InvokeFunction",
          Resource: "*",
        },
      ],
    },
  });

  new aws.iam.RolePolicy("event-scheduler-service-lambda-invoke-role", {
    role: eventSchedulerRole.name,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: "lambda:InvokeFunction",
          Resource: eventSchedulerEventHandlerLambda.arn,
        },
      ],
    },
  });

  // attach scheduler policy to  create event lambda
  new aws.iam.RolePolicy("event-scheduler-create-event-schedule-policy", {
    role: lambdaRoleId,
    policy: schedulerPolicy.policy,
  });

  new aws.iam.RolePolicy("sqs-policy", {
    role: lambdaRoleId,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [dlq.arn, sqsAccessRole.arn],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sqs-receive-policy", {
    role: eventSchedulerEventHandlerLambda.role.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: POLICY_EFFECT_ALLOW,
          Action: [
            "sqs:SendMessage",
            "sqs:ReceiveMessage",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [eventSchedulerEventQueue.arn],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "event-scheduler-event-bridge-event-listener",
    {
      batchSize: 5,
      enabled: true,
      functionResponseTypes: ["ReportBatchItemFailures"],
      eventSourceArn: eventSchedulerEventQueue.arn,
      functionName: eventSchedulerEventHandlerLambda.lambda.arn.apply((v: string) => `${v}:stable`),
    },
    {
      dependsOn: [eventSchedulerEventHandlerLambda.lambda, rolePolicy],
    },
  );
};
