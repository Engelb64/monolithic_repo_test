import type { SQS } from "aws-sdk";

import {
  ScheduledCardEventType,
  type ICardEntry,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TScheduledCardEventType,
} from "@core/cards-sdk";
import { Users } from "@core/center-sdk";
import {
  AlertsSubjectCode,
  DateTime,
  type IContext,
  type INotification,
  type IUser,
  type SendPushNotificationInput,
} from "@core/common";

import {
  CardScheduler,
  type CardEventPayload,
  type EnrichedScheduledEventInfo,
} from "./CardScheduler";
import { Service } from "./service";

type NotificationData = {
  pushNotificationBody: string;
  pushNotificationTitle: string;
};

type CreateNotificationParams = {
  card: ICardEntry;
  schedule: ScheduledCardEvent | ScheduledCardLimitEvent;
  notificationData?: NotificationData;
  recipientID?: string;
};

export type SendPushNotificationRemindersParams = {
  cardsMap: Record<string, ICardEntry>;
  scheduledEventsInfo: EnrichedScheduledEventInfo[];
  usersMap?: Record<string, IUser>;
};

type GetDataForRemindersParams = {
  effectiveDate: string;
  scheduleTypes?: TScheduledCardEventType[];
};

export type PostExecutionNotificationsData = {
  allScheduledEventsInfo: EnrichedScheduledEventInfo[];
  cardsMap: Record<string, ICardEntry>;
  completedEventsInfo: EnrichedScheduledEventInfo[];
  pendingEventsInfo: EnrichedScheduledEventInfo[];
  usersMap?: Record<string, IUser>;
};

const numbersMap = {
  1: "one",
  2: "two",
  3: "three",
};

export class CardSchedulerNotificationService {
  private static readonly NOTIFICATIONS_PROCESSOR_QUEUE = "notifications-processor";

  private static getQueueURL(ctx: IContext, queueName: string): string {
    return `https://sqs.${ctx.config.region}.amazonaws.com/${ctx.accountID}/${queueName}_${ctx.env}`;
  }

  public static getDaysUntilEffective(effectiveDate: string) {
    const now = DateTime.fromISO(new Date().toISOString());

    const closingDate = DateTime.fromISO(effectiveDate);

    const daysLeft = Math.ceil(closingDate.diff(now, "days").days);
    return daysLeft;
  }

  public static getReminderNotificationData(
    card: ICardEntry,
    eventPayload: CardEventPayload,
  ): NotificationData | null {
    const { childEventId, type, parentEventId, effectiveDate } = eventPayload;
    const { last4 } = card;

    const isChildEvent = Boolean(parentEventId) && !childEventId;
    const hasChildEvent = Boolean(childEventId);
    const daysLeft = this.getDaysUntilEffective(effectiveDate);

    if (type === "close" && daysLeft === 3) {
      return {
        pushNotificationBody: `Your card ending in ${last4} will close in three days. If you have any concerns, please reach out to your Center admin`,
        pushNotificationTitle: "Reminder: Card closes in 3 days",
      };
    }
    if (type === "admin-lock" && !isChildEvent && daysLeft === 1) {
      return {
        pushNotificationBody: `Your card ending in ${last4} will be ${
          hasChildEvent ? "temporarily " : ""
        }locked in one day. To request a change, reach out to your Center admin.`,
        pushNotificationTitle: "Reminder: Card will be locked",
      };
    }
    if (type === "admin-unlock" && !isChildEvent && daysLeft === 1) {
      return {
        pushNotificationBody: `Your card ending in ${last4} will be unlocked in one day. To request a change, reach out to your Center admin`,
        pushNotificationTitle: "Reminder: Card will be unlocked",
      };
    }
    if (type === "limit-change" && isChildEvent && daysLeft === 1) {
      return {
        pushNotificationBody:
          "For more information or to request an extension, please reach out to your Center admin.",
        pushNotificationTitle: "Reminder: Limit ending soon",
      };
    }
    return null;
  }

