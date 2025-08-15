import { type SQS } from "aws-sdk";

import {
  CardStatus,
  ScheduledCardEventType,
  type ICardEntry,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
} from "@core/cards-sdk";
import { Users, type ISendMailParams } from "@core/center-sdk";
import {
  AWSUtils,
  CardScheduleReminders,
  ContentType,
  EmailStatus,
  type IContext,
  type IUser,
} from "@core/common";

import type { EnrichedScheduledEventInfo } from "./CardScheduler";
import type {
  PostExecutionNotificationsData,
  SendPushNotificationRemindersParams,
} from "./CardSchedulerNotificationService";

type SendNotificationEmailParams = {
  card: ICardEntry;
  schedule: ScheduledCardEvent | ScheduledCardLimitEvent;
  recipientID?: string;
};

type EmailPayload = {
  fields: Record<string, string | number>;
  template: string;
};

type CardholderInfo = {
  cardNumber: string;
  cardholderName: string;
};

const getCardholderName = (card: ICardEntry, usersMap: Record<string, IUser>) => {
  const cardholder = usersMap[card.cardholderID] ?? card.cardholder;
  return `${cardholder?.firstName} ${cardholder?.lastName}`;
};

export class CardSchedulerEmailService {
  private static readonly EMAIL_PROCESSOR_QUEUE = "emails-processor";
  private static quoteValue(value: string) {
    return `"${String(value).replace(/"/g, '""') || value}"`;
  }

  private static getBucketName(ctx: IContext) {
    return `${process.env.CARD_SCHEDULES_BUCKET}-${ctx.env}`;
  }

  static async sendEmailReminders(
    ctx: IContext,
    { scheduledEventsInfo, cardsMap, usersMap }: SendPushNotificationRemindersParams,
  ): Promise<void> {
    const eventTypeToEmailTemplateMap = {
      [ScheduledCardEventType.Close]: CardScheduleReminders.EMAIL_SPENDER_CARD_SCHEDULED_CLOSE,
    };

    const spenderEmailsData = scheduledEventsInfo.reduce<ISendMailParams[]>((acc, event) => {
      const templateName = `email-templates/${eventTypeToEmailTemplateMap[event.type]}.html`;
      if (!templateName) {
        ctx.logger.error("No email template found for event", { event });
        return acc;
      }
      const card = cardsMap[event.cardId];
      if (!card) {
        ctx.logger.error("Card not found for card event reminder", { event });
        return acc;
      }
      const { cardholderID, last4 } = card;
      const recipient = usersMap && usersMap[cardholderID];
      if (!recipient) {
        ctx.logger.error("Recipient not found for card event reminder", { event });
        return acc;
      }

      const emailData = {
        template: templateName,
        fields: {
          userFirstName: recipient.firstName,
          last4,
          scheduledCloseDate: event.effectiveDate,
          appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
        },
        emails: [recipient.emailAddress],
      } satisfies ISendMailParams;
      acc.push(emailData);
      return acc;
    }, []);

    const eventsByCreatorMap = scheduledEventsInfo
      .filter(({ type }) => type === "close")
      .reduce<Record<string, EnrichedScheduledEventInfo[]>>((acc, event) => {
        if (!acc[event.createdBy]) {
          acc[event.createdBy] = [];
        }
        acc[event.createdBy]!.push(event);
        return acc;
      }, {});

    const fmEmailsData: ISendMailParams[] = [];

    for (const userID in eventsByCreatorMap) {
      const events = eventsByCreatorMap[userID]!;
      const recipient = usersMap && usersMap[userID];
      if (!recipient || recipient.emailStatus === EmailStatus.undeliverable) {
        ctx.logger.error("Recipient not found for card event reminder", { userID });
        continue;
      }

      const cardsData = events.reduce<CardholderInfo[]>((acc, { cardId }) => {
        const card = cardsMap[cardId];
        if (!card) return acc;
        const cardholder = usersMap[card.cardholderID];
        if (!cardholder) return acc;
        acc.push({
          cardholderName: `${cardholder.firstName} ${cardholder.lastName}`,
          cardNumber: card.last4,
        });
        return acc;
      }, []);

      if (!cardsData.length) {
        continue;
      }

      const isSingleCardEmail = cardsData.length === 1;

      const templateName = isSingleCardEmail
        ? CardScheduleReminders.EMAIL_REMINDER_CARD_SCHEDULED_CLOSE
        : CardScheduleReminders.EMAIL_REMINDER_MULTIPLE_CARDS_SCHEDULED_CLOSE;

      const fields: Record<string, string | CardholderInfo[]> = {
        userFirstName: recipient.firstName,
        scheduledCloseDate: events[0]!.effectiveDate,
        closureDate: events[0]!.effectiveDate,
        appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
      };

      // Prevent overwriting of cardholderName property in email template
      if (isSingleCardEmail) {
        fields.cardholderName = cardsData[0]!.cardholderName;
        fields.last4 = cardsData[0]!.cardNumber;
      } else {
        fields.cards = cardsData;
      }
      const emailData = {
        template: `email-templates/${templateName}.html`,
        fields,
        emails: [recipient.emailAddress],
      } satisfies ISendMailParams;

      fmEmailsData.push(emailData);
    }

    const allEmails = [...spenderEmailsData, ...fmEmailsData];

    await Promise.allSettled(allEmails.map((emailData) => this.sendToEmailQueue(ctx, emailData)));
  }

