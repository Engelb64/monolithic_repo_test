import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  createCloudLambda,
  createCloudQueue,
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_DELETE,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
  getTable,
  lambdaQueueSubscription,
  ProjectName,
  queueManyTopicSubscription,
  requireOutputValue,
  type CloudTopic,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import swagger from "../../../apps/entitlements/src/swagger.json";

const cfg = new pulumi.Config();

const code = "entitlements";
const slot = env.PULUMI_STAGE;
const region = aws.config.region || "us-west-2";
const accountId = cfg.require("accountId");
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env");
const configBucket = cfg.require("configBucket");
const slotsCount = cfg.requireNumber("slotsCount");
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");

export = async () => {
  const { FEATURE_FLAGS_SDK_KEY } = process.env;

  if (!FEATURE_FLAGS_SDK_KEY) {
    throw new Error(
      "FEATURE_FLAGS_SDK_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { METRICS_API_KEY } = process.env;
  if (!METRICS_API_KEY) {
    throw new Error(
      "METRICS_API_KEY environment variable is not set. This should come from doppler",
    );
  }

  const { lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      METRICS_API_KEY,
    },
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot,
    code,
    codePath: "service",
    isSwaggerV3: true,
  });

  const { id: lambdaRoleId } = lambdaRole;

  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: lambdaRoleId,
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
  new aws.iam.RolePolicy("invoke-orgs-lambda-policy", {
    role: lambdaRoleId,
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

  new aws.iam.RolePolicy("invoke-cost-centers-lambda-policy", {
    role: lambdaRoleId,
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

  new aws.iam.RolePolicy("dynamodb-actions-policy", {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [...DB_ACTION_READ, ...DB_ACTION_WRITE],
          Resource: [
            `arn:aws:dynamodb:${region}:${accountId}:table/entitlements-${environment}`,
            `arn:aws:dynamodb:${region}:${accountId}:table/entitlements-${environment}/index/*`,
          ],
        },
      ],
    },
  });

  /// ENTITLEMENTS TABLE /////////////////////
  const entitlementsTable = createDynamoTable({
    serviceName,
    name: "db", // Creates as "${serviceName}-${name}-${environment}"
    region,
    environment,
    accountId,
    gsiCount: 2,
    streamEnabled: true,
    streamViewType: "NEW_AND_OLD_IMAGES",
  });

  /////// DB STREAM ////////////////////////
  const {
    cdcEntitlementsInsertedSNSTopic,
    cdcEntitlementsModifiedSNSTopic,
    cdcEntitlementsRemovedSNSTopic,
  } = (await requireOutputValue<TSharedResourcesOutputs["cdc"]>(ProjectName.shared, "cdc"))!;

  const {
    lambda: cdcLambda,
    role: cdcLambdaRole,
    aliases,
  } = await createCloudLambda({
    code,
    codePath: "functions/cdcEntitlements",
    region: region || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    name: "cdc-lambda",
    serviceName: "entitlements-cdc",
    slot,
    slotsCount,
    oldNames: ["dynamo-stream-to-s3"],
    environmentVariables: {
      FEATURE_FLAGS_SDK_KEY,
      CDC_ENTITLEMENT_INSERTED_SNS_ARN: pulumi.interpolate`${cdcEntitlementsInsertedSNSTopic.arn}`,
      CDC_ENTITLEMENT_MODIFIED_SNS_ARN: pulumi.interpolate`${cdcEntitlementsModifiedSNSTopic.arn}`,
      CDC_ENTITLEMENT_REMOVED_SNS_ARN: pulumi.interpolate`${cdcEntitlementsRemovedSNSTopic.arn}`,
    },
  });

  const cdcLambdaRolePolicy = new aws.iam.RolePolicy("cdc-entitlements-lambda-role-policy", {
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
          Resource: [entitlementsTable.arn, pulumi.interpolate`${entitlementsTable.arn}/*`],
        },
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [
            cdcEntitlementsInsertedSNSTopic.arn,
            cdcEntitlementsModifiedSNSTopic.arn,
            cdcEntitlementsRemovedSNSTopic.arn,
          ],
        },
      ],
    },
  });

  new aws.lambda.EventSourceMapping(
    "cdc-entitlements-dynamo-eventsource",
    {
      eventSourceArn: entitlementsTable.table.streamArn,
      functionName: cdcLambda.id.apply((v) => {
        return `${v}:stable`;
      }),
      enabled: true,
      startingPosition: "LATEST",
      // bisectBatchOnFunctionError,
      // Enforce the default of "infinite retries, never expire" so we don't have to implement SQS redrive.
      maximumRecordAgeInSeconds: -1,
      maximumRetryAttempts: -1,
      // Enforce the default to ensure only one lambda at a time so we process records sequentially.
      parallelizationFactor: 1,
    },
    {
      dependsOn: [cdcLambda, cdcLambdaRolePolicy, ...aliases],
    },
  );

  ///// USER CLEANUP SECTION /////////////////////////
  const USER_CLEANUP_LISTENER_LAMBDA_NAME = "usercleanup";
  const USER_CLEANUP_LISTENER_LAMBDA_CODE_PATH = "functions/usercleanup";

  const { attach: attachUserCleanupListener, role: userCleanupListenerLambdaRole } =
    await createCloudLambda({
      codePath: USER_CLEANUP_LISTENER_LAMBDA_CODE_PATH,
      name: USER_CLEANUP_LISTENER_LAMBDA_NAME,
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      environmentVariables: {
        ENTITLEMENTS_TABLE: entitlementsTable.name, // double check this name
        ENV: environment,
        REGION: region || "us-west-2",
      },
      handler: "index.handler",
      serviceName: "entitlements-usercleanup",
      slot,
      slotsCount,
      code,
    });

  new aws.iam.RolePolicy("entitlements-lambda-invoke-users-lambda-policy", {
    role: userCleanupListenerLambdaRole.id,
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

  dynamoDBPermission({
    policyName: "entitlements-user-cleanup-table-policy",
    roleId: userCleanupListenerLambdaRole.id,
    table: entitlementsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const userCleanupQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "entitlements-user-cleanup",
  });

  userCleanupQueue.attach(
    queueManyTopicSubscription(
      [
        {
          topic: cdcEntitlementsInsertedSNSTopic,
          filterPolicy: {
            featureFlags: ["release-entitlements"],
          },
          filterPolicyScope: "MessageBody",
        },
        {
          topic: cdcEntitlementsModifiedSNSTopic,
          filterPolicy: {
            changedFields: ["deletedAt"],
            featureFlags: ["release-entitlements"],
          },
          filterPolicyScope: "MessageBody",
        },
      ],
      "entitlements-user-cleanup-queue-policy",
    ),
  );

  attachUserCleanupListener(lambdaQueueSubscription({ queue: userCleanupQueue }));

  ////////////////////////////////////////////////////

  dynamoDBPermission({
    policyName: "entitlements-table-policy",
    roleId: lambdaRoleId,
    table: entitlementsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  ///// User Role Update Section ///////////////

  const USER_ROLES_LISTENER_LAMBDA_NAME = "userupdates";
  const USER_ROLES_LISTENER_LAMBDA_CODE_PATH = "functions/userupdates";

  const { attach: attachUserRolesListener, role: userRolesListenerLambdaRole } =
    await createCloudLambda({
      codePath: USER_ROLES_LISTENER_LAMBDA_CODE_PATH,
      name: USER_ROLES_LISTENER_LAMBDA_NAME,
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      environmentVariables: {
        USERS_TABLE: "UsersMapping",
        ENV: environment,
        REGION: region || "us-west-2",
      },
      handler: "index.handler",
      serviceName,
      slot,
      slotsCount,
      code,
    });

  dynamoDBPermission({
    policyName: "entitlements-user-update-table-policy",
    roleId: userRolesListenerLambdaRole.id,
    table: entitlementsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const USERS_TABLE_NAME = `UsersMapping_${environment}`;

  // const usersTable = await aws.dynamodb.getTable({ name: USERS_TABLE_NAME });
  const usersTable = await getTable(USERS_TABLE_NAME, serviceName, region, accountId, environment);

  dynamoDBPermission({
    policyName: "entitlements-user-table-access-policy",
    roleId: userRolesListenerLambdaRole.id,
    table: usersTable,
    actions: [DB_ACTION_READ, DB_ACTION_DELETE, DB_ACTION_WRITE],
  });

  const { cdcUserInsertedSNSTopic, cdcUserModifiedSNSTopic, cdcUserRemovedSNSTopic } =
    (await requireOutputValue<TSharedResourcesOutputs["cdc"]>(ProjectName.shared, "cdc"))!;

  const userUpdatesQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "entitlements-user-changed",
  });

  userUpdatesQueue.attach(
    queueManyTopicSubscription(
      [
        {
          topic: cdcUserInsertedSNSTopic,
          filterPolicy: {
            featureFlags: ["release-entitlements"],
          },
          filterPolicyScope: "MessageBody",
        },
        {
          topic: cdcUserModifiedSNSTopic,
          filterPolicy: {
            changedFields: ["roles", "archived", "firstName", "lastName", "avatarBackgroundColor"],
            featureFlags: ["release-entitlements"],
          },
          filterPolicyScope: "MessageBody",
        },
        {
          topic: cdcUserRemovedSNSTopic,
          filterPolicy: {
            featureFlags: ["release-entitlements"],
          },
          filterPolicyScope: "MessageBody",
        },
      ],
      "entitlements-user-change-queue-policy",
    ),
  );

  attachUserRolesListener(lambdaQueueSubscription({ queue: userUpdatesQueue }));

  /////////////////////////////////////////////

  /// ADD COST CENTERS LISTENER ///////////
  const COST_CENTER_LISTENER_LAMBDA_NAME = "costcenterupdates";
  const COST_CENTER_LISTENER_LAMBDA_CODE_PATH = "functions/costcenterupdates";

  const { attach: attachCostCenterListener, role: costCenterListenerLambdaRole } =
    await createCloudLambda({
      codePath: COST_CENTER_LISTENER_LAMBDA_CODE_PATH,
      name: COST_CENTER_LISTENER_LAMBDA_NAME,
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      environmentVariables: {
        ENV: environment,
        REGION: region || "us-west-2",
      },
      handler: "index.handler",
      serviceName,
      slot,
      slotsCount,
      code,
    });

  dynamoDBPermission({
    policyName: "entitlements-cost-center-update-table-policy",
    roleId: costCenterListenerLambdaRole.id,
    table: entitlementsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const costCenterRenameSNSTopicARN: Pick<CloudTopic, "name" | "arn"> = {
    name: "costCenterRenameSNS",
    arn: `arn:aws:sns:${region}:${accountId}:eventbus-costcenter-rename-${environment}`,
  };

  const costCenterUpdateSNSTopicARN: Pick<CloudTopic, "name" | "arn"> = {
    name: "costCenterUpdateSNS",
    arn: `arn:aws:sns:${region}:${accountId}:eventbus-costcenter-update-${environment}`,
  };

  const costCenterUpdatesQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "entitlements-cost-center-changed",
  });

  costCenterUpdatesQueue.attach(
    queueManyTopicSubscription(
      [
        {
          topic: costCenterRenameSNSTopicARN,
          filterPolicy: {},
          filterPolicyScope: "MessageBody",
        },
        {
          topic: costCenterUpdateSNSTopicARN,
          filterPolicy: {},
          filterPolicyScope: "MessageBody",
        },
      ],
      "entitlements-cost-center-change-queue-policy",
    ),
  );

  attachCostCenterListener(lambdaQueueSubscription({ queue: costCenterUpdatesQueue }));

  /// ADD ORGANIZATION CREATION LISTENER ///////////
  const ORG_CREATION_LISTENER_LAMBDA_NAME = "organizationcreates";
  const ORG_CREATION_LISTENER_LAMBDA_CODE_PATH = "functions/organizationcreates";

  const { attach: attachOrgCreationListener, role: orgCreationListenerLambdaRole } =
    await createCloudLambda({
      codePath: ORG_CREATION_LISTENER_LAMBDA_CODE_PATH,
      name: ORG_CREATION_LISTENER_LAMBDA_NAME,
      region: region || "us-west-2",
      accountId,
      configBucket,
      environment,
      environmentVariables: {
        ENV: environment,
        REGION: region || "us-west-2",
      },
      handler: "index.handler",
      serviceName,
      slot,
      slotsCount,
      code,
    });

  dynamoDBPermission({
    policyName: "entitlements-org-creation-table-policy",
    roleId: orgCreationListenerLambdaRole.id,
    table: entitlementsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const orgSNSTopicARN: Pick<CloudTopic, "name" | "arn"> = {
    name: "orgCreationSNS",
    arn: `arn:aws:sns:${region}:${accountId}:eventbus-organization-upsert-${environment}`,
  };

  const orgCreationQueue = createCloudQueue({
    accountId,
    environment,
    region: region || "us-west-2",
    serviceName,
    name: "entitlements-org-creation",
  });

  orgCreationQueue.attach(
    queueManyTopicSubscription(
      [
        {
          topic: orgSNSTopicARN,
          filterPolicy: {
            entityType: ["organization"],
            eventType: ["upsert"],
          },
          filterPolicyScope: "MessageBody",
        },
      ],
      "entitlements-org-creation-queue-policy",
    ),
  );

  attachOrgCreationListener(
    lambdaQueueSubscription({
      queue: orgCreationQueue,
    }),
  );
};
