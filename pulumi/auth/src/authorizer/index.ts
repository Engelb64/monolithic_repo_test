import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import {
  createCloudLambda,
  lambdaDynamoDBPermission,
  type CloudDynamoTable,
  type Code,
} from "@core/pulumi";

import { AUTHORIZER_LAMBDA_FILE_CODE_PATH, AUTHORIZER_LAMBDA_NAME, LAMBDA_HANDLER } from "./consts";
import * as IAM from "./IAM";

/**
 * Constant for the users mapping table name.
 */
export const TABLE_NAME_USERS_MAPPING = "UsersMapping";
/**
 * Constant for the config table name.
 */
export const TABLE_NAME_CONFIG = "Config";
/**
 * Constant for the feature toggles table name.
 */
export const TABLE_NAME_FEATURE_TOGGLES = "FeatureToggles";
/**
 * Constant for the permissions table name.
 */
export const TABLE_NAME_PERMISSIONS = "Permissions";
/**
 * Constant for custom roles table name.
 */
export const TABLE_NAME_ENTITELMENTS = "entitlements-db";

export type AuthorizerProps = {
  accountId: string;
  code: Code;
  cognitoStack: pulumi.StackReference;
  configBucket: string;
  devServiceAccountId: string;
  environment: string;
  region: aws.Region;
  serviceName: string;
  slot: string;
  slotsCount: number;
  isStableDeploy?: boolean;
  s3BucketObjectRef?: aws.s3.BucketObjectv2;
};

/**
 * Function to get the cloud table.
 * @param {aws.Region} region - The AWS region. Required.
 * @param {string} accountId - The AWS account ID. Required.
 * @param {string} environment - The environment. Required.
 * @param {string} tableName - The cloud table name. Required.
 * @returns {Promise<CloudDynamoTable>} The cloud DynamoDB table.
 */
export const getCloudTable = async ({
  serviceName,
  region,
  accountId,
  environment,
  tableName,
}): Promise<CloudDynamoTable> => {
  const name = String(tableName);
  const fullName = `${name}_${environment}`;
  const arn = `arn:aws:dynamodb:${region}:${accountId}:table/${fullName}`;
  const table = await aws.dynamodb.getTable({ name: fullName });

  return { table, name, shortName: name, fullName, serviceName, environment, arn };
};

export const createAuthorizerResources = async (
  props: AuthorizerProps,
): Promise<{ authorizerArn: string }> => {
  const {
    FRONTEGG_BASE_URL,
    FRONTEGG_API_CLIENT_ID,
    FRONTEGG_JWT_PUBLIC_KEY,
    FRONTEGG_API_KEY,
    FRONTEGG_API_GATEWAY_URL,
    FEATURE_FLAGS_SDK_KEY,
  } = process.env;

  if (
    !FRONTEGG_BASE_URL ||
    !FRONTEGG_API_CLIENT_ID ||
    !FRONTEGG_JWT_PUBLIC_KEY ||
    !FRONTEGG_API_KEY ||
    !FRONTEGG_API_GATEWAY_URL ||
    !FEATURE_FLAGS_SDK_KEY
  ) {
    throw new Error(
      "FRONTEGG_BASE_URL, FRONTEGG_API_CLIENT_ID, FRONTEGG_JWT_PUBLIC_KEY, FRONTEGG_API_KEY, FRONTEGG_API_GATEWAY_URL and FEATURE_FLAGS_SDK_KEY are required and should come from Doppler.",
    );
  }

  // Lambda
  const authorizerLambda = await createCloudLambda({
    ...props,
    codePath: AUTHORIZER_LAMBDA_FILE_CODE_PATH,
    name: AUTHORIZER_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      CID_LOG_LEVEL: "info",
      FRONTEGG_BASE_URL,
      FRONTEGG_API_CLIENT_ID,
      FRONTEGG_JWT_PUBLIC_KEY,
      FRONTEGG_API_KEY,
      FRONTEGG_API_GATEWAY_URL,
      FEATURE_FLAGS_SDK_KEY,
    },
  });

  new aws.lambda.Permission("dev-services-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: authorizerLambda.arn,
    principal: `arn:aws:iam::${props.devServiceAccountId}:root`,
  });

  const usersMappingTable = await getCloudTable({
    ...props,
    tableName: TABLE_NAME_USERS_MAPPING,
  });
  const configTable = await getCloudTable({ ...props, tableName: TABLE_NAME_CONFIG });
  const featureTogglesTable = await getCloudTable({
    ...props,
    tableName: TABLE_NAME_FEATURE_TOGGLES,
  });

  new aws.dynamodb.Table(
    `Permissions_${props.environment}`,
    {
      attributes: [
        {
          name: "PK",
          type: "S",
        },
        {
          name: "SK",
          type: "S",
        },
      ],
      billingMode: "PAY_PER_REQUEST",
      hashKey: "PK",
      name: `Permissions_${props.environment}`,
      pointInTimeRecovery: {
        enabled: true,
      },
      rangeKey: "SK",
      ttl: {
        attributeName: "",
      },
    },
    {
      protect: true,
    },
  );

  const permissionsTable = await getCloudTable({
    ...props,
    tableName: TABLE_NAME_PERMISSIONS,
  });
  const entitlementsTable = await getCloudTable({
    ...props,
    tableName: TABLE_NAME_ENTITELMENTS,
  });

  //TODO: Use the output from aws.dynamodb.Table instead of the permissionsTable variable
  authorizerLambda.attach(
    lambdaDynamoDBPermission(usersMappingTable),
    lambdaDynamoDBPermission(configTable),
    lambdaDynamoDBPermission(featureTogglesTable),
    lambdaDynamoDBPermission(permissionsTable),
    lambdaDynamoDBPermission(entitlementsTable),
  );

  IAM.apply(authorizerLambda.role.id, props.cognitoStack);

  return {
    authorizerArn: authorizerLambda.arn,
  };
};
