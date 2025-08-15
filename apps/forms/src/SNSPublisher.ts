import * as AWS from "aws-sdk";

import type { IContext } from "@core/common";

export class SNSPublisher {
  private snsPublisher: AWS.SNS;

  // @ts-expect-error TS2322
  static instance: SNSPublisher = null;

  static getInstance() {
    if (!SNSPublisher.instance) {
      SNSPublisher.instance = new SNSPublisher();
    }

    return SNSPublisher.instance;
  }

  constructor() {
    this.snsPublisher = new AWS.SNS({
      region: "us-west-2",
      apiVersion: "2010-03-31",
    });
  }

  static async publishDraftForm(formID: string, ctx: IContext) {
    const { orgID } = ctx.user;
    const snsPublisher = SNSPublisher.getInstance();
    await snsPublisher
      .publish({
        message: JSON.stringify({ key: orgID, formID }),
        subject: JSON.stringify({ key: orgID, formID }),
        topicARN: `arn:aws:sns:us-west-2:563373298995:eventbus-form-activate-${ctx.env}`,
        ctx,
      })
      .then((response) => {
        ctx.logger.verbose("Successfully sent SNS message", { response });
      })
      .catch((err) => {
        ctx.logger.error("Failed to send SNS message", { error: err });
      });
  }

  static async publishUpdatedListItem(listItem: any, ctx: IContext) {
    const { orgID } = ctx.user;
    const snsPublisher = SNSPublisher.getInstance();
    try {
      const record = {
        entityType: "listitem",
        eventType: "update",
        key: orgID,
        data: listItem,
      };
      ctx.logger.verbose("SNS event will be sent", { record });
      const res = await snsPublisher.publish({
        message: JSON.stringify(record),
        subject: JSON.stringify({ key: orgID, listItemID: listItem[0]?.ID }),
        topicARN: `arn:aws:sns:us-west-2:563373298995:eventbus-listitem-update-${ctx.env}`,
        ctx,
      });
      ctx.logger.verbose("Successfully sent SNS message", { res });
    } catch (err) {
      ctx.logger.error("Failed to send SNS message", { error: err });
    }
  }

  public publish(
    {
      message,
      subject,
      topicARN,
      ctx,
    }: {
      ctx: IContext;
      message: string;
      subject: string;
      topicARN: string;
    },

    // @ts-expect-error TS2366
  ): Promise<AWS.SNS.Types.PublishResponse> {
    if (this.snsPublisher) {
      return this.snsPublisher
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
        })
        .promise();
    }
  }
}
