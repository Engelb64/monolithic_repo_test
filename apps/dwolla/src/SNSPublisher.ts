import type { SNS } from "aws-sdk";

import type { IContext } from "@core/common";

import type { SNSDwollaEventData } from "./types";

export class SNSPublisher {
  public static async publishDwollaEvent(data: SNSDwollaEventData, ctx: IContext) {
    const { orgID, ID: userID } = ctx.user;

    try {
      ctx.logger.info("SNS event will be sent", { orgID, data });
      const response = await SNSPublisher.publish(
        JSON.stringify(data),
        JSON.stringify({ key: orgID }),
        `arn:aws:sns:us-west-2:563373298995:dwolla-event-${ctx.env}.fifo`,
        ctx,
        userID,
      );
      ctx.logger.info("Successfully sent SNS message", { orgID, response });
    } catch (err) {
      ctx.logger.error("Failed to send SNS message", { orgID, error: err });
    }
  }

  // eslint-disable-next-line max-params
  private static publish(
    message: string,
    subject: string,
    topicARN: string,
    ctx: IContext,
    MessageGroupId?: string,
  ): Promise<AWS.SNS.Types.PublishResponse> {
    return (ctx.params!.SNS as unknown as SNS)
      .publish({
        Message: message,
        MessageAttributes: {
          slot: {
            DataType: "String",
            StringValue: ctx.alias || "stable",
          },
        },
        TargetArn: topicARN,
        Subject: subject,
        MessageGroupId,
      })
      .promise();
  }
}
