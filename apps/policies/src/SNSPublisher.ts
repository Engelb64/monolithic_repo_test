import { isArray, isEmpty } from "lodash";

import type { IApproverStatus, IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";

import type { IMultipleApprover } from "./engine/Actions";

export type INotificationEvent = {
  ID: string;
  amount: number;
  expenseType: {
    ID: string;
    name: string;
  };
  flagged: boolean;
  merchant: any;
  spender: {
    ID: string;
    fullName: string;
  };
};

export class SNSPublisher {
  private snsService: AWS.SNS;
  // @ts-expect-error TS2322
  private static instance: SNSPublisher = null;

  static getInstance(ctx: IContext) {
    if (!SNSPublisher.instance) {
      SNSPublisher.instance = new SNSPublisher(ctx);
    }

    return SNSPublisher.instance;
  }

  constructor(ctx: IContext) {
    // @ts-expect-error TS18048
    this.snsService = new ctx.params.SNS({
      region: ctx.config.region,
      apiVersion: "2010-03-31",
    });
  }

  static createSendNotificationToApproverEvent(
    expense: IExpense,
    approver: Partial<IApproverStatus>,
  ): INotificationEvent;

  static createSendNotificationToApproverEvent(
    expense: IExpense,
    approver: Partial<IMultipleApprover>,
  ): INotificationEvent;

  static createSendNotificationToApproverEvent(
    expense: IExpense,
    approver: any,
  ): INotificationEvent {
    const event = {
      ID: expense.ID,
      expenseType: {
        ID: expense.expenseTypeID,
        name: expense.expenseTypeName,
      },
      amount: expense.amount,
      merchant: expense.merchant,
      flagged: isArray(expense.flags) && !isEmpty(expense.flags),
      approver: approver
        ? {
            ID: approver.userID || approver.ID,
            fullName:
              approver.fullName ||
              approver.userFullName ||
              `${approver.firstName} ${approver.lastName}`,
          }
        : null,
      spender: {
        ID: expense.userID,
        fullName: expense.userFullName,
      },
    };

    // @ts-expect-error TS2322
    return event;
  }

  static async publishApproverNotification(eventData: INotificationEvent, ctx: IContext) {
    const { orgID } = ctx.user;
    const snsPublisher = SNSPublisher.getInstance(ctx);
    try {
      const record = {
        entityType: "expense",
        eventType: "sendNotificationToApprover",
        key: orgID,
        data: eventData,
      };
      ctx.logger.verbose("SNS event will be sent", { record });
      const response = await snsPublisher.publish({
        message: JSON.stringify(record),
        subject: JSON.stringify({ key: orgID }),
        topicARN: `arn:aws:sns:${ctx.config?.region}:${ctx.accountID}:eventbus-expense-sendnotificationtoapprover-${ctx.env}`,
        ctx,
      });
      ctx.logger.verbose("Successfully sent SNS message", { response });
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
    if (this.snsService) {
      return this.snsService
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
