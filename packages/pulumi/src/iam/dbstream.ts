import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import type { CloudDynamoTable } from "../dynamodb/table";
import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

/**
 * Array of DynamoDB stream actions.
 */
const DB_STREAM_ACTIONS = [
  "dynamodb:DescribeStream",
  "dynamodb:GetRecords",
  "dynamodb:GetShardIterator",
  "dynamodb:ListStreams",
];

/**
 * Type for the properties required to grant a Lambda function permissions to a DynamoDB stream.
 * @property {CloudDynamoTable} table - The DynamoDB table. Required.
 * @property {aws.iam.Role} role - The IAM role to which the policy will be attached. Required.
 * @property {string} policyName - The name of the policy. Required.
 */
export type DynamoDBStreamPermissionProps = {
  policyName: string;
  role: aws.iam.Role;
  table: CloudDynamoTable;
  effect?: PolicyEffect;
};

/**
 * Function to grant a Lambda function permissions to a DynamoDB stream.
 * @param {DynamoDBStreamPermissionProps} props - The properties required to grant the permissions. Required.
 */
export const dbStreamPermission = (props: DynamoDBStreamPermissionProps) => {
  const { policyName, role, table, effect = POLICY_EFFECT_ALLOW } = props;

  new aws.iam.RolePolicy(policyName, {
    role: role.name,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: DB_STREAM_ACTIONS,
          Resource: [table.arn, pulumi.interpolate`${table.arn}/*`],
        },
      ],
    },
  });
};

/**
 * Function to return a function that, when called with a CloudLambda instance,
 * grants the Lambda function permissions to a DynamoDB stream.
 * @param {CloudDynamoTable} table - The DynamoDB table. Required.
 * @returns {Function} A function that takes a CloudLambda instance and grants it permissions to the DynamoDB stream. Optional.
 */
export const lambdaDbStreamPermission = (table: CloudDynamoTable): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) => {
    dbStreamPermission({
      table,
      role: lambda.role,
      policyName: `${lambda.fullName}-lambda-${table.name}-dbstream-policy`,
    });
  };
};
