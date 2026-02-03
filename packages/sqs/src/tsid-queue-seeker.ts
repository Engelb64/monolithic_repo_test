import type { SQS } from "aws-sdk";

import { CIDError, type IContext } from "@core/common";

import MessageVisibilityManager from "./messageVisibilityManager";
import type {
  MessageProcessingService,
  QueuePollingOptions,
  SQSSeekerConfig,
  SQSSeekerParams,
} from "./types";

export class SQSSeeker {
  private ctx: IContext;
  private queuePollingOptions: QueuePollingOptions;
  private config: SQSSeekerConfig;
  private queueService: SQS;
  private messageProcessingService: MessageProcessingService;
  private onFinish: () => void;
  private messageVisibilityManager: MessageVisibilityManager;

  constructor({
    ctx,
    config,
    queueService,
    messageProcessingService,
    onFinish = () => {
      // do nothing
    },
  }: SQSSeekerParams) {
    this.ctx = ctx;
    this.config = config;
    this.queueService = queueService;
    this.messageProcessingService = messageProcessingService;
    this.onFinish = onFinish;
    this.queuePollingOptions = {
      QueueUrl: config.QUEUE_URL,
      MaxNumberOfMessages: config.maxMessagesPerPoll,
      VisibilityTimeout: config.visibilityTimeoutSeconds,
      WaitTimeSeconds: config.waitTimeoutSeconds,
      MessageAttributeNames: ["All"],
    };

    this.messageVisibilityManager = new MessageVisibilityManager({
      ctx,
      queue: queueService,
      queueUrl: config.QUEUE_URL,
      visibilityTimeout: config.visibilityTimeoutSeconds ?? 120,
    });
  }

  public async start() {
    try {
      for (;;) {
        await this.doStuff();
      }
    } catch (error) {
      this.ctx.logger.error("SQSSeeker crashed: ", {
        error: CIDError.exposeErrorProperties(error),
      });

      // eslint-disable-next-line unicorn/no-process-exit
      process.exit(1);
    }
  }

  private async doStuff() {
    //The service will long-poll for the duration specified in the configuration,
    //and return between zero and a max of 10 messages. After that, async.forever
    //will trigger the service to long-poll again. Messages get processed nearly
    //instantaneously as a result.
    try {
      const data = await this.queueService.receiveMessage(this.queuePollingOptions).promise();

      const messages = data.Messages;
      if (messages) {
        this.ctx.logger.verbose(`${messages.length} message(s) retrieved from queue.`);

        // Its possible to override and perform each process in series
        for (const message of messages) {
          try {
            if (this.config.hideMessageWhileProcessing) {
              this.messageVisibilityManager.startHidingMessage(message);
            }

            await this.messageProcessingService.processMessage(this, message);
          } catch (error) {
            this.ctx.logger.error("Failed processing message", {
              error: CIDError.exposeErrorProperties(error),
            });

            return error;
          } finally {
            this.messageVisibilityManager.clear();
          }
        }
      }
      this.onFinish();
    } catch (error) {
      this.ctx.logger.error("Failed getting messages from SQS", { error });

      this.onFinish();
      return error;
    }
  }

  public removeFromQueue(message: SQS.Message) {
    try {
      if (!message.ReceiptHandle) {
        this.ctx.logger.warn("No receipt handle to delete message from queue.");

        return;
      }

      //Remove the message from the queue.
      const deleteOptions = {
        QueueUrl: this.config.QUEUE_URL,
        ReceiptHandle: message.ReceiptHandle,
      };

      this.queueService.deleteMessage(deleteOptions, (err: any, data: any) => {
        if (err) {
          this.ctx.logger.error("Failed to delete message from queue", { error: err });

          throw err;
        }

        this.ctx.logger.info("Deleted from queue!", { data });
      });
    } catch (error) {
      this.ctx.logger.error("FATAL - UNABLE TO DELETE MESSAGE FROM QUEUE!", { error });

      throw error;
    }
  }
}