  private static async createFileInS3Bucket(
    ctx: IContext,
    {
      closedCards,
      pendingCards,
      usersMap,
      effectiveDate,
      recipient,
    }: {
      closedCards: ICardEntry[];
      effectiveDate: string;
      pendingCards: ICardEntry[];
      recipient: IUser;
      usersMap: Record<string, IUser>;
    },
  ): Promise<string> {
    const newLine = "\r\n";
    const delimiter = ",";

    let content =
      ["cardholder", "last4", "status"].map((v) => this.quoteValue(v)).join(delimiter) + newLine;

    content += closedCards
      .map((card) => {
        const cardholder = getCardholderName(card, usersMap);
        const last4 = card.last4 ?? "";
        const status = "closed";

        return [cardholder, last4, status].map((v) => this.quoteValue(v)).join(delimiter);
      })
      .join(newLine);

    content += pendingCards
      .map((card) => {
        const cardholder = getCardholderName(card, usersMap);
        const last4 = card.last4 ?? "";
        const status = "pending closure";

        return [cardholder, last4, status].map((v) => this.quoteValue(v)).join(delimiter);
      })
      .join(newLine);

    const key = `${recipient.orgID}/${recipient.ID}/${effectiveDate}-card-closure-schedules.csv`;

    const bucketName = this.getBucketName(ctx);

    const s3 = AWSUtils.createS3(ctx);

    await s3
      .upload({
        Bucket: bucketName,
        Key: key,
        Body: content,
        ContentType: ContentType.csv,
      })
      .promise();

    return s3.getSignedUrl("getObject", {
      Bucket: bucketName,
      Key: key,
      Expires: 60 * 60 * 24 * 7,
    });
  }

