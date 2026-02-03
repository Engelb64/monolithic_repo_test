import type { DynamoDBRecord, DynamoDBStreamEvent } from "aws-lambda";
import { DynamoDB, type S3, type SNS } from "aws-sdk";
import * as _ from "lodash";

import { CIDError, parseARN, Utils } from "@core/common";
import type { CenterLogger } from "@core/logger";

import { calculateRelevantEvents } from "./relevantEvents";
import type { CDCDynamoSNSEvent } from "./types";

export function getCDCS3Key(tableName: string, record: Partial<DynamoDBRecord>) {
  const approxCreationTime = getEventApproximateCreationDateTime(record).toISOString();

  // Filenames don't need high precision in the timestamp, so truncate to minutes
  // and allow the sequence number to provide precision. This should also help in
  // the rare cases where we didn't get an event time from dynamodb and had to
  // default to "now."
  return `dynamodb-cdc-${tableName}/${[
    approxCreationTime.slice(0, 16),
    record.dynamodb?.SequenceNumber ?? "0000",
    record.eventID,
  ].join("_")}.json`;
}

/**
 * Extract the approximate creation time from the dynamodb event.
 *
 * Note: record.eventSourceARN can contain a timestamp but this date is
 * related to the stream itself, not to the event. Do NOT use it here.
 */
export function getEventApproximateCreationDateTime(record: Partial<DynamoDBRecord>): Date {
  if (record?.dynamodb?.ApproximateCreationDateTime) {
    return new Date(record.dynamodb.ApproximateCreationDateTime * 1000);
  }
  // Fall back to the current time. Hopefully it's close enough.
  return new Date();
}

/**
 * Extracts the table name from a DynamoDB stream ARN.
 */
export function getTableNameFromARN(arn: string | undefined): string | undefined {
  const { resourceID } = parseARN(arn);
  const match = resourceID?.match(/^([-\w]+)\/stream\//);
  return match?.[1];
}

/**
 * Returns a standardized lambda handler for dynamodb CDC that uploads events to S3 and publishes updates to SNS.
 */
export function makeDynamoCDCHandler({
  env,
  expectedTableName,
  logger,
  s3,
  s3Bucket,
  sns,
  snsTopic,
  relevantEventPropertyPaths,
  additionalKeys,
}: {
  env: string;
  expectedTableName: string;
  logger: CenterLogger;
  relevantEventPropertyPaths: string[];
  s3: S3;
  s3Bucket: string;
  sns: SNS;
  snsTopic: string;
  additionalKeys?: string[];
}) {
  return async (event: DynamoDBStreamEvent) => {
    logger.set("requestid", Utils.newID());

    for (const record of event.Records) {
      if (!record.dynamodb) {
        logger.error("Received invalid DynamoDBStreamEvent record", {
          event,
        });
        continue;
      }

      if (record.dynamodb?.StreamViewType !== "NEW_AND_OLD_IMAGES") {
        throw new CIDError(
          `Misconfigured DynamoDB event stream. record.dynamodb.StreamViewType == ${record.dynamodb?.StreamViewType}`,
          { details: { record } },
        );
      }

      const tableName = getTableNameFromARN(record.eventSourceARN);
      if (!tableName) {
        throw new CIDError(
          `Unrecognized DynamoDB event stream ARN. record.eventSourceARN == ${record.eventSourceARN}`,
          { details: { record } },
        );
      }
      if (tableName != `${expectedTableName}_${env}`) {
        throw new CIDError(
          `Unrecognized DynamoDB event stream table. tableName == ${tableName} != ${expectedTableName}_${env}`,
          { details: { expectedTableName, record } },
        );
      }

      const s3Key = getCDCS3Key(tableName, record);

      try {
        logger.verbose(`Sending ${expectedTableName} Table Dynamo Event Stream Record to S3`, {
          s3Bucket,
          objectKey: s3Key,
          record,
        });

        await s3
          .putObject({
            Bucket: s3Bucket,
            Key: s3Key,
            Body: JSON.stringify(record),
          })
          .promise();
      } catch (error) {
        logger.error("Error inserting event into S3:", {
          error: CIDError.exposeErrorProperties(error),
          s3Bucket,
          s3Key,
        });
        throw error;
      }

      const newImage = DynamoDB.Converter.unmarshall(record?.dynamodb?.NewImage ?? {}) as Record<
        string,
        unknown
      >;
      const oldImage = DynamoDB.Converter.unmarshall(record?.dynamodb?.OldImage ?? {}) as Record<
        string,
        unknown
      >;

      const keys = {
        ...additionalKeys?.map((keyName) => _.get(newImage, keyName)),
        ...DynamoDB.Converter.unmarshall(record.dynamodb?.Keys ?? {}),
      };

      const message: CDCDynamoSNSEvent = {
        sourceType: "dynamodb",
        tableName,
        eventID: record.eventID ?? "",
        sequenceNumber: record.dynamodb?.SequenceNumber ?? "",
        eventName: record.eventName ?? "",
        eventSource: record.eventSource ?? "",
        eventSourceARN: record.eventSourceARN ?? "",
        eventVersion: record.eventVersion ?? "",
        s3Bucket,
        s3Key,
        timestamp: getEventApproximateCreationDateTime(record).toISOString(),
        keys,
        relevantEvents: calculateRelevantEvents({
          pathsToCheck: relevantEventPropertyPaths,
          newImage,
          oldImage,
        }),
      };

      try {
        logger.verbose(`Sending ${expectedTableName} DynamoDB CDC Event to SNS`, {
          snsTopic,
          message,
          record,
        });

        await sns
          .publish({
            Message: JSON.stringify(message),
            MessageAttributes: {
              slot: {
                DataType: "String",
                StringValue: "stable",
              },
            },
            TargetArn: snsTopic,
            // We only have one message group for CDC updates
            MessageGroupId: `cdc-${tableName}`,
          })
          .promise();
      } catch (error) {
        logger.error("Error submitting message to SNS:", {
          error: CIDError.exposeErrorProperties(error),
          message,
          snsTopic,
        });
        throw error;
      }
    }
  };
}
