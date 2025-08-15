import type { SQS } from "aws-sdk";

import { AWSUtils, type IContext } from "@core/common";

export class SQSManager {
  static async sendSQSMessage<DataType>(
    ctx: IContext,
    data: DataType,
    queueName: string,
  ): Promise<SQS.SendMessageResult> {
    const sqs = AWSUtils.createSQS(ctx);
    const queueUrl = ctx.config?.queues?.[queueName];
    if (!queueUrl) throw new Error("Cannot get queueUrl");
    const params: SQS.SendMessageRequest = {
      MessageBody: JSON.stringify(data),
      QueueUrl: queueUrl,
      MessageAttributes: {
        slot: {
          StringValue: ctx.alias || "stable",
          DataType: "String",
        },
      },
    };

    const result = await sqs.sendMessage(params).promise();
    ctx.logger.verbose("Got messageID from SQS:", { MessageId: result.MessageId });
    return result;
  }
}
