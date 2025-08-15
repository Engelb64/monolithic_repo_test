import type * as AWS from "aws-sdk";

import type { IContext } from "@core/common";

export class SNSPublisher<T> {
  private sns: AWS.SNS;
  private fnMessage: (o: T) => string;
  private fnSubject: (o: T) => string;
  private topicARN: string;
  private ctx: IContext;

  constructor(ctx: IContext, fnMessage: (T) => string, fnSubject: (T) => string, topicARN: string) {
    // @ts-expect-error TS18048
    this.sns = new ctx.params.SNS({
      region: ctx.config.region,
      apiVersion: "2010-03-31",
    });
    this.fnMessage = fnMessage;
    this.fnSubject = fnSubject;
    this.topicARN = topicARN;
    this.ctx = ctx;
  }

  // @ts-expect-error TS2366
  public publish(message: T): Promise<AWS.SNS.Types.PublishResponse> {
    if (this.sns) {
      return this.sns
        .publish({
          Message: this.fnMessage(message),
          Subject: this.fnSubject(message),
          TargetArn: this.topicARN,
          MessageAttributes: {
            slot: {
              DataType: "String",
              StringValue: this.ctx.alias || "stable",
            },
          },
        })
        .promise();
    }
  }
}
