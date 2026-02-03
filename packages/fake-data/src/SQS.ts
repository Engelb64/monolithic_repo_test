import type { SQSRecord } from "aws-lambda";

import type { CIDFaker } from ".";

/**
 * @property {unknown} body - SQSRecord body, in any format
 * @property {string} queueName - Optional queue name (if blank, will be set to "fake")
 */
type TSQSRecordParams = { body: unknown; queueName?: string };

export class SQS {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  /**
   * Generate and return a fake SQSRecord object for the provided message body.
   *
   * @param {TSQSRecordParams} params
   * @returns SQSRecord with fake data
   */
  public record = ({ body, queueName }: TSQSRecordParams): SQSRecord => {
    return {
      messageId: this.fake.string.uuid(),
      body: JSON.stringify(body),
      eventSourceARN: `arn:aws:sqs:mockEnv:mockAccountID:${queueName || "fake"}`,
      receiptHandle: `fake-handle-${this.fake.string.uuid()}`,
      attributes: {
        // AWSTraceHeader?: string | undefined;
        ApproximateReceiveCount: "fake",
        SentTimestamp: "fake",
        SenderId: "fake",
        ApproximateFirstReceiveTimestamp: "fake",
        SequenceNumber: this.fake.helpers.replaceSymbols("#############################"),
        MessageGroupId: "fake",
        MessageDeduplicationId: "fake",
      },
      messageAttributes: {},
      md5OfBody: "fake",
      eventSource: "aws:sqs",
      awsRegion: "fake",
    };
  };
}
