import * as AWS from "aws-sdk";

import type { IContext } from "@core/common";

export class SNSPublisher {
  private slotAlias: string;
  private snsPublisher: AWS.SNS;
  private topicARN: string;

  private static instances: Record<string, SNSPublisher> = {};

  public static getInstance(ctx: IContext, topicPrefix: string) {
    let instance = SNSPublisher.instances[topicPrefix];
    if (!instance) {
      instance = new SNSPublisher(ctx, topicPrefix);
      SNSPublisher.instances[topicPrefix] = instance;
    }

    return instance;
  }

  private constructor(ctx: IContext, topicPrefix: string) {
    const region = ctx.config?.region || "us-west-2";
    this.slotAlias = ctx.alias || "stable";
    this.topicARN = `arn:aws:sns:${region}:${ctx.accountID}:${topicPrefix}-${ctx.env}`;
    this.snsPublisher = new AWS.SNS({
      region,
      apiVersion: "2010-03-31",
    });
  }

  public publish(
    message: any,
    subject: string,
    messageAttributes?: AWS.SNS.MessageAttributeMap,
  ): Promise<AWS.SNS.PublishResponse> {
    if (!messageAttributes) messageAttributes = {};
    messageAttributes.slot = {
      DataType: "String",
      StringValue: this.slotAlias,
    };

    return this.snsPublisher
      .publish({
        Message: JSON.stringify(message),
        MessageAttributes: messageAttributes,
        TargetArn: this.topicARN,
        Subject: subject,
      })
      .promise();
  }
}
