import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  awsRegion,
  createCloudLambda,
  createServiceLambdaResources,
  dbStreamEventStream,
  dopplerValues,
  env,
  getOutputValue,
  ProjectName,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import swagger from "../../../apps/users/src/service/swagger.json";
import { createDefaultApproverResources, type DefaultApproverProps } from "./default-approver";
import { DEFAULT_APPROVER_DYNAMODB_TABLE } from "./default-approver/consts";
import {
  createSanctionScreeningResources,
  type SanctionScreeningProps,
} from "./sanctions-screening";

const cfg = new pulumi.Config();

const USERS_LAMBDA_FILE_CODE_PATH = "service";
const TABLE_NAME_PERMISSIONS = "Permissions";
const TABLE_NAME_ENTITELMENTS = "entitlements-db";

const accountId = cfg.require("accountId") as string;
const slot = env.PULUMI_STAGE;
const code = "users";
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const devServiceAccountId = cfg.get("devServiceAccountId")!;
const stack = pulumi.getStack();

const cognito = new pulumi.StackReference(`center/Cognito/${stack}`);
const sftpServerUrl = cfg.get("sftpServerUrl")!;
const sftpRole = cfg.get("sftpRole")!;
const userPoolId = cognito.getOutput("userPoolArn");

const fullTableName = `users-${DEFAULT_APPROVER_DYNAMODB_TABLE}`;

