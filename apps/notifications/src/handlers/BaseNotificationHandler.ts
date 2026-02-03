import _ from "lodash";

import { notificationRecipientKeys, type NotificationRecipient } from "@core/center-sdk";
import type { IContext } from "@core/common";

import type { IAdditionalDataList, IEmailNotification } from "../types";

export abstract class BaseNotificationHandler {
  abstract checkAndSendNotification(
    ctx: IContext,
    settings: IEmailNotification,
    additionData: IAdditionalDataList,
  ): void | Promise<void>;

  protected getRecipientsList(
    settings: IEmailNotification,
    userMapByID: Record<string, NotificationRecipient>,
  ): NotificationRecipient[] {
    const recipientIDs = new Set<string>(settings.recipients);
    const recipients: NotificationRecipient[] = [];
    for (const userID of recipientIDs) {
      const user = userMapByID[userID];
      if (!user) {
        continue;
      }
      recipients.push({
        ..._.pick(user, notificationRecipientKeys),
        ID: userID,
      });
    }
    return recipients;
  }
}
