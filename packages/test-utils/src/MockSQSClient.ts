import type { SQSBatchResponse, SQSRecord } from "aws-lambda";
import type { SQS } from "aws-sdk";
import { v4 as uuidv4 } from "uuid";

import { Utils, type IContext } from "@core/common";
import type { LambdaApi } from "@core/service";
import type { ISQSClient, ISQSMessageBody, QueueType } from "@core/sqs";

import { Mocks } from ".";

/**
 * Implementation of ISQSClient for testing, which includes methods for sending
 * events, along with a number of helper methods for receiving and validating
 * data, and submitting events to API classes for handling.
 */
export class MockSQSClient implements ISQSClient {
  public queuedRecords: SQSRecord[] = [];

  // @ts-expect-error TS2564
  private ctx: IContext;
  private type: QueueType;
  private name: string;
  private noEnvelope: boolean;
  private overrideName: string | undefined;

  // signature matches cid-sqs#SQSClient
  constructor({
    type,
    name,
    options: _options = {},
    ctx,
    overrideName,
    noEnvelope,
  }: {
    name: string;
    type: QueueType;
    ctx?: IContext;
    noEnvelope?: boolean;
    options?: SQS.Types.ClientConfiguration;
    overrideName?: string | undefined;
  }) {
    this.type = type;
    this.name = name;
    this.noEnvelope = Boolean(noEnvelope);
    if (ctx) this.setCtx(ctx);
    if (overrideName) this.overrideName = overrideName;
  }

  public setCtx(ctx: IContext): void {
    this.ctx = ctx;
  }

  public get length(): number {
    return this.queuedRecords.length;
  }

  private formatSQSRecord(message: ISQSMessageBody, dedupID?: string): SQSRecord {
    const envelope: ISQSMessageBody = this.noEnvelope
      ? message
      : {
          type: this.type,
          body: message,
        };
    const queueName = this.overrideName ?? `cid-${this.ctx?.env}-${this.name}`;
    return {
      messageId: Utils.newID(),
      // SQS records require the body to be encoded as a string. In our case, that's JSON.
      body: JSON.stringify(envelope),
      // Needed for services that watch specific queues
      eventSourceARN: `arn:aws:sqs:mockEnv:mockAccountID:${queueName}`,
      receiptHandle: `fake-handle-${uuidv4()}`,
      attributes: {
        // AWSTraceHeader?: string | undefined;
        ApproximateReceiveCount: "fake",
        SentTimestamp: "fake",
        SenderId: "fake",
        ApproximateFirstReceiveTimestamp: "fake",
        // SequenceNumber?: string | undefined;
        MessageGroupId: this.ctx?.env,
        MessageDeduplicationId: dedupID,
      },
      messageAttributes: {},
      md5OfBody: "fake",
      eventSource: "aws:sqs",
      awsRegion: "fake",
    };
  }

  /**
   * Mock submitting a message to SQS.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async send(message: ISQSMessageBody, dedupID?: string): Promise<SQS.SendMessageResult> {
    const record = this.formatSQSRecord(message, dedupID);
    this.queuedRecords.push(record);
    return {
      MessageId: record.messageId,
    };
  }

  // sendMessage(params: SQS.Types.SendMessageRequest, callback?: (err: AWSError, data: SQS.Types.SendMessageResult) => void): Request<SQS.Types.SendMessageResult, AWSError>;

  /**
   * Pop a record off of the queue (usually for tests that want to verify the full details
   * of a submitted message).
   */
  public receive(): SQSRecord | undefined {
    return this.queuedRecords.pop();
  }

  // receiveMessage(params: SQS.Types.ReceiveMessageRequest, callback?: (err: AWSError, data: SQS.Types.ReceiveMessageResult) => void): Request<SQS.Types.ReceiveMessageResult, AWSError>;

  /**
   * Mimic Lambda submitting an SQS message to the API for processing.
   * Note that this mimics the "one and only one record" configuration that
   * our services currently rely on, not the "up to 10 records" that Lambda
   * sends by default.
   */
  public async sendToLambda(
    api: LambdaApi,
    message: ISQSMessageBody,
    dedupID?: string,
  ): Promise<SQSBatchResponse> {
    const record = this.formatSQSRecord(message, dedupID);
    const SQSEvent = { Records: [record] };
    return (await api.invoke(SQSEvent, Mocks.LambdaContext)) as SQSBatchResponse;
  }
}
