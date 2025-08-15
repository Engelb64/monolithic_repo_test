import type { DynamoDBRecord, DynamoDBStreamEvent, DynamoDBStreamHandler } from "aws-lambda";
import { DynamoDB, SNS } from "aws-sdk";
import { isEqual } from "lodash";
import type { IEntitlementSchema } from "src/modules/roles/roles.repository";
import type { IEntitlementUserSchema } from "src/modules/user/user.repository";

import { getEnvVar, getLogger, getTableNameFromARN } from "@core/cdc";
import { getEventApproximateCreationDateTime } from "@core/cdc/src/dynamodb";
import type { CDCDynamoSNSEvent } from "@core/cdc/src/types";
import { CIDError } from "@core/common";
import type { IContext } from "@core/common/src/interfaces/Types";
import { LaunchDarklyClient, type FeatureFlags } from "@core/feature-flags/src/server";
import { CenterLogger } from "@core/logger";

type CDCSNSMessage<T> = Omit<
  CDCDynamoSNSEvent,
  "relevantEvents" | "s3Bucket" | "s3Key" | "keys"
> & {
  data: T;
  changedFields?: string[];
  featureFlags?: string[];
};

type RecordData = IEntitlementSchema | IEntitlementUserSchema;

const handleRecord = (logger: CenterLogger, record: DynamoDBRecord) => {
  const eventName = record.eventName ?? "";

  // Unmarshall images
  const rawNewImage = record.dynamodb?.NewImage;
  const rawOldImage = record.dynamodb?.OldImage;

  const newImage: IEntitlementSchema | IEntitlementUserSchema | null = rawNewImage
    ? (DynamoDB.Converter.unmarshall(rawNewImage) as unknown as
        | IEntitlementSchema
        | IEntitlementUserSchema)
    : null;
  const oldImage: IEntitlementSchema | IEntitlementUserSchema | null = rawOldImage
    ? (DynamoDB.Converter.unmarshall(rawOldImage) as unknown as
        | IEntitlementSchema
        | IEntitlementUserSchema)
    : null;

  logger.verbose(`Handling ${eventName} event`, { oldImage, newImage });

  if (!newImage && !oldImage) {
    throw new Error("Both new and old image are undefined. Not sure how this happened");
  }

  // For MODIFY events, calculate changed fields
  const changedFields =
    eventName === "MODIFY"
      ? Object.keys(newImage!).filter((key) => !isEqual(oldImage![key], newImage![key]))
      : [];

  // Determine which record to use (prefer the new image if available)
  const recordData: RecordData = newImage || oldImage!;

  // Build the SNS message
  const message: CDCSNSMessage<{ record: typeof recordData }> = {
    sourceType: "dynamodb",
    tableName: getTableNameFromARN(record.eventSourceARN)!,
    eventID: record.eventID ?? "",
    sequenceNumber: record.dynamodb?.SequenceNumber ?? "",
    eventName,
    eventSource: record.eventSource ?? "",
    eventSourceARN: record.eventSourceARN ?? "",
    eventVersion: record.eventVersion ?? "",
    data: { record: recordData },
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

  const insertSNSTopic = getEnvVar("CDC_ENTITLEMENT_INSERTED_SNS_ARN");
  const modifySNSTopic = getEnvVar("CDC_ENTITLEMENT_MODIFIED_SNS_ARN");
  const removedSNSTopic = getEnvVar("CDC_ENTITLEMENT_REMOVED_SNS_ARN");

  const orgFeatureFlagCache: Record<string, Partial<FeatureFlags>> = {};
  const relevantFeatureFlags: [keyof FeatureFlags, ...(keyof FeatureFlags)[]] = [
    "release-entitlements",
  ];

  for (const record of event.Records) {
    const orgID = record.dynamodb?.NewImage?.orgID?.S ?? record.dynamodb?.OldImage?.orgID?.S;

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
  message: CDCSNSMessage<{ record: RecordData }>;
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
