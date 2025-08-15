import type * as AWS from "aws-sdk";

import { AWSUtils, type IContext } from "@core/common";

export class SNSPublisher {
  private ctx: IContext;
  private snsPublisher: AWS.SNS;
  private webhookTopicARNPart = "arn:aws:sns:us-west-2:563373298995:card-transaction-";
  static instance: SNSPublisher | null = null;

  static getInstance(ctx: IContext) {
    if (!SNSPublisher.instance) {
      SNSPublisher.instance = new SNSPublisher(ctx);
    }

    return SNSPublisher.instance;
  }

  constructor(ctx: IContext) {
    this.ctx = ctx;
    this.snsPublisher = AWSUtils.createSNS(ctx, { apiVersion: "2010-03-31" });
  }

  public async publish(message: any, subject: string): Promise<void> {
    if (this.snsPublisher) {
      const topic = `${this.webhookTopicARNPart}${this.ctx.env}`;
      await this.snsPublisher
        .publish({
          Message: JSON.stringify(message),
          MessageAttributes: {
            slot: {
              DataType: "String",
              StringValue: this.ctx.alias || "stable",
            },
          },
          TargetArn: topic,
          Subject: subject,
        })
        .promise();
    }
  }
}
