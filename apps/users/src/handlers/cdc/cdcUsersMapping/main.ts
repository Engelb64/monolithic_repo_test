import type { DynamoDBRecord, DynamoDBStreamEvent, DynamoDBStreamHandler } from "aws-lambda";
import { DynamoDB, SNS } from "aws-sdk";
import { isEqual } from "lodash";

import { getEnvVar, getLogger, getTableNameFromARN } from "@core/cdc";
import { CIDError, type IUser } from "@core/common";
import { LaunchDarklyClient, type FeatureFlags } from "@core/feature-flags/src/server";
import type { CenterLogger } from "@core/logger";

import { getEventApproximateCreationDateTime } from "../../../../../../packages/cdc/src/dynamodb";
import type { CDCDynamoSNSEvent } from "../../../../../../packages/cdc/src/types";
import type { IContext } from "../../../../../../packages/common/src/interfaces/Types";

type CDCSNSMessage<T> = Omit<
  CDCDynamoSNSEvent,
  "relevantEvents" | "s3Bucket" | "s3Key" | "keys"
> & {
  data: T;
  changedFields?: string[];
  featureFlags?: string[];
};

const handleRecord = (logger: CenterLogger, record: DynamoDBRecord) => {
  const tableName = getTableNameFromARN(record.eventSourceARN)!;
  const eventName = record.eventName ?? "";
  const newImage: IUser | null = record.dynamodb?.NewImage
    ? (DynamoDB.Converter.unmarshall(record.dynamodb.NewImage) as IUser)
    : null;
  const oldImage: IUser | null = record.dynamodb?.OldImage
    ? (DynamoDB.Converter.unmarshall(record.dynamodb.OldImage) as IUser)
    : null;

  logger.verbose(`Handling ${eventName} event`, { oldImage, newImage });

  if (!newImage && !oldImage) {
    throw "Both new and old image are undefined. Not sure how this happened";
  }

  // Determine changed fields for MODIFY event
  const changedFields =
    eventName === "MODIFY"
      ? Object.keys(newImage!).filter((key) => !isEqual(oldImage![key], newImage![key]))
      : [];

  let user = oldImage;
  if (newImage) {
    user = newImage;
  }

  const message: CDCSNSMessage<{ user: IUser }> = {
    sourceType: "dynamodb",
    tableName,
    eventID: record.eventID ?? "",
    sequenceNumber: record.dynamodb?.SequenceNumber ?? "",
    eventName,
    eventSource: record.eventSource ?? "",
    eventSourceARN: record.eventSourceARN ?? "",
    eventVersion: record.eventVersion ?? "",
    data: { user: user! },
    changedFields: changedFields.length ? changedFields : [],
    timestamp: getEventApproximateCreationDateTime(record).toISOString(),
  };

  logger.verbose(`Returning ${eventName} message`, message);
  return message;
};

const getRelevantFeatureFlags = async (
  orgID: string,
  flagNames: [keyof FeatureFlags, ...(keyof FeatureFlags)[]],
): Promise<Partial<FeatureFlags>> => {
  const featureFlagClient = new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY });

  if (flagNames.length > 1) {
    const allFlags = await featureFlagClient.getAllFlags({
      organization: { key: orgID },
    });

    // Filter only the requested flags
    const filteredFlags = Object.fromEntries(
      flagNames.map((key) => [key, allFlags[key]]),
    ) as Partial<FeatureFlags>;

    return filteredFlags;
  }

  const flag = await featureFlagClient.getFlagValue({ organization: { key: orgID } }, flagNames[0]);

  return { [flagNames[0]]: flag } as Partial<FeatureFlags>;
};

// Lambda function to process DynamoDB Stream events
export const handler: DynamoDBStreamHandler = async (event: DynamoDBStreamEvent) => {
  const logger = getLogger();

  const insertSNSTopic = getEnvVar("CDC_USER_INSERTED_SNS_ARN");
  const modifySNSTopic = getEnvVar("CDC_USER_MODIFIED_SNS_ARN");
  const removedSNSTopic = getEnvVar("CDC_USER_REMOVED_SNS_ARN");

  const orgFeatureFlagCache: Record<string, Partial<FeatureFlags>> = {};
  const relevantFeatureFlags: [keyof FeatureFlags, ...(keyof FeatureFlags)[]] = [
    "release-entitlements",
  ];

  for (const record of event.Records) {
    const orgID = record.dynamodb?.NewImage?.orgID?.S;

    if (!orgID) {
      logger.error("orgID not set on user.", record);
      continue;
    }

    if (!orgFeatureFlagCache[orgID]) {
      orgFeatureFlagCache[orgID] = await getRelevantFeatureFlags(orgID, relevantFeatureFlags);
    }

    const snsMessage = handleRecord(logger, record);
    snsMessage.featureFlags = Object.keys(orgFeatureFlagCache[orgID] || {});

    let snsTopic;
    switch (record.eventName) {
      case "INSERT":
        snsTopic = insertSNSTopic;
        break;
      case "MODIFY":
        snsTopic = modifySNSTopic;
        break;
      case "REMOVE":
        snsTopic = removedSNSTopic;
        break;
      default:
        console.warn(`Unhandled event type: ${record.eventName}`);
        continue;
    }

    await publishSNS({
      logger,
      tableName: snsMessage.tableName,
      snsTopic,
      message: snsMessage,
      featureFlags: snsMessage.featureFlags,
    });
  }
};

export const createSNS = (ctx?: IContext, options?: SNS.ClientConfiguration) =>
  new SNS({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 10000 },
    ...options,
  });

const publishSNS = async ({
  featureFlags,
  logger,
  message,
  snsTopic,
  tableName,
}: {
  featureFlags: string[];
  logger: CenterLogger;
  message: CDCSNSMessage<{ user: IUser; featureFlags?: string[] }>;
  snsTopic: string;
  tableName: string;
}) => {
  try {
    logger.verbose(`Sending ${tableName} DynamoDB CDC Event to SNS`, {
      snsTopic,
      message,
    });

    await createSNS()
      .publish({
        Message: JSON.stringify(message),
        MessageAttributes: {
          slot: {
            DataType: "String",
            StringValue: "stable",
          },
          changedFields: {
            DataType: "String.Array",
            StringValue: JSON.stringify(message.changedFields),
          },
          featureFlags: {
            DataType: "String.Array",
            StringValue: JSON.stringify(featureFlags),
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
};
