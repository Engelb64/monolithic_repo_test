import type { SNS } from "aws-sdk";
import _ from "lodash";

import {
  CardBehavior,
  CardFormat,
  CardStatus,
  getCycleFrequencyText,
  type ICardApprovalRequest,
  type ICardEntry,
  type ICardLockInfo,
  type ScheduledCardEvent,
  type TCardBehavior,
} from "@core/cards-sdk";
import { Card, Expenses, Organizations, Users, type IExpense } from "@core/center-sdk";
import {
  ActionsSubjectCode,
  AlertsSubjectCode,
  CIDError,
  RoleCode,
  Utils,
  type IContext,
  type IDeviceToken,
  type INotification,
  type IUser,
  type SendPushNotificationInput,
} from "@core/common";
import type { IDBClient } from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import { Mongo } from "./mongo";
import type { IosPushNotification, SendNotificationToApproverEvent } from "./types";

export enum DeviceType {
  Android = "android",
  iOS = "ios",
}

const deviceAllowedNotifications = {
  [DeviceType.Android]: [
    AlertsSubjectCode.Test,
    AlertsSubjectCode.ApprovalPending,
    AlertsSubjectCode.CardApprovalRequest,
    AlertsSubjectCode.CardStatusChanged,
    AlertsSubjectCode.CardLimitChange,
    AlertsSubjectCode.NewCardIssued,
    AlertsSubjectCode.NewExpense,
    AlertsSubjectCode.OneTimeCardUsed,
    AlertsSubjectCode.PushApproachingNewExpirationSpender,
    AlertsSubjectCode.PushCardRenewalNotification,
    AlertsSubjectCode.PushDidReceiveCard,
    AlertsSubjectCode.SendBack,
    AlertsSubjectCode.TransactionDeclined,
  ],
  [DeviceType.iOS]: [
    AlertsSubjectCode.Test,
    AlertsSubjectCode.ApprovalPending,
    AlertsSubjectCode.CardApprovalRequest,
    AlertsSubjectCode.CardStatusChanged,
    AlertsSubjectCode.CardLimitChange,
    AlertsSubjectCode.NewCardIssued,
    AlertsSubjectCode.NewExpense,
    AlertsSubjectCode.OneTimeCardUsed,
    AlertsSubjectCode.PushApproachingNewExpirationSpender,
    AlertsSubjectCode.PushCardRenewalNotification,
    AlertsSubjectCode.PushDidReceiveCard,
    AlertsSubjectCode.SendBack,
    AlertsSubjectCode.TransactionDeclined,
  ],
};

export type IReplacementCardMeta = {
  cardID: string;
  reasonCode: string;
  replacementFor: string;
  statusCode: CardStatus;
};

export type IIssueNewCardMeta = {
  cardFormat: CardFormat;
  cardID: string;
  orgID: string;
  userID: string;
};

export type ICardStatusChangeMeta = {
  cardID: string;
  orgID: string;
  statusCode: CardStatus;
  userID: string;
  cardBehavior?: TCardBehavior;
  cardFormat?: CardFormat;
};

export type IOneTimeCardUsedMeta = {
  cardID: string;
  orgID: string;
  statusCode: CardStatus;
  userID: string;
  cardBehavior?: TCardBehavior;
  cardFormat?: CardFormat;
};

export type IDeclineMessage = {
  amount: string;
  cardToken: string;
  declineCode: string;
  merchant: string;
  expirationDate?: string;
};

type GetNotificationTextForCardDeclineEventInput = {
  amount: string;
  declineCode: string;
  merchant: string;
  cycleFrequency?: string;
};

type GetNotificationTextForCardStatusChangeInput = {
  last4: string;
  orgName: string;
  statusCode: CardStatus;
  userFullname: string;
  lockInfo?: ICardLockInfo;
  scheduledEvents?: ScheduledCardEvent[];
};

type SendIOSNotificationInput = {
  notification: INotification;
  tokens: string[];
  user: IUser;
};

type SendAndroidNotificationInput = {
  notification: INotification;
  tokens: string[];
  user: IUser;
};

