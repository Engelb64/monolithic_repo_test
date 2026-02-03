import { assert } from "console";
import { SQS } from "aws-sdk";

import type { IContext } from "@core/common";

import type { IQueuedEnvelopeMsg, ISQSMessageBody, QueueType } from "./types";

export type ISQSClient = {
  send(message: ISQSMessageBody, dedupID?: string): Promise<SQS.SendMessageResult>;
  setCtx(ctx: IContext): void;
};

export const MAX_DELAY_SECONDS = 900; //  15 minutes
export const MSG_CADENCE_SECONDS = 5;

// Wrapper class for SQS that makes it play nicer with our lambda environments.
export class SQSClient implements ISQSClient {
  private ctx!: IContext;
  private type: QueueType;
  private name: string;
  private sqs!: SQS;
  private sqsOptions?: SQS.Types.ClientConfiguration;
  private overrideName: string | undefined;
  private noEnvelope: boolean;

  /**
   * @param type queue type, to be embedded in each message
   * @param name Queue queue name (suffix portion) for each known SQS queue.
   *             The actual URI for the queue will include an environment
   *             prefix and other properties via the following schema:
   *             https://sqs.{REGION}.amazonaws.com/{ACCOUNT_ID}/cid-{ENV}-{QUEUE_NAME}
   * @param options
   * @param ctx Optional. More likely to let the lambda call setCtx() after initialization
   * @param overrideName Optional. Override default QueueURL construction
   * @param noEnvelope Optional. If false then send will wrap the message in an envelope for
   *                   the MessageBody. If true then the MessageBody is set to the message
   */
  constructor({
    type,
    name,
    options = {},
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
    this.sqsOptions = options ?? {};
    this.overrideName = overrideName;
    this.noEnvelope = !!noEnvelope;
    if (ctx) this.setCtx(ctx);
  }

  public setCtx(ctx: IContext): void {
    assert(ctx.config?.region);
    this.ctx = ctx;
    this.sqs = new SQS(
      this.sqsOptions || {
        region: this.ctx.config?.region,
        httpOptions: { timeout: 10000 },
      },
    );
  }

  private getQueueURL(): string {
    // Support both new and old style services
    const accountID = this.ctx.accountID || (this.ctx.config as any)?.accountID;
    assert(this.ctx.config?.region);
    assert(accountID);
    assert(this.ctx.env);
    return this.overrideName
      ? `https://sqs.${this.ctx.config?.region}.amazonaws.com/${accountID}/${this.overrideName}`
      : `https://sqs.${this.ctx.config?.region}.amazonaws.com/${accountID}/cid-${this.ctx.env}-${this.name}`;
  }

  public async send(
    message: ISQSMessageBody,
    dedupID?: string,
    delayInSeconds?: number,
  ): Promise<SQS.SendMessageResult> {
    const queueUrl = this.getQueueURL();
    if (this.ctx?.alias === "$LATEST" && !this.ctx?.params?.IsUnitTest) {
      throw new Error(
        "Misconfigured service has alias set to $LATEST. Fix this in cf-template.json.",
      );
    }
    try {
      const envelope = this.noEnvelope
        ? message
        : {
            type: this.type,
            body: message,
          };
      this.ctx.logger.verbose(`Submit SQS to ${queueUrl} on slot ${this.ctx.alias || "stable"}`);
      const envelopedMessage: SQS.Types.SendMessageRequest = {
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify(envelope),
        MessageAttributes: {
          slot: {
            StringValue: this.ctx.alias || "stable",
            DataType: "String",
          },
        },
      };
      // The following properties are only for FIFO queues (https://docs.aws.amazon.com/cli/latest/reference/sqs/send-message.html)
      if (queueUrl.includes("fifo")) {
        envelopedMessage.MessageDeduplicationId = dedupID;
        envelopedMessage.MessageGroupId = this.ctx.env;
      } else if (delayInSeconds) {
        // DelaySeconds is only available for standard queues
        envelopedMessage.DelaySeconds = delayInSeconds;
      }
      const response = await this.sqs.sendMessage(envelopedMessage).promise();
      return response;
    } catch (error) {
      this.ctx.logger.error("Error enqueueing SQS message", {
        error,
        queueUrl,
      });
      throw error;
    }
  }

  private getCustomQueueURL(): string {
    // Support only new formatting
    const accountID = this.ctx.accountID || (this.ctx.config as any)?.accountID;
    assert(this.ctx.config?.region);
    assert(accountID);
    assert(this.ctx.env);
    return `https://sqs.${this.ctx.config?.region}.amazonaws.com/${accountID}/${this.name}_${this.ctx.env}`;
  }

  public async customQueueSend(
    message: ISQSMessageBody,
    dedupID?: string,
  ): Promise<SQS.SendMessageResult> {
    const queueUrl = this.getCustomQueueURL();
    if (this.ctx?.alias === "$LATEST" && !this.ctx?.params?.IsUnitTest) {
      throw new Error(
        "Misconfigured service has alias set to $LATEST. Fix this in cf-template.json.",
      );
    }
    try {
      const envelope: IQueuedEnvelopeMsg = {
        type: this.type,
        body: message,
      };
      this.ctx.logger.verbose(`Submit SQS to ${queueUrl} on slot ${this.ctx.alias || "stable"}`);
      const envelopedMessage: any = {
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify(envelope),
        MessageAttributes: {
          slot: {
            StringValue: this.ctx.alias || "stable",
            DataType: "String",
          },
        },
      };
      // The following properties are only for FIFO queues (https://docs.aws.amazon.com/cli/latest/reference/sqs/send-message.html)
      if (queueUrl.includes("fifo")) {
        envelopedMessage.MessageDeduplicationId = dedupID;
        envelopedMessage.MessageGroupId = this.ctx.env;
      }
      const response = await this.sqs.sendMessage(envelopedMessage).promise();
      return response;
    } catch (error) {
      this.ctx.logger.error("Error enqueueing SQS message", {
        error,
        queueUrl,
      });
      throw error;
    }
  }
}