  public static async getDataForReminders(
    ctx: IContext,
    { effectiveDate, scheduleTypes }: GetDataForRemindersParams,
  ) {
    let scheduledEventsInfo = await CardScheduler.getPendingEventsByEffectiveDate(
      ctx,
      effectiveDate,
    );

    if (scheduleTypes?.length) {
      scheduledEventsInfo = scheduledEventsInfo.filter((event) =>
        scheduleTypes.includes(event.type),
      );
    }

    const { cardIDs, createdByUserIDs } = scheduledEventsInfo.reduce<{
      cardIDs: string[];
      createdByUserIDs: string[];
    }>(
      (acc, { cardId, createdBy }) => {
        acc.cardIDs.push(cardId);
        acc.createdByUserIDs.push(createdBy);
        return acc;
      },
      {
        cardIDs: [],
        createdByUserIDs: [],
      },
    );

    const cardsResult = await Promise.allSettled(
      [...new Set(cardIDs)].map((ID) => Service.getCardByID(ctx, ID)),
    );

    const cards = cardsResult
      .filter(
        (result): result is PromiseFulfilledResult<ICardEntry> => result.status === "fulfilled",
      )
      .map((result) => result.value);
    const cardholderIDs = cards.map(({ cardholderID }) => cardholderID);
    const cardsMap = cards.reduce<Record<string, ICardEntry>>(
      (acc, card) => ((acc[card.ID] = card), acc),
      {},
    );

    const uniqUserIDs = [...new Set([...cardholderIDs, ...createdByUserIDs])];
    const usersResult = await Promise.allSettled(
      uniqUserIDs.map((ID) => Users.getByID_private(ID, ctx)),
    );

    const users = usersResult.reduce<IUser[]>((acc, result) => {
      if (result.status === "fulfilled" && result?.value) {
        acc.push(result.value);
      }
      return acc;
    }, []);

    const usersMap = users.reduce<Record<string, IUser>>((acc, user) => {
      if (user?.ID === undefined) {
        return acc;
      }
      acc[user.ID] = user;
      return acc;
    }, {});

    return {
      scheduledEventsInfo,
      cardsMap,
      usersMap,
    };
  }

  public static async getDataForPostExecutionNotifications(
    ctx: IContext,
    effectiveDate: string,
  ): Promise<PostExecutionNotificationsData> {
    const pendingEventsInfo = await CardScheduler.getPendingEventsByEffectiveDate(
      ctx,
      effectiveDate,
    );
    const completedEventsInfo = await CardScheduler.getCompletedEventsByEffectiveDate(
      ctx,
      effectiveDate,
    );

    const scheduledEventsInfo = [...pendingEventsInfo, ...completedEventsInfo];

    const { cardIDs, createdByUserIDs } = scheduledEventsInfo.reduce<{
      cardIDs: string[];
      createdByUserIDs: string[];
    }>(
      (acc, { cardId, createdBy }) => {
        acc.cardIDs.push(cardId);
        acc.createdByUserIDs.push(createdBy);
        return acc;
      },
      {
        cardIDs: [],
        createdByUserIDs: [],
      },
    );

    const cardsResult = await Promise.allSettled(
      [...new Set(cardIDs)].map((ID) => Service.getCardByID(ctx, ID)),
    );

    const cards = cardsResult
      .filter(
        (result): result is PromiseFulfilledResult<ICardEntry> => result.status === "fulfilled",
      )
      .map((result) => result.value);
    const cardholderIDs = cards.map(({ cardholderID }) => cardholderID);
    const cardsMap = cards.reduce<Record<string, ICardEntry>>(
      (acc, card) => ((acc[card.ID] = card), acc),
      {},
    );

    const uniqUserIDs = [...new Set([...cardholderIDs, ...createdByUserIDs])];
    const usersResult = await Promise.allSettled(
      uniqUserIDs.map((ID) => Users.getByID_private(ID, ctx)),
    );

    const users = usersResult.reduce<IUser[]>((acc, result) => {
      if (result.status === "fulfilled" && result?.value) {
        acc.push(result.value);
      }
      return acc;
    }, []);

    const usersMap = users.reduce<Record<string, IUser>>((acc, user) => {
      if (user?.ID === undefined) {
        return acc;
      }
      acc[user.ID] = user;
      return acc;
    }, {});

    return {
      allScheduledEventsInfo: scheduledEventsInfo,
      pendingEventsInfo,
      completedEventsInfo,
      cardsMap,
      usersMap,
    };
  }