  private static async getAdminPostExecutionAutoClosePayload(
    ctx: IContext,
    {
      closedCards,
      pendingCards,
      effectiveDate,
      usersMap,
      recipient,
    }: {
      closedCards: ICardEntry[];
      effectiveDate: string;
      pendingCards: ICardEntry[];
      recipient: IUser;
      usersMap: Record<string, IUser>;
    },
  ): Promise<{ fields: Record<string, string | CardholderInfo[]>; templateName: string } | null> {
    const closedCount = closedCards.length;
    const pendingCount = pendingCards.length;

    const formatCards = (items: ICardEntry[]) =>
      items.map((card) => ({
        cardholderName: getCardholderName(card, usersMap),
        cardNumber: card.last4,
      }));

    if (closedCount === 1 && pendingCount === 0) {
      return {
        templateName: CardScheduleReminders.EMAIL_ADMIN_CARD_CLOSED,
        fields: {
          cardholderName: getCardholderName(closedCards[0]!, usersMap),
          last4: closedCards[0]!.last4,
          closureDate: effectiveDate,
        },
      };
    } else if (pendingCount === 1 && closedCount === 0) {
      return {
        templateName: CardScheduleReminders.EMAIL_FAILED_CARD_CLOSURE,
        fields: {
          cardholderName: getCardholderName(pendingCards[0]!, usersMap),
          last4: pendingCards[0]!.last4,
          closureDate: effectiveDate,
        },
      };
    } else if (closedCount === 1 && pendingCount === 1) {
      return {
        templateName: CardScheduleReminders.EMAIL_CLOSED_FAILED_CARD,
        fields: {
          cardholderName: getCardholderName(closedCards[0]!, usersMap),
          last4: closedCards[0]!.last4,
          closureDate: effectiveDate,
          failedCardholderName: getCardholderName(pendingCards[0]!, usersMap),
          failedLast4: pendingCards[0]!.last4,
          failedClosureDate: effectiveDate,
        },
      };
    } else if (closedCount >= 1 && closedCount <= 5 && pendingCount === 0) {
      return {
        templateName: CardScheduleReminders.EMAIL_ADMIN_MULTIPLE_CARDS_CLOSED,
        fields: {
          cards: formatCards(closedCards),
        },
      };
    } else if (pendingCount >= 1 && pendingCount <= 5 && closedCount === 0) {
      return {
        templateName: CardScheduleReminders.EMAIL_FAILED_MULTIPLE_CARDS_CLOSURE,
        fields: {
          cards: formatCards(pendingCards),
        },
      };
    } else if (closedCount >= 1 && closedCount <= 5 && pendingCount >= 1 && pendingCount <= 5) {
      return {
        templateName: CardScheduleReminders.EMAIL_CLOSED_FAILED_MULTIPLE_CARDS,
        fields: {
          pendingCards: formatCards(pendingCards),
          cards: formatCards(closedCards),
        },
      };
    } else if (closedCount > 5 && pendingCount === 0) {
      const link = await this.createFileInS3Bucket(ctx, {
        closedCards,
        pendingCards,
        usersMap,
        recipient,
        effectiveDate,
      });
      return {
        templateName: CardScheduleReminders.EMAIL_LIST_MULTIPLE_CARDS_CLOSED,
        fields: {
          closedCards: String(closedCount),
          downloadLink: link,
        },
      };
    } else if (pendingCount > 5 && closedCount === 0) {
      const link = await this.createFileInS3Bucket(ctx, {
        closedCards,
        pendingCards,
        usersMap,
        effectiveDate,
        recipient,
      });
      return {
        templateName: CardScheduleReminders.EMAIL_LIST_FAILED_MULTIPLE_CARDS_CLOSURE,
        fields: { downloadLink: link, failedCards: String(pendingCount) },
      };
    } else if (closedCount > 5 && pendingCount > 5) {
      const link = await this.createFileInS3Bucket(ctx, {
        closedCards,
        pendingCards,
        usersMap,
        effectiveDate,
        recipient,
      });
      return {
        templateName: CardScheduleReminders.EMAIL_LIST_MULTIPLE_CLOSED_FAILED_CARDS,
        fields: {
          downloadLink: link,
          failedCards: String(pendingCount),
          closedCards: String(closedCount),
        },
      };
    }
    return null;
  }

