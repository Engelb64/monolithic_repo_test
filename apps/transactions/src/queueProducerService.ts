import type { SQS } from "aws-sdk";

import type { IEventHeader } from "@core/comdata";
import type { IContext } from "@core/common";
import type { IQueuedEnvelopeMsg } from "@core/sqs";

import { TransactionsConfig, type AllowedQueueTypes } from "./types";

// takes raw webhook events and queues them
export class QueueProducerService {
  private _type: AllowedQueueTypes;
  private ctx: IContext;
  private _sqs: SQS;

  constructor(ctx: IContext, type: AllowedQueueTypes) {
    this.ctx = ctx;
    this._type = type;
    this._sqs = new ctx.params!.SQS!(ctx);
  }

  async enqueueRawMessage(rawMessage: IEventHeader): Promise<SQS.SendMessageResult> {
    const envelope: IQueuedEnvelopeMsg = {
      type: this._type,
      body: rawMessage,
    };
    try {
      const queueURL = TransactionsConfig.getQueueName(this.ctx.env, this._type);
      const data: SQS.SendMessageResult = await this._sqs
        .sendMessage({
          QueueUrl: queueURL,
          MessageGroupId: this.ctx.env, // unused
          MessageDeduplicationId: rawMessage.id,
          MessageBody: JSON.stringify(envelope),
        })
        .promise();
      return data;
    } catch (error) {
      this.ctx.logger.error("Failed to queue transaction", {
        error,
        envelope,
      });
      throw error;
    }
  }
}