type SendNotificationToDeviceInput = {
  payload: string;
  token: string;
  user: IUser;
};

function getArticle(word: string): string {
  const lowerWord = word.toLowerCase();
  const startsWithVowel = /^[aeiou]/.test(lowerWord);
  return startsWithVowel ? "an" : "a";
}

export const areNotificationsDisabled = async (
  ctx: IContext,
  {
    orgID,
    user,
  }:
    | { user: Pick<IUser, "orgID" | "ID" | "loginID">; orgID?: never }
    | { orgID: string; user?: never },
): Promise<boolean> => {
  return (
    (await ctx.params?.featureFlags?.getFlagValue(
      user
        ? {
            organization: { key: user.orgID },
            user: { key: user.ID, email: user.loginID },
          }
        : {
            organization: { key: orgID },
          },
      "kill-switch-disable-notifications",
    )) ?? false
  );
};

export class Service {
  static async addNotification(record: INotification, ctx: IContext) {
    ctx.logger.verbose("adding notification to the notifications table", { record });

    try {
      const db = Service.getDatabase(ctx);

      return await db.write({
        tableName: "Notifications",
        itemToPut: record,
      });
    } catch (error) {
      ctx.logger.error("Error adding notification to db", { error, notification: record });
      throw error;
    }
  }

  static getDatabase(ctx: IContext): IDBClient {
    return ctx.params?.dbClient;
  }