  static async sendPostExecutionEmails(ctx: IContext, data: PostExecutionNotificationsData) {
    const { allScheduledEventsInfo, completedEventsInfo, usersMap, cardsMap } = data;
    const eventsByCreatorMap = allScheduledEventsInfo
      .filter(({ type }) => type === "close")
      .reduce<Record<string, EnrichedScheduledEventInfo[]>>((acc, event) => {
        if (!acc[event.createdBy]) {
          acc[event.createdBy] = [];
        }
        acc[event.createdBy]!.push(event);
        return acc;
      }, {});

    const fmEmailsData: ISendMailParams[] = [];

    for (const userID in eventsByCreatorMap) {
      const recipient = usersMap && usersMap[userID];
      if (!recipient || recipient.emailStatus === EmailStatus.undeliverable) {
        continue;
      }
      const events = eventsByCreatorMap[userID]!;
      const { closedCards, pendingCards } = events.reduce<{
        closedCards: ICardEntry[];
        pendingCards: ICardEntry[];
      }>(
        (acc, curr) => {
          const card = cardsMap[curr.cardId];
          if (!card) {
            return acc;
          }
          if (card.statusCode === CardStatus.Closed) {
            acc.closedCards.push(card);
          } else {
            acc.pendingCards.push(card);
          }
          return acc;
        },
        {
          closedCards: [],
          pendingCards: [],
        },
      );

      const payload = await this.getAdminPostExecutionAutoClosePayload(ctx, {
        recipient,
        closedCards,
        pendingCards,
        effectiveDate: events[0]!.effectiveDate,
        usersMap,
      });

      if (!payload) {
        continue;
      }

      const fields: Record<string, string | CardholderInfo[]> = {
        userFirstName: recipient.firstName,
        scheduledCloseDate: events[0]!.effectiveDate,
        closureDate: events[0]!.effectiveDate,
        appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
        ...payload.fields,
      };

      const emailData = {
        template: `email-templates/${payload.templateName}.html`,
        fields,
        emails: [recipient.emailAddress],
      } satisfies ISendMailParams;

      fmEmailsData.push(emailData);
    }

    const autoCloseEventsByCardholderMap = completedEventsInfo
      .filter(({ type }) => type === "close")
      .reduce<Record<string, EnrichedScheduledEventInfo[]>>((acc, event) => {
        const card = cardsMap[event.cardId];
        if (!card) return acc;

        if (!acc[card.cardholderID]) {
          acc[card.cardholderID] = [];
        }
        acc[card.cardholderID]!.push(event);
        return acc;
      }, {});

    const cardholderEmailsData: ISendMailParams[] = [];

    for (const userID in autoCloseEventsByCardholderMap) {
      const recipient = usersMap && usersMap[userID];
      if (!recipient || recipient.emailStatus === EmailStatus.undeliverable) {
        continue;
      }

      const events = eventsByCreatorMap[userID]!;

      if (!events.length) continue;

      let templateName = "";

      const fields: Record<string, string | CardholderInfo[]> = {
        userFirstName: recipient.firstName,
        scheduledCloseDate: events[0]!.effectiveDate,
        closureDate: events[0]!.effectiveDate,
        appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
      };

      if (events.length === 1) {
        templateName = CardScheduleReminders.EMAIL_SPENDER_CARD_CLOSED;
        const card = cardsMap[events[0]!.cardId]!;

        fields.cardholderName = getCardholderName(card, usersMap);
        fields.last4 = card.last4;
      } else {
        templateName = CardScheduleReminders.EMAIL_SPENDER_MULTIPLE_CARDS_CLOSED;
        fields.cards = events.map(({ cardId }) => {
          const card = cardsMap[cardId]!;
          return {
            cardholderName: getCardholderName(card, usersMap),
            cardNumber: card.last4,
          };
        });
      }

      const emailData = {
        template: `email-templates/${templateName}.html`,
        fields,
        emails: [recipient.emailAddress],
      } satisfies ISendMailParams;
      cardholderEmailsData.push(emailData);
    }

    const restEvents = completedEventsInfo.filter(({ type }) => type !== "close");

    for (const event of restEvents) {
      const { parentEventId, eventId, cardId } = event;
      const card = cardsMap[cardId];
      if (!card) continue;

      const scheduleId = parentEventId ?? eventId;
      const schedule = card.scheduledEvents?.find((s) => s.id === scheduleId);

      if (!schedule) continue;

      const payload = this.getEmailPayload(card, schedule);
      if (!payload) continue;

      const recipient = usersMap && usersMap[card.cardholderID];

      if (!recipient || recipient.emailStatus === EmailStatus.undeliverable) continue;

      const { template, fields } = payload;

      const emailData = {
        template: `email-templates/${template}.html`,
        fields: {
          ...fields,
          userFirstName: recipient.firstName,
          last4: card.last4,
          appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
        },
        emails: [recipient.emailAddress],
      } satisfies ISendMailParams;
      cardholderEmailsData.push(emailData);
    }

    await Promise.allSettled(
      [...fmEmailsData, ...cardholderEmailsData].map((emailData) =>
        this.sendToEmailQueue(ctx, emailData),
      ),
    );
  }

  private static getAdminLockEmailPayload(schedule: ScheduledCardEvent): EmailPayload | null {
    if (schedule.status === "completed") {
      if (!schedule.endDate) {
        return {
          template: CardScheduleReminders.EMAIL_CARD_LOCKED,
          fields: {},
        };
      }
      return {
        template: CardScheduleReminders.EMAIL_CARD_UNLOCKED,
        fields: {},
      };
    }

    if (schedule.status === "active") {
      return {
        template: CardScheduleReminders.EMAIL_CARD_TEMPORARY_LOCKED,
        fields: {
          unlockDate: schedule.endDate!,
        },
      };
    }

    if (schedule.status === "pending") {
      if (!schedule.endDate) {
        return {
          template: CardScheduleReminders.EMAIL_CARD_SCHEDULED_LOCK,
          fields: {
            lockDate: schedule.effectiveDate,
          },
        };
      }
      return {
        template: CardScheduleReminders.EMAIL_CARD_TEMPORARY_LOCK,
        fields: {
          lockDate: schedule.effectiveDate,
          unlockDate: schedule.endDate!,
        },
      };
    }

    return null;
  }

