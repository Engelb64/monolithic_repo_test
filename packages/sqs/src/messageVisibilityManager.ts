import type { SQS } from "aws-sdk";

import type { IContext } from "@core/common";

import type { MessageVisibilityManagerParams } from "./types";

export default class MessageVisibilityManager {
  private timeout?: NodeJS.Timeout;

  private readonly ctx: IContext;
  private readonly queueUrl: string;
  private readonly queue: SQS;
  private readonly visibilityTimeout: number;

  public constructor({ ctx, queueUrl, queue, visibilityTimeout }: MessageVisibilityManagerParams) {
    this.ctx = ctx;
    this.queueUrl = queueUrl;
    this.queue = queue;
    this.visibilityTimeout = visibilityTimeout;
  }

  public startHidingMessage(message: SQS.Message): void {
    this.clear();

    this.ctx.logger.verbose("Hiding message with receipt handle", {
      receiptHandle: message.ReceiptHandle,
      visibilityTimeout: this.visibilityTimeout,
    });

    this.resetMessageVisibility(message);

    this.timeout = setInterval(
      () => {
        this.resetMessageVisibility(message);
      },
      Math.ceil(this.visibilityTimeout * 1000 * 0.8),
    );
  }

  public clear(): void {
    if (this.timeout) {
      clearTimeout(this.timeout);

      this.timeout = undefined;
    }
  }

  private resetMessageVisibility(message: SQS.Message): void {
    if (!message.ReceiptHandle) {
      return;
    }

    this.ctx.logger.verbose("Resetting message visibility", {
      receiptHandle: message.ReceiptHandle,
      visibilityTimeout: this.visibilityTimeout,
    });

    this.queue.changeMessageVisibility(
      {
        ReceiptHandle: message.ReceiptHandle,
        QueueUrl: this.queueUrl,
        VisibilityTimeout: this.visibilityTimeout,
      },
      (error) => {
        if (error) {
          this.ctx.logger.error("Error resetting message visibility", {
            error,
            receiptHandle: message.ReceiptHandle,
          });
        }
      },
    );
  }
}
