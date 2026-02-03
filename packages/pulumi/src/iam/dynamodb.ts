import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import type { CloudDynamoTable } from "../dynamodb/table";
import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import type { CloudStateMachine } from "../stepfunction";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Array of DynamoDB read actions.
 */
export const DB_ACTION_READ = [
  "dynamodb:GetItem",
  "dynamodb:Query",
  "dynamodb:Scan",
  "dynamodb:BatchGetItem",
];

/**
 * Array of DynamoDB write actions.
 */
export const DB_ACTION_WRITE = [
  "dynamodb:BatchWriteItem",
  "dynamodb:PutItem",
  "dynamodb:UpdateItem",
];

export const DB_ACTION_DELETE = ["dynamodb:DeleteItem"];

const DEFAULT_ACTIONS = [DB_ACTION_READ, DB_ACTION_WRITE];

/**
 * Type for the properties required to grant DynamoDB permissions.
 * @property {CloudDynamoTable} table - The DynamoDB table. Required.
 * @property {aws.iam.Role} roleId - The ID of IAM role to which the policy will be attached. Required.
 * @property {string} policyName - The name of the policy. Required.
 * @property {string[] | string[][]} actions - The actions. Optional.
 */
export type DynamoDBPermissionProps = {
  policyName: string;
  roleId: pulumi.Output<string>;
  table: CloudDynamoTable;
  actions?: string[] | string[][];
  effect?: PolicyEffect;
};

/**
 * Function to grant DynamoDB permissions.
 * @param {DynamoDBPermissionProps} props - The properties required to grant the permissions. Required.
 */
export const dynamoDBPermission = (props: DynamoDBPermissionProps) => {
  const {
    policyName,
    roleId,
    table,
    actions = DEFAULT_ACTIONS,
    effect = POLICY_EFFECT_ALLOW,
  } = props;
  const flatActions: string[] = actions.flat();

  roleId.apply((name) => name);

  new aws.iam.RolePolicy(policyName, {
    role: roleId,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: flatActions,
          Resource: [table.arn, pulumi.interpolate`${table.arn}/index/*`],
        },
      ],
    },
  });
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to a DynamoDB table.
 * @param {CloudDynamoTable} table - The DynamoDB table. Required.
 * @param {string[] | string[][]} actions - The actions. Optional.
 * @returns {Function} A function that takes a CloudLambda instance and grants it permissions to the DynamoDB table.
 */
export const lambdaDynamoDBPermission = (
  table: CloudDynamoTable,
  actions?: string[] | string[][],
): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) =>
    dynamoDBPermission({
      table,
      actions,
      roleId: lambda.role.id,
      policyName: `${lambda.fullName}-lambda-${table.name}-policy`,
    });
};

/**
 * Function to return a function that, when called with a CloudStateMachine instance,
 * grants the state machine permissions to a DynamoDB table.
 * @param {CloudDynamoTable} table - The DynamoDB table. Required.
 * @param {string[] | string[][]} actions - The actions. Optional.
 * @returns {Function} A function that takes a CloudStateMachine instance and grants it permissions to the DynamoDB table.
 */
export const stateMachineDynamoDBPermission = (
  table: CloudDynamoTable,
  actions?: string[] | string[][],
): AttachmentFunc<CloudStateMachine> => {
  return (sm: CloudStateMachine) => {
    dynamoDBPermission({
      table,
      actions,
      roleId: sm.role.id,
      policyName: `${sm.shortName}-lambda-${table.name}-policy`,
    });
  };
};