  private static getUnlockEmailPayload(schedule: ScheduledCardEvent): EmailPayload | null {
    if (schedule.status === "pending") {
      return {
        template: CardScheduleReminders.EMAIL_CARD_SCHEDULED_UNLOCK,
        fields: {
          unlockDate: schedule.effectiveDate,
        },
      };
    }
    return null;
  }

  private static getTemporaryLimitEmailPayload(
    schedule: ScheduledCardLimitEvent,
  ): EmailPayload | null {
    const { status, effectiveDate, endDate, limit, originalLimit } = schedule;
    const fields = {
      startDateTemporaryLimit: effectiveDate,
      endDateTemporaryLimit: endDate,
      newBalance: limit / 100,
      oldBalance: originalLimit / 100,
    };
    if (status === "pending") {
      return {
        template: CardScheduleReminders.EMAIL_CARD_TEMPORARY_LIMIT_SCHEDULED,
        fields,
      };
    }
    if (status === "completed") {
      return {
        template: CardScheduleReminders.EMAIL_CARD_TEMPORARY_LIMIT_REVERSED,
        fields,
      };
    }
    return null;
  }

  private static getAutoCloseEmailPayload(
    card: ICardEntry,
    schedule: ScheduledCardEvent,
  ): EmailPayload | null {
    const { status, effectiveDate } = schedule;
    const cardholderName = `${card.cardholder?.firstName} ${card.cardholder?.lastName}`;
    if (status === "completed") {
      return {
        template: CardScheduleReminders.EMAIL_SPENDER_CARD_CLOSED,
        fields: {
          cardholderName,
          closureDate: effectiveDate,
        },
      };
    }
    if (status === "pending") {
      return {
        template: CardScheduleReminders.EMAIL_SPENDER_CARD_SCHEDULED_CLOSE,
        fields: {
          scheduledCloseDate: effectiveDate,
        },
      };
    }
    return null;
  }

  private static getEmailPayload(
    card: ICardEntry,
    schedule: ScheduledCardEvent | ScheduledCardLimitEvent,
  ): EmailPayload | null {
    switch (schedule.type) {
      case "admin-lock": {
        return this.getAdminLockEmailPayload(schedule);
      }
      case "admin-unlock": {
        return this.getUnlockEmailPayload(schedule);
      }
      case "close": {
        return this.getAutoCloseEmailPayload(card, schedule);
      }
      case "limit-change": {
        return this.getTemporaryLimitEmailPayload(schedule as ScheduledCardLimitEvent);
      }
      default:
        return null;
    }
  }

  static async sendNotificationEmail(
    ctx: IContext,
    { card, recipientID, schedule }: SendNotificationEmailParams,
  ): Promise<void> {
    const payload = this.getEmailPayload(card, schedule);
    if (!payload) return;
    const userID = recipientID || card.cardholderID;
    const recipient = await Users.getByID_private(userID, ctx);

    if (!recipient) {
      throw new Error("Failed to get user by ID.");
    }

    if (recipient.emailStatus === EmailStatus.undeliverable) {
      return;
    }

    const { template, fields } = payload;

    const emailData = {
      template: `email-templates/${template}.html`,
      fields: {
        ...fields,
        userFirstName: recipient.firstName,
        last4: card.last4,
        appLink: `${this.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(recipient.orgID)}`,
      },
      emails: [recipient.emailAddress],
    } satisfies ISendMailParams;

    await this.sendToEmailQueue(ctx, emailData);
  }

  private static async sendToEmailQueue(ctx: IContext, emailData: ISendMailParams) {
    if (!ctx.params?.SQS) {
      throw new Error("Missing SQS dependency.");
    }
    const sqs: SQS = new ctx.params.SQS({
      region: ctx.config.region,
    });

    ctx.logger.verbose("Sending email to queue", { emailData });

    const params: SQS.SendMessageRequest = {
      MessageBody: JSON.stringify({ Message: emailData }),
      QueueUrl: this.getQueueURL(ctx, this.EMAIL_PROCESSOR_QUEUE),
      MessageAttributes: {
        slot: {
          StringValue: "stable",
          DataType: "String",
        },
      },
    };
    const result = await sqs.sendMessage(params).promise();
    return result;
  }

  private static getQueueURL(ctx: IContext, queueName: string): string {
    return `https://sqs.${ctx.config.region}.amazonaws.com/${ctx.accountID}/${queueName}_${ctx.env}`;
  }

  private static getBaseUrl(env) {
    const prefix = env === "prod" ? "my" : env;
    return `https://${prefix}.app-center.com`;
  }
}
