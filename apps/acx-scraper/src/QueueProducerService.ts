import type { SQS } from "aws-sdk";
import _ from "lodash";

import { CIDError, type IContext } from "@core/common";
import { Trace } from "@core/logger";

import { TransactionsConfig, type IQueuedEnvelopeMsg, type QueueType } from "./types";

/** takes raw level2 events and queues them */
export class QueueProducerService {
  private _sqs: SQS;
  private _ctx: IContext;

  constructor(ctx: IContext) {
    this._sqs = new ctx.params!.SQS!({ region: ctx.config.region });
    this._ctx = ctx;
  }

  async enqueueRawMessage(rawMessage: any, type: QueueType): Promise<SQS.SendMessageResult> {
    const queueURL = TransactionsConfig.getQueueName(this._ctx, type);
    const envelope: IQueuedEnvelopeMsg = {
      type,
      body: rawMessage,
    };
    try {
      return await this._sqs
        .sendMessage({
          QueueUrl: queueURL,
          MessageGroupId: this._ctx.env,
          MessageDeduplicationId: rawMessage.dedupID,
          MessageBody: JSON.stringify(envelope),
        })
        .promise();
    } catch (error) {
      // Errors will be swallowed by upstream code, so make sure this shows up in datadog.
      Trace.exception(error);
      this._ctx.logger.error("Failed to enqueue level2 data", {
        error: CIDError.exposeErrorProperties(error),
        envelope,
      });
      throw error;
    }
  }
}
