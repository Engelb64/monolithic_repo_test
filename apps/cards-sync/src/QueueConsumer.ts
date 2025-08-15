import type { SQS } from "aws-sdk";
import { v4 } from "uuid";

import type { IContext } from "@core/common";
import type { SQSSeeker } from "@core/sqs";

import { startCardsSync } from "./CardsSync";
import CardsSyncMessage from "./CardsSyncMessage";
import { type QueueConsumer } from "./types";

const initQueueConsumer = (ctx: IContext): QueueConsumer => {
  const configureContext = (message: SQS.Message) => {
    const requestID = v4();

    ctx.logger.set({ requestid: requestID });
    ctx.requestID = requestID;
    ctx.alias = message.MessageAttributes?.slot?.StringValue || "stable";
  };

  const processMessage = async (queueSucker: SQSSeeker, rawMessage: SQS.Message) => {
    queueSucker.removeFromQueue(rawMessage);

    configureContext(rawMessage);

    ctx.logger.info("Message arriving from queue", rawMessage);

    const result = CardsSyncMessage.parse(rawMessage);
    if (!result.success) {
      ctx.logger.error("Invalid message", result.error);

      return;
    }

    await startCardsSync(ctx, result.data);
  };

  return {
    processMessage,
  };
};

export default initQueueConsumer;