  public static async sendPushNotification(ctx: IContext, params: CreateNotificationParams) {
    const { schedule } = params;
    let notification: SendPushNotificationInput;

    switch (schedule.type) {
      case ScheduledCardEventType.LimitChange: {
        notification = this.createTemporaryLimitNotification(params);
        break;
      }
      case ScheduledCardEventType.AdminLock: {
        notification = this.createAdminLockNotification(params);
        break;
      }
      case ScheduledCardEventType.AdminUnlock: {
        notification = this.createUnlockNotification(params);
        break;
      }
      case ScheduledCardEventType.Close: {
        notification = this.createAutoCloseNotification(params);
        break;
      }
      default: {
        ctx.logger.warn("Unknown schedule type", { schedule });
        return;
      }
    }

    await this.sendToNotificationQueue(ctx, notification);
  }

  public static async sendPushNotificationReminders(
    ctx: IContext,
    { scheduledEventsInfo, cardsMap }: SendPushNotificationRemindersParams,
  ) {
    const notificationPromises = scheduledEventsInfo.reduce<Promise<void>[]>((acc, event) => {
      const { cardId } = event;
      const card = cardsMap[cardId];
      if (card) {
        const notificationData = this.getReminderNotificationData(card, event);
        if (notificationData)
          acc.push(
            this.sendPushNotification(ctx, {
              card,
              schedule: event,
              notificationData,
            }),
          );
      }
      return acc;
    }, []);

    await Promise.allSettled(notificationPromises);
  }

  public static async sendPostExecutionPushNotifications(
    ctx: IContext,
    { completedEventsInfo, cardsMap }: PostExecutionNotificationsData,
  ) {
    const notificationsData = completedEventsInfo
      .filter((event) => event.type === "limit-change")
      .reduce<SendPushNotificationInput[]>((acc, event) => {
        const { cardId, parentEventId, eventId } = event;
        const card = cardsMap[cardId];
        const scheduleId = parentEventId ?? eventId;
        const schedule = card?.scheduledEvents?.find((s) => s.id === scheduleId);
        if (card && schedule) {
          const notification = this.createTemporaryLimitNotification({
            card,
            schedule,
          });
          acc.push(notification);
        }
        return acc;
      }, []);

    await Promise.allSettled(
      notificationsData.map((data) => this.sendToNotificationQueue(ctx, data)),
    );
  }

  private static createTemporaryLimitNotification({
    schedule,
    recipientID,
    card,
    notificationData,
  }: CreateNotificationParams): SendPushNotificationInput {
    const { status, originalLimit } = schedule as ScheduledCardLimitEvent;

    const { orgID, ID, cardFormat, cardBehavior, cardholderID } = card;

    const userID = recipientID || cardholderID;

    const notification: INotification = {
      subjectCode: AlertsSubjectCode.CardLimitChange,
      orgID,
      meta: {
        userID,
        orgID,
        cardID: ID,
        cardFormat,
        cardBehavior,
      },
      pushNotificationBody: notificationData?.pushNotificationBody,
      pushNotificationTitle: notificationData?.pushNotificationTitle,
    };
    if (status === "active" && !notificationData) {
      notification.pushNotificationTitle = "New temporary limit";
      notification.pushNotificationBody =
        "For more information or to request a change, please reach out to your Center admin.";
    }
    if (status === "completed" && !notificationData) {
      notification.pushNotificationTitle = `Card limit is now $${originalLimit}.`;
      notification.pushNotificationBody =
        "Your temporary limit has ended and your card has reverted back to its previous limit.";
    }
    return {
      notification,
      userID,
    };
  }