  static async handleTransactionDeclineEvent(data: IDeclineMessage, ctx: IContext) {
    const { declineCode, cardToken, amount, merchant } = data;

    const card = await Card.getByReferenceID(ctx, cardToken, true);

    if (!card) {
      ctx.logger.warn(`Cannot find card ${cardToken} in env ${ctx.env}.`);
      return;
    }

    const cycleFrequency = getCycleFrequencyText(card);

    ctx.logger.info(`Have been found ${card.cardReferenceID} card in ${card.orgID} org.`);
    ctx.user.orgID = card.orgID;

    const user = await Users.getByID_private(card.cardholderID, ctx, card.orgID);
    if (!user || user.archived) {
      throw new Error(`User with ID ${card.cardholderID} not found`);
    }
    if (user.loginDecommissioned) {
      return null;
    }
    if (await areNotificationsDisabled(ctx, { user })) {
      return null;
    }

    const advancedCardDeclineNotificationsEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: card.orgID },
        user: { key: user.ID, email: user.emailAddress },
      },
      "release-advanced-card-decline-notifications",
    );

    if (!advancedCardDeclineNotificationsEnabled) {
      return null;
    }

    const notificationMessage = Service.getNotificationTextForCardDeclineEvent(ctx, {
      declineCode: declineCode.toString(),
      amount,
      merchant,
      cycleFrequency,
    });

    if (!notificationMessage.text) {
      return null;
    }

    const notification: INotification = {
      ID: Utils.newID(),
      subjectCode: AlertsSubjectCode.TransactionDeclined,
      userID: user.ID,
      orgID: card.orgID,
      text: _.get(notificationMessage, "text", ""),
      meta: {
        cardID: card.ID,
        userID: user.ID,
        orgID: card.orgID,
      },
      version: "3.0.0",
      isRead: false,
      sentDateTime: new Date().toISOString(),
      pushNotificationTitle: _.get(notificationMessage, "title", ""),
      pushNotificationBody: _.get(notificationMessage, "text", ""),
    };

    await Service.addNotification(notification, ctx);

    await Service.sendPushNotification(ctx, {
      notification,
      userID: user.ID,
      recipient: user,
    });

    return null;
  }

  static async handleCardStatusChangeEvent(card: ICardEntry, ctx: IContext) {
    //create notification payload
    //generate meta for card status change
    if (card.isProvisioning === "Y") {
      return null;
    }
    const {
      ID: cardID,
      cardholderID: userID,
      orgID,
      statusCode,
      last4,
      lockInfo,
      cardFormat,
      cardBehavior,
      scheduledEvents,
    } = card;
    const cardStatusChangeMeta: ICardStatusChangeMeta = {
      cardID,
      statusCode,
      orgID,
      userID,
      cardFormat: cardFormat || CardFormat.physical,
      cardBehavior: cardBehavior || CardBehavior.standard,
    };

    if (statusCode === CardStatus.Lost || statusCode === CardStatus.Stolen) {
      return null;
    }

    const org = await Organizations.getOrganization(orgID, ctx);

    const user = await Users.getByID_private(userID, ctx);
    if (!user || user.archived) {
      throw new Error(`User with ID ${userID} not found`);
    }
    if (user.loginDecommissioned) {
      return null;
    }
    if (await areNotificationsDisabled(ctx, { user })) {
      return null;
    }

    const userFullname = `${user.firstName} ${user.lastName}`;

    const notificationMessage = Service.getNotificationTextForCardStatusChange(ctx, {
      statusCode,
      last4: last4 ?? "",
      orgName: org.name,
      userFullname,
      lockInfo,
      scheduledEvents,
    });

    const notification: INotification = {
      ID: Utils.newID(),
      subjectCode: AlertsSubjectCode.CardStatusChanged,
      userID,
      orgID,
      text: _.get(notificationMessage, "text", ""),
      meta: cardStatusChangeMeta,
      version: "3.0.0",
      isRead: false,
      sentDateTime: new Date().toISOString(),
      pushNotificationTitle: _.get(notificationMessage, "title", ""),
      pushNotificationBody: _.get(notificationMessage, "text", ""),
    };

    await Service.addNotification(notification, ctx);

    //send push notification
    ctx.logger.verbose("notification added to db, now lets send push notification.");

    await Service.sendPushNotification(ctx, {
      notification,
      userID,
      recipient: user,
    });

    return null;
  }

  static async handleCardIsPendingCloseEvent(card: ICardEntry, ctx: IContext) {
    if (card.isProvisioning === "Y") {
      return null;
    }

    const {
      ID: cardID,
      statusCode,
      cardFormat,
      cardholderID: userID,
      orgID,
      cardBehavior,
      isPendingClose,
    } = card;

    // How did we get here with this set to false?
    if (!isPendingClose) {
      return null;
    }

    let notification: INotification | undefined = undefined;
    if (cardBehavior == CardBehavior.singleTransaction) {
      const title = "One-Time Card has been used";
      const text = "Your card will close when the transaction settles.";
      const meta: IOneTimeCardUsedMeta = {
        cardID,
        statusCode,
        cardBehavior,
        cardFormat,
        orgID,
        userID,
      };
      notification = {
        ID: Utils.newID(),
        subjectCode: AlertsSubjectCode.OneTimeCardUsed,
        userID,
        orgID,
        text,
        meta,
        version: "3.0.0",
        isRead: false,
        sentDateTime: new Date().toISOString(),
        pushNotificationTitle: title,
        pushNotificationBody: text,
      };
    } else {
      // In the future, there will be additional behaviors/notifications for different card behaviors.
    }

    // Unrecognized card behavior, or not in a good state to send the notification
    if (!notification) {
      return null;
    }

    // const org = await Organizations.getOrganization(orgID, ctx);

    const user = await Users.getByID_private(userID, ctx);
    if (!user || user.archived) {
      throw new Error(`User with ID ${userID} not found`);
    }
    if (user.loginDecommissioned) {
      return null;
    }
    if (await areNotificationsDisabled(ctx, { user })) {
      return null;
    }

    await Service.addNotification(notification, ctx);

    //send push notification
    ctx.logger.verbose("notification added to db, now lets send push notification.");

    await Service.sendPushNotification(ctx, {
      notification,
      userID,
      recipient: user,
    });

    return null;
  }

  static async handleSendBackExpenseEvent(data: { ID: string }, ctx: IContext) {
    try {
      const expense = await Expenses.getByID(ctx, { expenseID: data.ID, skipInjection: true });

      if (!expense) {
        throw ApiResponse.notFound(`Expense with ID ${data.ID} not found`);
      }

      const notification: INotification = {
        ID: Utils.newID(),
        pushNotificationTitle: "Send back expense",
        pushNotificationBody: `Send back expense ${expense.ID}.`,
        subjectCode: AlertsSubjectCode.SendBack,
        isSilent: true,
        meta: {
          expenseID: expense.ID,
          orgID: expense.orgID,
          userID: expense.userID,
        },
      };
      ctx.logger.verbose("send back notification", { notification });

      await Service.sendPushNotification(ctx, {
        notification,
        userID: expense.userID,
      });
    } catch (err) {
      ctx.logger.error(`Failed to send sendBack notification for expense ${data?.ID}`, {
        error: err,
      });
      throw err;
    }
  }

  static async handleNewExpenseEvent(
    {
      ID: expenseID,
      userID: recipientID,
      amount,
      merchant: { name: merchantName },
      isOOP,
    }: IExpense,
    ctx: IContext,
  ) {
    const amountInDollars = Utils.penniesToDollarString(amount);
    const { orgID } = ctx.user;

    const receiptRequired = true;

    if (!receiptRequired || isOOP) {
      ctx.logger.verbose(
        `${
          isOOP ? "Out-of-Pocket" : "Receipt is not required for this"
        } expense (${expenseID}). Push notification will not be sent.`,
      );
      return null;
    }

    const org = await Organizations.getOrganization(orgID, ctx);

    const notification: INotification = {
      ID: Utils.newID(),
      pushNotificationTitle: `$${amountInDollars} at ${merchantName}`,
      pushNotificationBody: `Snap a photo of the receipt if required by the policy for ${org.name}.`,
      subjectCode: AlertsSubjectCode.NewExpense,
      meta: {
        expenseID,
        orgID,
        userID: recipientID,
      },
    };
    ctx.logger.verbose("notification", { notification });

    await Service.sendPushNotification(ctx, {
      notification,
      userID: recipientID,
    });
  }

  static async handleSendNotificationToApprover(
    {
      spender,
      expenseType,
      amount,
      approver: { ID: recipientID },
      ID: expenseID,
      merchant: { name: merchantName },
    }: SendNotificationToApproverEvent,
    ctx: IContext,
  ) {
    const amountInDollars = Utils.penniesToDollarString(amount);
    const { orgID } = ctx.user;

    const subjectCode = AlertsSubjectCode.ApprovalPending;

    const org = await Organizations.getOrganization(orgID, ctx);

    const article = getArticle(expenseType?.name);

    const notification: INotification = {
      pushNotificationTitle: String(spender?.fullName),
      pushNotificationBody: `Submitted ${article} ${expenseType?.name} expense of $${amountInDollars} at ${merchantName} for ${org.name}.`,
      subjectCode,
      meta: {
        expenseID,
        orgID,
        userID: recipientID,
      },
    };

    await Service.sendPushNotification(ctx, {
      notification,
      userID: recipientID,
    });

    return null;
  }

  static async handleCardApprovalRequestNotification(
    {
      cardApprovalRequestID,
      requestor,
      cardInfo: { userID, limit, shippingMethod, address, cardFormat, firstName, lastName },
      status,
      purpose,
    }: ICardApprovalRequest & { cardApprovalRequestID: string },
    ctx: IContext,
  ) {
    const { items: allUsers } = await Users.getAllInOrg(ctx);
    const travelArranger = allUsers.find((user) => user.ID === requestor);
    const guestTraveler = allUsers.find((user) => user.ID === userID);
    const FMs = allUsers.filter((user) => user.roles.includes(RoleCode.FM)).map((user) => user.ID);
    const { orgID } = ctx.user;
    const limitInDollars = limit / 100;

    const subjectCode = AlertsSubjectCode.CardApprovalRequest;

    const org = await Organizations.getOrganization(orgID, ctx);

    const notification: INotification = {
      pushNotificationTitle: "A new card request",
      pushNotificationBody: `${travelArranger?.firstName} ${travelArranger?.lastName} has submitted a Guest Card request for ${org.name} with a $${limitInDollars} limit  for ${guestTraveler?.firstName} ${guestTraveler?.lastName}.`,
      subjectCode,
      meta: {
        cardRequestID: cardApprovalRequestID,
        limit,
        requestor: {
          ID: travelArranger?.ID,
          name: `${travelArranger?.firstName} ${travelArranger?.lastName}`,
        },
        requestedFor: {
          ID: guestTraveler?.ID,
          name: `${guestTraveler?.firstName} ${guestTraveler?.lastName}`,
        },
        status,
        shippingMethod,
        shippingAddress: address,
        cardFormat,
        firstName,
        lastName,
        purpose,
        orgID,
      },
    };

    for (const FM of FMs) {
      try {
        const notificationToSend = _.merge(notification, { meta: { userID: FM } });
        await Service.sendPushNotification(ctx, {
          notification: notificationToSend,
          userID: FM,
        });
      } catch (err) {
        ctx.logger.error(`Error sending push notification to ${FM}`, { error: err });
      }
    }
  }

  static async handleIssueNewCardEvent(
    {
      orgID,
      ID: cardID,
      cardFormat,
      cardholderID: userID,
    }: {
      ID: string;
      cardFormat: CardFormat;
      cardholderID: string;
      orgID: string;
    },
    ctx: IContext,
  ) {
    const cardMeta: IIssueNewCardMeta = {
      cardID,
      cardFormat,
      orgID,
      userID,
    };

    ctx.logger.verbose("issue meta new card", { cardMeta });

    const org = await Organizations.getOrganization(orgID, ctx);

    const notificationText =
      cardFormat === CardFormat.physical
        ? `A card has been added to your account for ${org.name}.`
        : `A virtual card has been added to your account and is ready to be used for ${org.name}!`;
    const notificationTitle = "New card added to your account";
    const notification: INotification = {
      ID: Utils.newID(),
      subjectCode: AlertsSubjectCode.NewCardIssued,
      userID,
      orgID,
      text: notificationText,
      meta: cardMeta,
      version: "3.0.0",
      isRead: false,
      sentDateTime: new Date().toISOString(),
      pushNotificationTitle: notificationTitle,
      pushNotificationBody: notificationText,
    };
    ctx.logger.verbose("notification", { notification });

    await Service.addNotification(notification, ctx);

    //send push notification
    ctx.logger.verbose("notification added to db, now lets send push notification.");

    await Service.sendPushNotification(ctx, {
      notification,
      userID,
    });

    return null;
  }

  static async handleDeleteUser(data: { ID: string }, ctx: IContext) {
    const notifications = await Mongo.getOrgNotificationByOrgID(ctx);
    ctx.logger.verbose(`Have been found ${notifications.length} notifications`);
    let needSaveNotifications = false;
    notifications.forEach((n) => {
      if (n.recipients?.length) {
        const updatedRecipients = n.recipients.filter((userID) => userID !== data.ID);
        if (updatedRecipients.length < n.recipients.length) {
          n.recipients = updatedRecipients;
          needSaveNotifications = true;
          ctx.logger.verbose(
            `User ${data.ID} was deleted from recipients of ${n.type} notification`,
          );
        }
      }
    });
    if (needSaveNotifications) {
      await Mongo.updateOrgNotifications(ctx, notifications);
    }
  }

  static async getNotificationsForUser(userID: string, ctx: IContext): Promise<INotification[]> {
    ctx.logger.verbose(`going to retrieve notifications from db for user ${userID}`);
    const db = Service.getDatabase(ctx);

    try {
      const items = await db.read<INotification>("Notifications", {
        indexName: "userID-index",
        key: {
          userID,
        },
      });

      ctx.logger.verbose("returning notifications list", { items });
      return items;
    } catch (err) {
      ctx.logger.error(`Failed to retrieve notifications for user ${userID}`, { error: err });
      throw err;
    }
  }

  static async getNotificationsByID(
    notificationID: string,
    ctx: IContext,
  ): Promise<INotification[]> {
    ctx.logger.verbose(`going to retrieve notifications from db for ID ${notificationID}`);

    const db = Service.getDatabase(ctx);

    try {
      const items = await db.read<INotification>("Notifications", {
        indexName: "ID-index",
        key: {
          ID: notificationID,
        },
      });
      ctx.logger.verbose("returning notification", { items });

      return items;
    } catch (err) {
      ctx.logger.error(`Failed to retrieve notifications for ID ${notificationID}`, { error: err });
      throw ApiResponse.serverError();
    }
  }

  static getNotificationTextForCardDeclineEvent(
    ctx: IContext,
    { merchant, amount, cycleFrequency, declineCode }: GetNotificationTextForCardDeclineEventInput,
  ) {
    const declineMessages: Record<string, { text: string; title: string }> = {
      "785": {
        title: "Transaction Declined - Amount Limit Exceeded",
        text: `Your transaction at ${merchant} for $${amount} was declined because it exceeds the card's single transaction limit. Contact your admin for assistance.`,
      },
      "786": {
        title: "Transaction Declined - Daily Limit Exceeded",
        text: `Your transaction at ${merchant} for $${amount} was declined because it exceeds the card's daily limit. Contact your admin for assistance.`,
      },
      "787": {
        title: `Transaction Declined - ${_.capitalize(cycleFrequency)} Limit Exceeded`,
        text: `Your transaction at ${merchant} for $${amount} was declined because it exceeded the card's ${cycleFrequency} spending limit. Contact your admin for assistance.`,
      },
      "790": {
        title: "Transaction Declined - Merchant Not Allowed",
        text: `Your transaction at ${merchant} for $${amount} was declined because your company restricts this type of merchant. Contact your admin for assistance.`,
      },
    };

    return declineMessages[declineCode] ?? { title: "", text: "" };
  }

  static getNotificationTextForCardStatusChange(
    ctx: IContext,
    {
      statusCode,
      last4,
      orgName,
      userFullname,
      lockInfo,
      scheduledEvents,
    }: GetNotificationTextForCardStatusChangeInput,
  ) {
    let text = "";
    let title = "";

    const lockScheduledEvent = scheduledEvents?.find((event) => event.type === "admin-lock");
    switch (statusCode) {
      case CardStatus.Open:
        title = "Card Unlocked";
        text = `Your card for ${orgName} has been unlocked and is ready to use.`;
        break;
      case CardStatus.IssuedInactive:
        title = "New card added to your account";
        text = `A new card has been issued for ${orgName}. It will be delivered in 4-5 business days.`;
        break;
      case CardStatus.Lost:
        title = "Card Locked";
        text = `Your card for ${orgName} has been reported lost and has been closed.`;
        break;
      case CardStatus.Stolen:
        title = "Card Locked";
        text = `Your card for ${orgName} has been reported stolen and has been closed.`;
        break;
      case CardStatus.NoWithdrawals:
        title = "ATM Withdrawals Blocked";
        text = `ATM withdrawals have been blocked for ${orgName}.`;
        break;
      case CardStatus.Closed:
        title = "Card Closed";
        text = `Your card for ${orgName} ending in ${last4} has been closed.`;
        break;
      case CardStatus.LostCardNotCaptured:
        title = "Card Closed";
        text = `Your card for ${orgName} has been reported lost and has been closed.`;
        break;
      case CardStatus.StolenCardNotCaptured:
        title = "Card Closed";
        text = `Your card for ${orgName} has been reported stolen and has been closed.`;
        break;
      case CardStatus.Inactive:
        if (lockInfo?.isAdminLocked) {
          title = lockScheduledEvent?.endDate ? "Card temporarily locked" : "Card locked";

          text = `Your card ending in ${last4} has been ${
            lockScheduledEvent?.endDate ? "temporarily " : ""
          }locked. To unlock it, please reach out to your Center admin.`;
        } else {
          title = "Card Locked";
          text = `Your card for ${orgName} has been locked. You can unlock it from the CenterCard app.`;
        }
        break;
      case CardStatus.Reissued:
        title = "Replacement Card Issued";
        text = `A replacement card has been issued for ${userFullname} for ${orgName}.`;
        break;
      case CardStatus.FraudBlocked:
        title = "Card Locked";
        text = `Your card for ${orgName} has been locked due to possible fraud. Contact your administrator.`;
        break;
    }
    ctx.logger.verbose("returning text", { text });
    return {
      text,
      title,
    };
  }

  static async markAsRead(notificationID: string, isRead: boolean, ctx: IContext) {
    ctx.logger.verbose(`going to mark notification as read  ${notificationID}`);

    const db = Service.getDatabase(ctx);

    return await db.write({
      tableName: "Notifications",
      itemToPut: {
        ID: notificationID,
        isRead,
      },
    });
  }

  static removeDuplicateARNs(arns?: string[]): string[] {
    return [...new Set(arns || [])];
  }

  static async sendPushNotification(
    ctx: IContext,
    { notification, userID, recipient }: SendPushNotificationInput,
  ): Promise<string | null> {
    let user: IUser | undefined = recipient;

    const sns: SNS = new ctx.params!.SNS!({ region: ctx.config?.region });

    ctx.logger.verbose(`going to fetch user for ${userID}`);

    if (!user) {
      user = await Users.getByID_private(userID, ctx);
    }

    if (!user) {
      throw new Error(`User with ID ${userID} not found`);
    }

    if (await areNotificationsDisabled(ctx, { user })) {
      const message = `Push notification will not be sent because org ${user.orgID} has notifications disabled.`;
      ctx.logger.verbose(message);
      return message;
    }

    if (user.loginDecommissioned) {
      const message = `Push notification will not be sent because ${user.loginID} is decommissioned.`;
      ctx.logger.verbose(message);
      return message;
    }

    if (!user.pushDeviceTokens) {
      const message = `Push notification will not be sent because ${user.loginID} does not have push notifications enabled.`;
      ctx.logger.verbose(message);
      return message;
    }

    if (user.archived) {
      const message = `Push notification will not be sent because ${user.loginID} is archived.`;
      ctx.logger.verbose(message);
      return message;
    }

    if (!Service.isAlertSubjectCode(notification.subjectCode)) {
      const message = `Push notification will not be sent because ${notification.subjectCode} is not an alert subject code.`;
      ctx.logger.warn(message);

      return message;
    }

    try {
      const deviceTokens: IDeviceToken = user.pushDeviceTokens;

      const iosTokens: string[] = Service.removeDuplicateARNs(deviceTokens.ios);
      const androidTokens: string[] = Service.removeDuplicateARNs(deviceTokens.android);
      ctx.logger.verbose("Validating request...");

      const isIOSNotificationAllowed = this.isAllowedNotification(
        DeviceType.iOS,
        notification.subjectCode,
      );
      const isAndroidNotificationAllowed = this.isAllowedNotification(
        DeviceType.Android,
        notification.subjectCode,
      );

      const endpoints: {
        androidEndpoints?: string[];
        iosEndpoints?: string[];
      } = {};

      if (!_.isEmpty(iosTokens) && isIOSNotificationAllowed) {
        await this.sendIOSNotification(ctx, sns, {
          tokens: iosTokens,
          notification,
          user,
        });

        endpoints.iosEndpoints = iosTokens;
      }

      if (!_.isEmpty(androidTokens) && isAndroidNotificationAllowed) {
        await this.sendAndroidNotification(ctx, sns, {
          tokens: androidTokens,
          notification,
          user,
        });

        endpoints.androidEndpoints = androidTokens;
      }

      if (!_.isEmpty(endpoints)) {
        ctx.logger.verbose(`Sending push notification to devices for ${user.loginID}...`, {
          endpoints,
        });
      }
    } catch (error) {
      // Log the error, but don't throw it
      ctx.logger.error("Error sending push notification", {
        error: CIDError.exposeErrorProperties(error),
      });
    }
    return null;
  }

  private static async sendIOSNotification(
    ctx: IContext,
    sns: SNS,
    { tokens, notification, user }: SendIOSNotificationInput,
  ): Promise<void> {
    const iosPushNotification: IosPushNotification = {
      subjectCode: notification.subjectCode,
      meta: notification.meta,
      aps: notification.isSilent
        ? { "content-available": 1 }
        : {
            "thread-id": `${notification.subjectCode}_${user.orgID}`,
            category: `${notification.subjectCode}_${user.orgID}`,
            alert: {
              title: notification.pushNotificationTitle,
              body: notification.pushNotificationBody,
            },
          },
    };

    for (const token of tokens) {
      const payload = JSON.stringify({
        APNS: JSON.stringify(iosPushNotification),
        APNS_SANDBOX: JSON.stringify(iosPushNotification),
      });
      await this.sendNotificationToDevice(ctx, sns, {
        token,
        payload,
        user,
      });
    }
  }

  private static async sendAndroidNotification(
    ctx: IContext,
    sns: SNS,
    { tokens, notification, user }: SendAndroidNotificationInput,
  ): Promise<void> {
    const androidPushNotification = notification.isSilent
      ? {
          data: {
            subjectCode: notification.subjectCode,
            meta: notification.meta,
            content_available: true,
          },
        }
      : {
          data: {
            title: notification.pushNotificationTitle,
            body: notification.pushNotificationBody,
            subjectCode: notification.subjectCode,
            meta: notification.meta,
          },
        };

    for (const token of tokens) {
      const payload = JSON.stringify({
        GCM: JSON.stringify(androidPushNotification),
      });
      await this.sendNotificationToDevice(ctx, sns, {
        token,
        payload,
        user,
      });
    }
  }

  private static async sendNotificationToDevice(
    ctx: IContext,
    sns: SNS,
    { token, payload, user }: SendNotificationToDeviceInput,
  ): Promise<void> {
    const params = {
      TargetArn: token,
      Message: payload,
      MessageStructure: "json",
    };

    try {
      ctx.logger.verbose("Sending push notification.", {
        targetArn: params.TargetArn,
        userID: user.ID,
        userLoginID: user.loginID,
      });
      await sns.publish(params).promise();
    } catch (err) {
      // Log the error, but don't fail the call.
      ctx.logger.warn(`Failed to send push notification to ${params.TargetArn}`, {
        error: CIDError.exposeErrorProperties(err),
        payload,
        userID: user?.ID,
        userLoginID: user.loginID,
      });
      await Service.removeDeviceToken(user.ID, params.TargetArn, ctx);
    }
  }

  private static isAllowedNotification(
    device: DeviceType,
    subjectCode: AlertsSubjectCode,
  ): boolean {
    return deviceAllowedNotifications[device]?.some((allowed) => allowed === subjectCode) ?? false;
  }

  static async removeDeviceToken(userID: string, targetArn: string, ctx: IContext) {
    ctx.logger.verbose("Removing device token...", { userID, targetArn });
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "PUT",
      "/v3.0/{userID}/removedevicetoken",
      ctx,
    );
    request.pathParams = { userID };
    request.body = { platformARN: targetArn };
    try {
      await request.send();
      ctx.logger.verbose("Device token removed");
    } catch (err) {
      ctx.logger.error("Failed to remove device token", {
        error: CIDError.exposeErrorProperties(err),
        userID,
        targetArn,
      });
      throw err;
    }
  }

  static isAlertSubjectCode(subjectCode: string): subjectCode is AlertsSubjectCode {
    return Object.values(AlertsSubjectCode).includes(subjectCode as AlertsSubjectCode);
  }

  static isActionSubjectCode(subjectCode: string): subjectCode is ActionsSubjectCode {
    return Object.values(ActionsSubjectCode).includes(subjectCode as ActionsSubjectCode);
  }

  static validateNotificationProcessorRequiredFields = (
    ctx: IContext,
    data: SendPushNotificationInput,
  ) => {
    ctx.logger.verbose("Validating required fields in message data", { data });
    const validate = (requiredList, obj) => {
      requiredList.forEach((field) => {
        if (!obj[field]) {
          ctx.logger.error("Missing required fields in message data", { field, data: obj[field] });
          throw new Error(
            `Missing required fields in message: ${field}, ${JSON.stringify(obj[field])}`,
          );
        }
      });
    };

    validate(["userID", "notification"], data);
    validate(
      ["orgID", "subjectCode", "pushNotificationBody", "pushNotificationTitle"],
      data.notification,
    );
  };
}
