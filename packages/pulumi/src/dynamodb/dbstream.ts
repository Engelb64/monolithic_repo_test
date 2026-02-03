import * as aws from "@pulumi/aws";
import type pulumi from "@pulumi/pulumi";

import { lambdaDbStreamPermission } from "../iam/dbstream";
import type { CloudLambda } from "../lambda/cloudlambda";
import type { CloudDynamoTable } from "./table";

/**
 * Type for the starting position of the DynamoDB stream.
 */
export type StartingPosition =
  | typeof STARTING_POSITION_LATEST
  | typeof STARTING_POSITION_AT_TIMESTAMP
  | typeof STARTING_POSITION_TRIM_HORIZON;

/**
 * Constant for the latest starting position.
 */
export const STARTING_POSITION_LATEST = "LATEST";

/**
 * Constant for the timestamp starting position.
 */
export const STARTING_POSITION_AT_TIMESTAMP = "AT_TIMESTAMP";

/**
 * Constant for the trim horizon starting position.
 */
export const STARTING_POSITION_TRIM_HORIZON = "TRIM_HORIZON";

/**
 * Type for the properties required to create a DynamoDB stream mapping.
 * @property {CloudDynamoTable} table - The DynamoDB table. Required.
 * @property {CloudLambda} lambda - The Lambda function. Required.
 * @property {StartingPosition} startingPosition - The starting position of the stream. Required.
 * @property {boolean} bisectBatchOnFunctionError - Whether to bisect the batch on function error. Optional.
 */
export type CreateDBStreamMappingProps = {
  lambdaArn: string | pulumi.Output<string>;
  mappingName: string;
  tableStreamArn: string | pulumi.Output<string>;
  bisectBatchOnFunctionError?: boolean;
  dependsOn?: pulumi.ResourceOptions["dependsOn"];
  enabled?: boolean;
  maximumRecordAgeInSeconds?: number;
  maximumRetryAttempts?: number;
  oldNames?: string[];
  parallelizationFactor?: number;
  startingPosition?: StartingPosition;
};

/**
 * Function to create a DynamoDB stream event stream.
 * @param {CreateDBStreamMappingProps} props - The properties required to create the stream. Required.
 */
export const dbStreamEventStream = (props: CreateDBStreamMappingProps) => {
  const {
    mappingName,
    tableStreamArn,
    lambdaArn,
    dependsOn,
    oldNames,
    enabled = true,
    bisectBatchOnFunctionError = true,
    startingPosition = STARTING_POSITION_LATEST,
    // Enforce the default of "infinite retries, never expire" so we don't have to implement SQS redrive.
    maximumRecordAgeInSeconds = -1,
    maximumRetryAttempts = -1,
    // Enforce the default to ensure only one lambda at a time so we process records sequentially.
    parallelizationFactor = 1,
  } = props;

  new aws.lambda.EventSourceMapping(
    mappingName,
    {
      eventSourceArn: tableStreamArn,
      functionName: lambdaArn,
      enabled,
      startingPosition,
      bisectBatchOnFunctionError,
      maximumRecordAgeInSeconds,
      maximumRetryAttempts,
      parallelizationFactor,
    },
    {
      dependsOn,
      aliases: oldNames?.map((oldName) => {
        return { name: oldName };
      }),
    },
  );
};

/**
 * Function to create a DynamoDB stream event stream for a specific lambda.
 * @param {CloudDynamoTable} table - The DynamoDB table. Required.
 * @param {StartingPosition} startingPosition - The starting position of the stream. Optional.
 * @param {boolean} bisectBatchOnFunctionError - Whether to bisect the batch on function error. Optional.
 * @returns {Function} A function that takes a CloudLambda instance and creates a DynamoDB stream event stream for it.
 */
export const lambdaDbStreamEventStream = (
  table: CloudDynamoTable,
  startingPosition?: StartingPosition,
  bisectBatchOnFunctionError?: boolean,
): ((lambda: CloudLambda) => void) => {
  return (lambda: CloudLambda) => {
    lambda.attach(lambdaDbStreamPermission(table));

    dbStreamEventStream({
      mappingName: `${lambda.shortName}-${table.name}-event-source-mapping`,
      tableStreamArn: table.table.streamArn,
      lambdaArn: lambda.lambda.arn,
      startingPosition,
      bisectBatchOnFunctionError,
    });
  };
};