  private static createAutoCloseNotification({
    schedule,
    recipientID,
    card,
    notificationData,
  }: CreateNotificationParams): SendPushNotificationInput {
    const { effectiveDate } = schedule;

    const { orgID, ID, cardFormat, cardBehavior, cardholderID, last4 } = card;

    const userID = recipientID || cardholderID;

    const notification: INotification = {
      subjectCode: AlertsSubjectCode.CardStatusChanged,
      orgID,
      meta: {
        userID,
        orgID,
        cardID: ID,
        cardFormat,
        cardBehavior,
      },
      pushNotificationBody: notificationData?.pushNotificationBody,
      pushNotificationTitle: notificationData?.pushNotificationTitle,
    };

    if (!notificationData) {
      const daysLeft = this.getDaysUntilEffective(effectiveDate);
      const daysString = numbersMap[daysLeft] || daysLeft;

      notification.pushNotificationBody = `Your card ending in ${last4} will close in ${daysString} day${
        daysLeft > 1 ? "s" : ""
      }. If you have any concerns, please reach out to your Center admin.`;
      notification.pushNotificationTitle = `Reminder: Card closes in ${daysLeft} day${
        daysLeft > 1 ? "s" : ""
      }`;
    }

    return {
      notification,
      userID,
    };
  }

  private static createAdminLockNotification({
    schedule,
    recipientID,
    card,
    notificationData,
  }: CreateNotificationParams): SendPushNotificationInput {
    const { effectiveDate, endDate } = schedule;
    const { last4, cardholderID, orgID, ID, cardFormat, cardBehavior } = card;

    const userID = recipientID || cardholderID;

    const notification: INotification = {
      subjectCode: AlertsSubjectCode.CardStatusChanged,
      orgID,
      meta: {
        userID,
        orgID,
        cardID: ID,
        cardFormat,
        cardBehavior,
      },
      pushNotificationBody: notificationData?.pushNotificationBody,
      pushNotificationTitle: notificationData?.pushNotificationTitle,
    };

    if (!notificationData) {
      notification.pushNotificationBody = endDate
        ? `Your card ending in ${last4} will be temporarily locked starting ${effectiveDate}. To request a change, reach out to your Center admin.`
        : `Your card ending in ${last4} will be locked on ${effectiveDate}. To request a change, reach out to your Center admin.`;

      notification.pushNotificationTitle = "Card scheduled to lock";
    }

    return {
      notification,
      userID,
    };
  }

  private static createUnlockNotification({
    schedule,
    recipientID,
    card,
    notificationData,
  }: CreateNotificationParams): SendPushNotificationInput {
    const { effectiveDate, endDate } = schedule;
    const { last4, orgID, ID, cardholderID, cardFormat, cardBehavior } = card;

    const userID = recipientID || cardholderID;

    const notification: INotification = {
      subjectCode: AlertsSubjectCode.CardStatusChanged,
      orgID,
      meta: {
        userID,
        orgID,
        cardID: ID,
        cardFormat,
        cardBehavior,
      },
      pushNotificationBody: notificationData?.pushNotificationBody,
      pushNotificationTitle: notificationData?.pushNotificationTitle,
    };

    if (!notificationData) {
      notification.pushNotificationBody = endDate
        ? `Your card ending in ${last4} will be temporarily unlocked starting ${effectiveDate}. To request a change, reach out to your Center admin.`
        : `Your card ending in ${last4} will be unlocked on ${effectiveDate}. To request a change, reach out to your Center admin.`;

      notification.pushNotificationTitle = "Card scheduled to unlock";
    }

    return {
      notification,
      userID,
    };
  }

  private static async sendToNotificationQueue(
    ctx: IContext,
    notification: SendPushNotificationInput,
  ) {
    if (!ctx.params?.SQS) {
      throw new Error("Missing SQS dependency.");
    }
    const sqs: SQS = new ctx.params.SQS({
      region: ctx.config.region,
    });

    const params: SQS.SendMessageRequest = {
      MessageBody: JSON.stringify({ Message: notification }),
      QueueUrl: this.getQueueURL(ctx, this.NOTIFICATIONS_PROCESSOR_QUEUE),
      MessageAttributes: {
        slot: {
          StringValue: ctx.alias || "stable",
          DataType: "String",
        },
      },
    };
    const result = await sqs.sendMessage(params).promise();
    return result;
  }
}
