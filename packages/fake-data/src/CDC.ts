import type { CDCDynamoSNSEvent, CDCSQSMessage } from "@core/cdc";

import type { CIDFaker } from ".";

export class CDC {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public dynamoSNSEvent = (props: Partial<CDCDynamoSNSEvent> = {}): CDCDynamoSNSEvent => {
    const tableName = props.tableName || "fake-TableName";
    const timestamp = props.timestamp || this.fake.date.recent().toISOString();
    return {
      relevantEvents: props.relevantEvents || {},
      s3Bucket: props.s3Bucket || "cid-cdc-data-fakeEnv",
      s3Key: props.s3Bucket || `dynamodb-cdc-${tableName}_FakeEnv`,
      tableName,
      timestamp,
      eventID: "d0ada6107f2fb7d947e5799d6865ce95",
      eventName: props.eventName || this.fake.helpers.arrayElement(["INSERT", "MODIFY", "REMOVE"]),
      eventSource: props.eventSource || "aws:dynamodb",
      eventSourceARN:
        props.eventSourceARN ||
        `arn:aws:dynamodb:us-west-2:123456789012:table/${tableName}/stream/${timestamp}`,
      eventVersion: props.eventVersion || "1.1",
      keys: props.keys ?? {},
      sequenceNumber:
        props.sequenceNumber || this.fake.helpers.replaceSymbols("#############################"),
      sourceType: "dynamodb",
    };
  };

  public sqsMessage = ({
    messageBody,
    tableName,
    topicName = "fake-topic",
  }:
    | {
        messageBody?: never;
        tableName?: string;
        topicName?: string;
      }
    | {
        messageBody?: CDCDynamoSNSEvent;
        tableName?: never;
        topicName?: string;
      } = {}): CDCSQSMessage => {
    return {
      Message: JSON.stringify(messageBody || this.fake.cdc.dynamoSNSEvent({ tableName })),
      MessageAttributes: {},
      MessageId: this.fake.string.uuid(),
      SequenceNumber: this.fake.helpers.replaceSymbols("#############################"),
      Timestamp: this.fake.date.recent().toISOString(),
      TopicArn: `arn:aws:sns:us-west-2:123456789012:${topicName}`,
      Type: "Notification",
      UnsubscribeURL: this.fake.internet.url(),
    };
  };
}
