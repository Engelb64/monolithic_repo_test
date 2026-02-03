import type { DynamoDBRecord, StreamRecord } from "aws-lambda";

/**
 * This is the format of the SQS event body for events redirected from CDC SNS message queues.
 * Most of the properties are added by SQS itself, so we really only care about TopicArn and Message.
 */
export type CDCSQSMessage = {
  /** JSON encoded original SNS message in CDCBaseSNSEvent format */
  Message: string;
  MessageAttributes: Record<string, { Type: string; Value: string }>;
  MessageId: string;
  SequenceNumber: string;
  /** ISO formatted timestamp */
  Timestamp: string;
  /** Original SNS message ARN e.g. arn:aws:sns:us-west-2:563373298995:cdc-cards-stage.fifo */
  TopicArn: string;
  Type: "Notification";
  UnsubscribeURL: string;
};

/**
 * Each relevant event should provide new and old values that can be filtered on.
 * @todo This type will need to be expanded if we want to track things like "record added to nested array"
 */
export type RelevantEvent = {
  new: unknown;
  old: unknown;
};

export type RelevantEvents = Record<string, RelevantEvent>;

/**
 * Base structure for SNS CDC events (should we ever add more than just DynamoDB).
 */
type CDCBaseSNSEvent = {
  /**
   * Because DynamoDB records can be larger than SNS records (and there can be two copies in each event)
   * we can only track Map of relevant/important property paths that changed in this event. Subscribers
   * to the SNS feed can then use these keys to filter only relevant events for processing.
   *
   * Subscribers can access the full raw event in S3, though in most cases should prefer to query the
   * canonical data source to ensure they are acting on most up-to-date version of the record.
   *
   * Tracking create/delete can also be handled by checking the ID property.
   * E.g. `ID: {new: "value", old: null}` would indicate a newly-created document.
   */
  relevantEvents: RelevantEvents;
  /**
   * S3 bucket containing the raw event data.
   */
  s3Bucket: string;
  /**
   * S3 key containing the raw event data.
   */
  s3Key: string;
  /**
   * Name of the table for this event.
   */
  tableName: string;
  /**
   * ISO timestamp corresponding to the approximate time the event was generated in the database.
   */
  timestamp: string;
};

/**
 * SNS event structure for CDC events from DynamoDB.
 */
export type CDCDynamoSNSEvent = CDCBaseSNSEvent & {
  eventID: NonNullable<DynamoDBRecord["eventID"]>;
  eventName: NonNullable<DynamoDBRecord["eventName"]> | "";
  eventSource: NonNullable<DynamoDBRecord["eventSource"]>;
  eventSourceARN: NonNullable<DynamoDBRecord["eventSourceARN"]>;
  eventVersion: NonNullable<DynamoDBRecord["eventVersion"]>;
  /** Unstructured keys provided by the event stream, along with any additional ones added by the CDC handler. */
  keys: Record<string, unknown>;
  sequenceNumber: NonNullable<StreamRecord["SequenceNumber"]>;
  sourceType: "dynamodb";
};
