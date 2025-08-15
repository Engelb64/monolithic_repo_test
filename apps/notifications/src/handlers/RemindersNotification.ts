import { keyBy } from "lodash";

import type { IContext } from "@core/common";

import {
  Frequency,
  NotificationType,
  type IAdditionalDataList,
  type IEmailNotification,
} from "../types";
import { BaseNotificationHandler } from "./BaseNotificationHandler";

export class RemindersNotification extends BaseNotificationHandler {
  private isValidNotification(settings: IEmailNotification): boolean {
    // @ts-expect-error this needs to be looked at
    return (
      settings?.recipients.length &&
      settings?.meta?.daysOfWeek?.length &&
      !!settings?.meta?.frequency
    );
  }

  private async sendReminders(ctx: IContext, type: NotificationType, data) {
    const mapExpenseStatusToType = {
      [NotificationType.SUBMITTAL_REMINDERS]: "unsubmitted",
      [NotificationType.APPROVAL_REMINDERS]: "pendingapproval",
    };

    const message = {
      orgID: ctx.user.orgID,
      service: "expenses",
      reminderType: mapExpenseStatusToType[type],
      ...data,
    };

    const params = {
      Message: JSON.stringify(message),
      TopicArn: `arn:aws:sns:${ctx.config.region}:${ctx.accountID}:emails-send-reminders-${ctx.env}`,
      MessageAttributes: {
        slot: {
          DataType: "String",
          StringValue: ctx.alias || "stable",
        },
      },
    };

    // @ts-expect-error this needs to be looked at
    const sns: AWS.SNS = new ctx.params.SNS({ region: ctx.config.region });
    await sns.publish(params).promise();
  }

  private getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  private isTargetDay(frequency: Frequency, daysOfWeek: number[]): boolean {
    const today = new Date();
    const dayOfWeek = today.getUTCDay();
    const daysInTheMonth = this.getDaysInMonth(today.getUTCFullYear(), today.getUTCMonth());
    return (
      (frequency === Frequency.Weekly && daysOfWeek.includes(dayOfWeek)) ||
      (frequency === Frequency.LastWeekOfTheMonth &&
        today.getUTCDate() > daysInTheMonth - 7 &&
        daysOfWeek.includes(dayOfWeek))
    );
  }

  async checkAndSendNotification(
    ctx: IContext,
    settings: IEmailNotification,
    additionData: IAdditionalDataList,
  ) {
    if (!this.isValidNotification(settings)) {
      const msg = `${settings.type} notification will be skipped due to invalid settings`;
      ctx.logger.warn(msg, { settings });
      return;
    }
    try {
      // @ts-expect-error this needs to be looked at
      if (this.isTargetDay(settings.meta.frequency, settings.meta.daysOfWeek)) {
        const userMapByID = keyBy(additionData.userList, "ID");
        const recipients = this.getRecipientsList(settings, userMapByID);
        if (recipients.length === 0) {
          ctx.logger.warn("Cannot find active users to send the notification");
          return;
        }
        ctx.logger.verbose("Sending reminders");
        await this.sendReminders(ctx, settings.type, { replyTo: recipients });
      }
    } catch (e) {
      ctx.logger.error("Something went wrong", { error: e });
      throw new Error("Something went wrong");
    }
  }
}