export = async () => {
  const {
    FEATURE_FLAGS_API_KEY,
    FEATURE_FLAGS_SDK_KEY,
    FRONTEGG_API_CLIENT_ID,
    FRONTEGG_API_KEY,
    FRONTEGG_API_GATEWAY_URL,
    METRICS_API_KEY,
    REACT_APP_DEVELOPER_API: DEVELOPER_API,
    USER_PASSWORD_RESET_KEY,
  } = dopplerValues(
    "FEATURE_FLAGS_API_KEY",
    "FEATURE_FLAGS_SDK_KEY",
    "FRONTEGG_API_CLIENT_ID",
    "FRONTEGG_API_KEY",
    "FRONTEGG_API_GATEWAY_URL",
    "METRICS_API_KEY",
    "REACT_APP_DEVELOPER_API",
    "USER_PASSWORD_RESET_KEY",
  );

  const { lambda, lambdaRole, arn } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
      FEATURE_FLAGS_API_KEY,
      FEATURE_FLAGS_SDK_KEY,
      SERVICE_NAME: serviceName,
      DEFAULT_APPROVER_TABLE_NAME: fullTableName,
      ENV: environment,
      FRONTEGG_API_CLIENT_ID,
      FRONTEGG_API_KEY,
      FRONTEGG_API_GATEWAY_URL,
      METRICS_API_KEY,
      DEVELOPER_API,
      USER_PASSWORD_RESET_KEY,
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "users",
    configBucket,
    baseDomain,
    slotDomain,
    lambdaMemorySize: 1280,
    codePath: USERS_LAMBDA_FILE_CODE_PATH,
  });

  const usersTable = new aws.dynamodb.Table(
    `UsersMapping_${environment}`,
    {
      streamEnabled: true,
      streamViewType: "NEW_AND_OLD_IMAGES",
      deletionProtectionEnabled: true,
      attributes: [
        {
          name: "loginID",
          type: "S",
        },
        {
          name: "orgID",
          type: "S",
        },
        {
          name: "key",
          type: "S",
        },
        {
          name: "fullName",
          type: "S",
        },
        {
          name: "defaultApproverName",
          type: "S",
        },
        {
          name: "defaultCostCenterName",
          type: "S",
        },
      ],
      billingMode: "PAY_PER_REQUEST",
      globalSecondaryIndexes: [
        {
          hashKey: "orgID",
          name: "orgID-index",
          projectionType: "ALL",
        },
        {
          hashKey: "orgID",
          name: "orgID-fullName-index",
          projectionType: "ALL",
          rangeKey: "fullName",
        },
        {
          hashKey: "orgID",
          name: "orgID-defaultApprover-index",
          projectionType: "ALL",
          rangeKey: "defaultApproverName",
        },
        {
          hashKey: "orgID",
          name: "orgID-defaultCostCenter-index",
          projectionType: "ALL",
          rangeKey: "defaultCostCenterName",
        },
        {
          hashKey: "loginID",
          name: "loginID-index",
          projectionType: "ALL",
        },
        {
          hashKey: "orgID",
          name: "cache-injector-index",
          nonKeyAttributes: [
            "archived",
            "firstName",
            "lastName",
            "avatarBackgroundColor",
            "avatarURI",
            "emailAddress",
            "roles",
            "defaultApprover",
            "integrationInfo",
          ],
          projectionType: "INCLUDE",
        },
      ],
      hashKey: "key",
      name: `UsersMapping_${environment}`,
      pointInTimeRecovery: {
        enabled: environment === "prod",
      },
      tags: {
        env: environment,
      },
      ttl: {
        attributeName: "",
      },
    },
    {
      protect: true,
      retainOnDelete: true,
    },
  );

  /////// DB STREAM ////////////////////////
  const { cdcUserInsertedSNSTopic, cdcUserModifiedSNSTopic, cdcUserRemovedSNSTopic } =
    (await getOutputValue<TSharedResourcesOutputs["cdc"]>(ProjectName.shared, "cdc"))!;

  const {
    lambda: cdcLambda,
    role: cdcLambdaRole,
    aliases,
  } = await createCloudLambda({
    code,
    codePath: "handlers/cdc/cdcUsersMapping",
    region: awsRegion || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    name: "cdc-lambda",
    serviceName: "users",
    slot,
    slotsCount,
    oldNames: ["dynamo-stream-to-s3"],
    environmentVariables: {
      FEATURE_FLAGS_API_KEY,
      FEATURE_FLAGS_SDK_KEY,
      CDC_USER_INSERTED_SNS_ARN: pulumi.interpolate`${cdcUserInsertedSNSTopic.arn}`,
      CDC_USER_MODIFIED_SNS_ARN: pulumi.interpolate`${cdcUserModifiedSNSTopic.arn}`,
      CDC_USER_REMOVED_SNS_ARN: pulumi.interpolate`${cdcUserRemovedSNSTopic.arn}`,
    },
  });

  const cdcLambdaRolePolicy = new aws.iam.RolePolicy("cdc-users-lambda-role-policy", {
    role: cdcLambdaRole.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DescribeStream",
            "dynamodb:GetRecords",
            "dynamodb:GetShardIterator",
            "dynamodb:ListStreams",
          ],
          Resource: [usersTable.arn, pulumi.interpolate`${usersTable.arn}/*`],
        },
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [
            cdcUserInsertedSNSTopic.arn,
            cdcUserModifiedSNSTopic.arn,
            cdcUserRemovedSNSTopic.arn,
          ],
        },
      ],
    },
  });

  dbStreamEventStream({
    mappingName: "cdc-users-dynamo-eventsource",
    tableStreamArn: usersTable.streamArn, // the ARN of the DynamoDB Stream
    lambdaArn: cdcLambda.id.apply((v) => {
      return `${v}:stable`;
    }),
    dependsOn: [cdcLambda, cdcLambdaRolePolicy, ...aliases],
    oldNames: ["usersStreamEventSourceMapping"],
  });
  ////////////////////////////////////////////////////

  new aws.iam.RolePolicy("sftp-s3-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${sftpServerUrl}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject", "s3:CopyObject"],
          Resource: [`arn:aws:s3:::${sftpServerUrl}`, `arn:aws:s3:::${sftpServerUrl}/*`],
        },
        {
          Effect: "Allow",
          Action: ["iam:PassRole"],
          Resource: [`arn:aws:iam::${accountId}:role/${sftpRole}`],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("users-read-write-test-orgs-bucket", {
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
  new aws.iam.RolePolicy("lambda-get-feature-toggles-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/emails/domains-to-ignore.json`,
            `arn:aws:s3:::${configBucket}/emails/usebouncer-config.json`,
            `arn:aws:s3:::${configBucket}/comdata-proxy-access.json`,
            `arn:aws:s3:::${configBucket}/auth0-config.json`,
            `arn:aws:s3:::${configBucket}/comdata-config.json`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("sns-create-platform-endpoint-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["sns:CreatePlatformEndpoint"],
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
  new aws.sns.TopicSubscription("sns-subscription-add-replacement-card", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-replacelostorstolencard-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-replacelostorstolencard-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-user-card-ordering-status", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-cardorderingstatus-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("user-card-ordering-status-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-cardorderingstatus-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-add-card", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-addcard-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-card-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-addcard-${environment}`,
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
  new aws.sns.TopicSubscription("sns-subscrition-delete-user", {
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
  new aws.sns.TopicSubscription("sns-subscription-add-user", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-user-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-create-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-add-device-token", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-adddevicetoken-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-device-token-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-adddevicetoken-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-remove-device-token", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-removedevicetoken-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("remove-device-token-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-removedevicetoken-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-maintain-device-token", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-maintaindevicetoken-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("maintain-device-token-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-maintaindevicetoken-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-add-user-to-cost-center", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-adduser-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-user-to-cost-center-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-adduser-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-remove-user-from-cost-center", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-removeuser-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("remove-user-from-cost-center-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-costcenter-removeuser-${environment}`,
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
  new aws.sns.TopicSubscription("sns-subscription-rule-create", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-create-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("rule-create-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-create-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-rule-update", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-update-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("rule-update-sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-rule-update-${environment}`,
  });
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
  new aws.sns.TopicSubscription("sns-subscription-add-dwolla-funding-source", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-addfundingsource-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("add-dwolla-funding-source-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-addfundingsource-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-remove-dwolla-funding-source", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-removefundingsource-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("remove-dwolla-funding-source-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-removefundingsource-${environment}`,
  });
  new aws.iam.RolePolicy("invoke-card-templates-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:card-templates-v3-0-${environment}*`,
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
  new aws.iam.RolePolicy("invoke-travel-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:travel-v3-0-${environment}*`,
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
  new aws.iam.RolePolicy("lambda-database-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${fullTableName}_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${fullTableName}_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/card-templates-CardTemplates_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/card-templates-CardTemplates_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-card-reissuance-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:Query", "dynamodb:Scan"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/card-reissuance-management_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/card-reissuance-management_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-appreviews-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/AppReviews_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/AppReviews_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-reset-password-table-policy", {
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
            "dynamodb:DeleteItem",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ResetPasswordTokens_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/ResetPasswordTokens_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("lambda-read-access-tables-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Query"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${TABLE_NAME_PERMISSIONS}_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${TABLE_NAME_PERMISSIONS}_${environment}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${TABLE_NAME_ENTITELMENTS}_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/${TABLE_NAME_ENTITELMENTS}_${environment}/index/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("import-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
            `arn:aws:s3:::cid-${environment}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f/*`,
          ],
        },
      ],
    },
  });
  new aws.iam.RolePolicy("cognito-userpool-access", {
    role: lambdaRole.id,
    policy: {
      Statement: [
        {
          Action: [
            "cognito-idp:AdminUserGlobalSignOut",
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
          Resource: [userPoolId],
        },
      ],
      Version: "2012-10-17",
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
          Resource: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-user-processor.fifo`,
        },
      ],
    },
  });
  new aws.iam.RolePolicy("secret-manager-access", {
    role: lambdaRole.id,
    policy: {
      Statement: [
        {
          Action: ["secretsmanager:GetSecretValue"],
          Effect: "Allow",
          Resource: [
            `arn:aws:secretsmanager:${awsRegion}:${accountId}:secret:${environment}-frontegg-api-*`,
          ],
        },
      ],
      Version: "2012-10-17",
    },
  });
  new aws.lambda.EventSourceMapping("reimbursement-user-event-stream-listener", {
    batchSize: 3,
    enabled: true,
    functionResponseTypes: ["ReportBatchItemFailures"],
    eventSourceArn: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-user-processor.fifo`,
    functionName: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.sns.TopicSubscription("dwolla-event-fifo-subscription", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:dwolla-event-${environment}.fifo`,
    protocol: "sqs",
    endpoint: `arn:aws:sqs:${awsRegion}:${accountId}:cid-${environment}-reimbursement-user-processor.fifo`,
  });
  new aws.sns.TopicSubscription("sns-subscription-field-delete", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-field-delete-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("field-delete-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-field-delete-${environment}`,
  });
  new aws.sns.TopicSubscription("sns-subscription-update-integration-info", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-updateintegrationinfo-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });
  new aws.lambda.Permission("update-integration-info-lambda-invocation-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-user-updateintegrationinfo-${environment}`,
  });

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: `arn:aws:iam::${devServiceAccountId}:root`,
    qualifier: "stable",
  });

  const { id: lambdaRoleId } = lambdaRole;

  const defaultApproverConfig: DefaultApproverProps = {
    region: awsRegion,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    featureFlagsSdkKey: FEATURE_FLAGS_SDK_KEY,
    serviceLambdaArn: arn,
    serviceLambdaRoleId: lambdaRoleId,
  };

  const sanctionScreeningConfig: SanctionScreeningProps = {
    region: awsRegion,
    accountId,
    code,
    serviceName,
    environment,
    configBucket,
    slot,
    slotsCount,
    featureFlagsApiKey: FEATURE_FLAGS_API_KEY,
    featureFlagsSdkKey: FEATURE_FLAGS_SDK_KEY,
    serviceLambdaRoleId: lambdaRoleId,
  };

  try {
    await createDefaultApproverResources(defaultApproverConfig);
    // cloudDashboardBuilder.build();
  } catch (error) {
    console.error(`Error occurred during bulk actions resources creation: ${String(error)}`);
  }

  try {
    await createSanctionScreeningResources(sanctionScreeningConfig);
  } catch (error) {
    console.error(
      `Error occurred during bulk actions resources creation for sanctions screening: ${String(error)}`,
    );
  }
};
