import type { IContext, IUser } from "@core/common";

import type { IAdditionalDataList, IEmailNotification } from "../types";

// This type aligns with the type EmailRecipient in apps/emails/src/types/api/ReimbursementEmail.ts
export type Recipient = Pick<IUser, "ID" | "emailAddress" | "firstName" | "lastName">;

export abstract class BaseNotificationHandler {
  abstract checkAndSendNotification(
    ctx: IContext,
    settings: IEmailNotification,
    additionData: IAdditionalDataList,
  ): void | Promise<void>;

  protected getRecipientsList(
    settings: IEmailNotification,
    userMapByID: Record<string, IUser>,
  ): Recipient[] {
    const recipients: {
      ID: string;
      emailAddress: string;
      firstName: string;
      lastName: string;
    }[] = [];
    settings.recipients.forEach((userID) => {
      const isExist = recipients.some((recipient) => recipient.ID === userID);
      const user = userMapByID[userID];
      if (user && !isExist) {
        recipients.push({
          ID: userID,
          firstName: user.firstName,
          lastName: user.lastName,
          emailAddress: user.emailAddress,
        });
      }
    });
    return recipients;
  }
}
