import type { AWSError, Response } from "aws-sdk";

import { ApiResponse, AWSUtils, type Api, type IApiResponse, type IContext } from "@core/common";

type ITransactionResponse = {
  approxNumberOfRemainingMessages?: number;
  numberOfReceivedMessages?: number;
};

export class Transactions {
  private static ruleWasEnabled = false;

  private static getQueueUrl(env: string) {
    return `https://sqs.us-west-2.amazonaws.com/563373298995/card-transaction-${env}-dlq`;
  }

  private static SQSReceiveMessage(sqs: any, env: string) {
    return sqs
      .receiveMessage({
        QueueUrl: Transactions.getQueueUrl(env),
        MaxNumberOfMessages: 10,
      })
      .promise();
  }

  private static SQSGetQueueAttributes(sqs: any, env: string) {
    return sqs
      .getQueueAttributes({
        QueueUrl: Transactions.getQueueUrl(env),
        AttributeNames: ["ApproximateNumberOfMessages"],
      })
      .promise();
  }

  private static SQSDeleteMessage(sqs: any, message: any, env: string) {
    return sqs
      .deleteMessage({
        QueueUrl: Transactions.getQueueUrl(env),
        ReceiptHandle: message.ReceiptHandle,
      })
      .promise();
  }

  private static async publish(ctx: IContext, message: string) {
    const sns = AWSUtils.createSNS(ctx, { apiVersion: "2010-03-31" });

    return sns
      .publish({
        Message: message,
        MessageAttributes: {
          slot: {
            DataType: "String",
            StringValue: ctx.alias || "stable",
          },
        },
        TargetArn: `arn:aws:sns:us-west-2:563373298995:card-transaction-${ctx.env}`,
      })
      .promise();
  }

  private static async handleRule(ctx: IContext, enable: boolean) {
    if (Transactions.ruleWasEnabled && enable) {
      return;
    }
    try {
      const cwEvents = AWSUtils.createCloudWatchEvents(ctx, { apiVersion: "2015-10-07" });
      const params = {
        Name: `TransactionsRestore_${ctx.env}`,
      };
      const req: { $response: Response<object, AWSError> } = await (enable
        ? cwEvents.enableRule(params).promise()
        : cwEvents.disableRule(params).promise());

      if (req?.$response?.error) {
        throw new Error(req.$response.error.message);
      } else if (req?.$response?.data) {
        ctx.logger.verbose(`Rule ${enable ? "enabled" : "disabled"} successfully`);
      } else {
        throw new Error(`Could not ${enable ? "enable" : "disable"} rule`);
      }

      Transactions.ruleWasEnabled = enable;
    } catch (error) {
      ctx.logger.error(JSON.stringify(error));
    }
  }

  static async restore(request: Api.IRequest, ctx: IContext): Promise<IApiResponse<any>> {
    const sqs = AWSUtils.createSQS(ctx, { apiVersion: "2012-11-05" });

    const response: ITransactionResponse = {};

    // receive messages from SQS DLQ.
    const sqsReceiveMsgReq = await Transactions.SQSReceiveMessage(sqs, ctx.env);

    if (sqsReceiveMsgReq?.$response?.error) {
      ctx.logger.error("Could not receive DLQ messages", {
        error: sqsReceiveMsgReq.$response.error,
      });
      return ApiResponse.fromStatusCode(
        sqsReceiveMsgReq.$response.error.statusCode,
        sqsReceiveMsgReq.$response.error.message,
      );
    }

    if (sqsReceiveMsgReq?.Messages) {
      // successfully received messages.
      ctx.logger.verbose("Received SQS DLQ messages", { messages: sqsReceiveMsgReq.Messages });
      response.numberOfReceivedMessages = sqsReceiveMsgReq.Messages.length;

      // send messages to SNS topic
      for (const msg of sqsReceiveMsgReq.Messages) {
        const snsPublishReq = await Transactions.publish(ctx, JSON.stringify(msg));

        // delete the message from SQS DLQ, after it was sent to SNS.
        if (snsPublishReq?.$response?.data) {
          await Transactions.SQSDeleteMessage(sqs, msg, ctx.env);
        }
      }
    }

    // get an approximate number of messages left in the queue.
    const sqsGetQueueAttrsReq = await Transactions.SQSGetQueueAttributes(sqs, ctx.env);
    if (sqsGetQueueAttrsReq?.Attributes) {
      response.approxNumberOfRemainingMessages = Number(
        sqsGetQueueAttrsReq.Attributes.ApproximateNumberOfMessages,
      );

      // if there're messages left, enable a rule to run the "restore" method every 5 minutes,
      // or disable the rule.
      const enable = response.approxNumberOfRemainingMessages > 0;
      await Transactions.handleRule(ctx, enable);
    }

    if (response.numberOfReceivedMessages || response.approxNumberOfRemainingMessages) {
      return ApiResponse.ok(response);
    }

    return ApiResponse.noContent();
  }
}
