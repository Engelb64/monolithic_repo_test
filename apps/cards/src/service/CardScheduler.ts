import { randomUUID } from "crypto";

import { getCardTemplateById } from "@core/card-templates-sdk/src/server";
import {
  CardBehavior,
  CardProcessorEventTypes,
  CardStatus,
  createProfileLimits,
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ICardEntry,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TCardBehaviorProfile,
  type TScheduledCardEventType,
  type TScheduledEventStatus,
} from "@core/cards-sdk";
import {
  ApiResponse,
  CIDError,
  Utils,
  type IApiResponse,
  type IContext,
  type ILambdaServiceRequest,
} from "@core/common";
import { getDBClient } from "@core/dynamodb/src/dependencies";

import { CardSchedulerEmailService } from "./CardSchedulerEmailService";
import { CardSchedulerNotificationService } from "./CardSchedulerNotificationService";
import { CardsSQSClient } from "./CardsSQSClient";
import {
  CardScheduleAction,
  sendCardScheduleMetricsEvent,
  sendScheduleHandlerMetricsEvent,
} from "./metricsUtils";
import { CARDS_TABLE_NAME, Service } from "./service";

export type CardEventPayload = Omit<ScheduledCardEvent, "status" | "id"> & {
  cardId: string;
  eventId: string;
  orgId: string;
  type: TScheduledCardEventType;
  childEventId?: string;
  parentEventId?: string;
};

export type ScheduledEventInfoResponse = {
  effectiveDate: string;
  entityId: string;
  entityName: string;
  eventId: string;
  eventType: TScheduledCardEventType;
  orgID: string;
  payload: CardEventPayload;
  targetHttpMethod: string;
  targetResourcePath: string;
  targetService: string;
};

export type EnrichedScheduledEventInfo = CardEventPayload & {
  createdBy: string;
  id: string;
  status: TScheduledEventStatus;
};

export type UpdateScheduleRequest = Pick<ScheduledCardLimitEvent, "effectiveDate"> &
  Partial<Pick<ScheduledCardLimitEvent, "endDate" | "type" | "limit" | "originalLimit">>;

type CardScheduleUpdates = {
  effectiveDate?: string;
  endDate?: string;
  endEventId?: string;
  limit?: number;
  originalLimit?: number;
};

type CreateCardSchedulesBulkParams = {
  data: CreateCardSchedulesParams[];
};

type CreateCardSchedulesParams = {
  cardID: string;
  schedules: Omit<ScheduledCardEvent, "id">[];
  card?: ICardEntry;
};

export class CardScheduler {
  static async createCardSchedule(
    ctx: IContext,
    {
      cardID,
      schedule,
    }: {
      cardID: string;
      schedule: ScheduledCardEvent;
    },
  ): Promise<ApiResponse> {
    const card = await Service.getCardByID(ctx, cardID);
    const preparedEvent = CardScheduler.preparePost(ctx, { card, schedule });
    const dbClient = getDBClient(ctx);

    const requests = CardScheduler.buildPostRequests(ctx, card, preparedEvent);

    await CardScheduler.callEventScheduler(ctx, { card, requests });

    card.scheduledEvents ??= [];
    card.scheduledEvents.push(preparedEvent);

    await dbClient.buildWriteTransaction().put(CARDS_TABLE_NAME, card).write();

    sendCardScheduleMetricsEvent(ctx, {
      action: CardScheduleAction.create,
      card,
      event: preparedEvent,
    });

    const daysLeft = CardSchedulerNotificationService.getDaysUntilEffective(
      preparedEvent.effectiveDate,
    );

    const isLockSchedule = ["admin-lock", "admin-unlock"].includes(preparedEvent.type);

    const shouldSendPush =
      (isLockSchedule && daysLeft > 1) || (preparedEvent!.type === "close" && daysLeft <= 3);

    const shouldSendEmail = (preparedEvent!.type === "close" && daysLeft <= 3) || isLockSchedule;

    if (shouldSendPush) {
      try {
        await CardSchedulerNotificationService.sendPushNotification(ctx, {
          schedule: preparedEvent,
          card,
        });
      } catch (error) {
        ctx.logger.error("Failed to create push notification.", { error });
      }
    }

    if (shouldSendEmail) {
      try {
        await CardSchedulerEmailService.sendNotificationEmail(ctx, {
          card,
          schedule: preparedEvent,
        });
      } catch (error) {
        ctx.logger.error("Failed to send email.", { error });
      }
    }

    return ApiResponse.created(preparedEvent);
  }

  static async deleteCardSchedule(
    ctx: IContext,
    {
      cardID,
      eventID,
    }: {
      cardID: string;
      eventID: string;
    },
  ): Promise<ScheduledCardEvent> {
    const card = await Service.getCardByID(ctx, cardID);
    const scheduledEvent = card.scheduledEvents?.find((event) => event.id === eventID);
    if (!scheduledEvent) {
      throw ApiResponse.notFound();
    }
    const isActiveTemporaryEventSchedule =
      scheduledEvent.type === ScheduledCardEventType.LimitChange &&
      scheduledEvent.status === ScheduledEventStatus.Active;

    const requests = CardScheduler.buildDeleteRequests(ctx, card, scheduledEvent);
    await CardScheduler.callEventScheduler(ctx, { card, requests });

    card.scheduledEvents = card.scheduledEvents?.filter((e) => e.id !== eventID);
    if (isActiveTemporaryEventSchedule) {
      const limitSchedule = scheduledEvent as ScheduledCardLimitEvent; // based on the check above
      await setCardLimit(ctx, {
        card,
        limitSchedule,
        isEndEvent: true,
      });
    }
    card.scheduledEvents = card.scheduledEvents?.filter((e) => e.id !== eventID);

    const dbClient = getDBClient(ctx);
    await dbClient.buildWriteTransaction().put(CARDS_TABLE_NAME, card).write();

    sendCardScheduleMetricsEvent(ctx, {
      action: CardScheduleAction.delete,
      card,
      event: scheduledEvent,
    });

    return scheduledEvent;
  }

  static async getCardSchedules({
    ctx,
    id,
  }: {
    ctx: IContext;
    id: string;
  }): Promise<ScheduledCardEvent[]> {
    const card = await Service.getCardByID(ctx, id);
    if (!card) {
      throw ApiResponse.notFound();
    }

    return card.scheduledEvents ?? [];
  }

  static async updateCardSchedule(
    ctx: IContext,
    {
      cardID,
      eventID,
      schedule,
    }: {
      cardID: string;
      eventID: string;
      schedule: UpdateScheduleRequest;
    },
  ): Promise<ScheduledCardEvent | ScheduledCardLimitEvent> {
    const card = await Service.getCardByID(ctx, cardID);
    const { effectiveDate, endDate, type, limit, originalLimit } = schedule;

    card.scheduledEvents ??= [];

    const scheduledEvent = card.scheduledEvents.find((event) => event.id === eventID);
    const { event, updates } = CardScheduler.getUpdates(ctx, {
      card,
      event: {
        id: eventID,
        effectiveDate,
        endDate,
        type,
        limit,
        originalLimit,
      },
    });

    const hasUpdates = Boolean(Object.keys(updates).length);
    if (!hasUpdates) {
      return event;
    }

    const requests = CardScheduler.buildPutRequests(ctx, { card, schedule: event, updates });

    if (
      event.type === ScheduledCardEventType.LimitChange &&
      scheduledEvent?.status === ScheduledEventStatus.Active &&
      updates.limit
    ) {
      const limitSchedule = scheduledEvent as ScheduledCardLimitEvent;
      await setCardLimit(ctx, {
        card,
        limitSchedule: { ...limitSchedule, limit: updates.limit },
      });
    }

    await CardScheduler.callEventScheduler(ctx, { card, requests });

    for (const key in updates) {
      event[key] = updates[key] as (typeof event)[keyof typeof event];
    }

    const dbClient = getDBClient(ctx);
    await dbClient.buildWriteTransaction().put(CARDS_TABLE_NAME, card).write();

    const daysLeft = CardSchedulerNotificationService.getDaysUntilEffective(event.effectiveDate);

    const isLockSchedule = ["admin-lock", "admin-unlock"].includes(event.type);

    const shouldSendEmail = isLockSchedule && event.status === "pending";
    const shouldSendPush = shouldSendEmail && daysLeft > 1;

    if (shouldSendPush) {
      try {
        await CardSchedulerNotificationService.sendPushNotification(ctx, {
          schedule: event,
          card,
        });
      } catch (error) {
        ctx.logger.error("Failed to create push notification.", { error });
      }
    }

    if (shouldSendEmail) {
      try {
        await CardSchedulerEmailService.sendNotificationEmail(ctx, { card, schedule: event });
      } catch (error) {
        ctx.logger.error("Failed to send email.", { error });
      }
    }

    sendCardScheduleMetricsEvent(ctx, { action: CardScheduleAction.update, card, event });

    return event;
  }

  static async getCardSchedule({
    ctx,
    eventType,
    cardID,
  }: {
    cardID: string;
    ctx: IContext;
    eventType: TScheduledCardEventType;
  }): Promise<ApiResponse> {
    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    await Service.checkCardPermissions({ ctx, card, orgID: ctx.user.orgID });

    card.scheduledEvents ??= [];

    const schedule = card.scheduledEvents.find((s: ScheduledCardEvent) => s.type === eventType);
    if (!schedule) {
      throw ApiResponse.notFound();
    }

    return ApiResponse.ok(schedule);
  }

  static async createCardSchedulesBulk(
    ctx: IContext,
    { data }: CreateCardSchedulesBulkParams,
  ): Promise<void> {
    try {
      for (const { cardID, schedules } of data) {
        await CardScheduler.createCardSchedules(ctx, { cardID, schedules });
      }
    } catch (error) {
      if (ApiResponse.isApiResponse(error)) throw error;

      ctx.logger.error("Error creating bulk schedules", { error });
      throw ApiResponse.serverError(
        new CIDError("Error creating bulk schedules", { cause: error }),
      );
    }
  }

  static async createCardSchedules(
    ctx: IContext,
    { cardID, schedules }: CreateCardSchedulesParams,
  ): Promise<ICardEntry> {
    const card = await Service.getCardByID(ctx, cardID);
    const events = schedules.map((schedule) => CardScheduler.preparePost(ctx, { card, schedule }));
    const dbClient = getDBClient(ctx);
    card.scheduledEvents ??= [];

    for (const event of events) {
      const requests = CardScheduler.buildPostRequests(ctx, card, event);
      try {
        await CardScheduler.callEventScheduler(ctx, { card, requests });
        card.scheduledEvents.push(event);

        sendCardScheduleMetricsEvent(ctx, {
          action: CardScheduleAction.create,
          card,
          event,
        });
      } catch (error) {
        ctx.logger.error("Failed to create scheduled event", { error });
      }
    }

    await dbClient.buildWriteTransaction().put(CARDS_TABLE_NAME, card).write();

    return card;
  }

  static getUpdates(
    ctx: IContext,
    {
      card,
      event,
    }: {
      card: ICardEntry;
      event: {
        effectiveDate: string;
        id: string;
        endDate?: string;
        limit?: number;
        originalLimit?: number;
        type?: TScheduledCardEventType;
      };
    },
  ): { event: ScheduledCardEvent | ScheduledCardLimitEvent; updates: CardScheduleUpdates } {
    const existing = card.scheduledEvents?.find((e) => e.id === event.id);

    if (!existing) {
      throw ApiResponse.notFound();
    }

    const { status, effectiveDate, endDate, type } = existing;

    if (status === ScheduledEventStatus.Active && effectiveDate !== event.effectiveDate) {
      throw ApiResponse.invalidRequest("Cannot update effectiveDate of an active schedule");
    }

    const allowedStatusesForUpdate: TScheduledEventStatus[] = [
      ScheduledEventStatus.Active,
      ScheduledEventStatus.Pending,
    ];

    if (!allowedStatusesForUpdate.includes(status)) {
      throw ApiResponse.invalidRequest(`Cannot update a schedule with a status: ${status}.`);
    }

    const updates: CardScheduleUpdates = {};

    // if either date has changed then event specifies both dates
    const {
      effectiveDate: newEffectiveDate,
      endDate: newEndDate,
      limit: newLimit,
      originalLimit: newOriginalLimit,
    } = event;
    if (endDate !== newEndDate || effectiveDate !== newEffectiveDate) {
      updates.effectiveDate = newEffectiveDate;
      updates.endDate = newEndDate;
      if (!newEndDate) {
        // if the new endDate is not set then the endEventId should also not be set
        updates.endEventId = undefined;
      }
    }

    if (newLimit && type === ScheduledCardEventType.LimitChange) {
      const limitEvent = existing as ScheduledCardLimitEvent;
      const { limit, originalLimit } = limitEvent;
      if (limit != newLimit) {
        updates.limit = newLimit;
      }
      if (card.cardBehavior && newOriginalLimit && originalLimit !== newOriginalLimit) {
        updates.originalLimit = newOriginalLimit;
      }
    }

    return { event: existing, updates };
  }

  static preparePost(
    ctx: IContext,
    {
      card,
      schedule,
    }: { card: ICardEntry; schedule: Omit<ScheduledCardEvent, "id" | "createdDate"> },
  ): ScheduledCardEvent {
    card.scheduledEvents ??= [];

    const eventMap = Object.fromEntries(card.scheduledEvents.map((x) => [x.type, x]));

    const existing = eventMap[schedule.type];

    if (
      existing &&
      (existing.status == ScheduledEventStatus.Active ||
        existing.status == ScheduledEventStatus.Pending)
    ) {
      throw ApiResponse.invalidRequest("Cannot overwrite an active or pending schedule");
    }

    const newEvent = {
      ...schedule,
      id: randomUUID(),
      status: ScheduledEventStatus.Pending,
      createdDate: new Date().toISOString(),
    } as ScheduledCardEvent;

    if (newEvent.endDate) {
      newEvent.endEventId = randomUUID();
    }
    if (newEvent.type === ScheduledCardEventType.LimitChange) {
      const { limit } = card;
      const newLimitEvent = newEvent as ScheduledCardLimitEvent;
      newLimitEvent.originalLimit = limit;
    }
    return newEvent;
  }

  static async callEventScheduler(
    ctx: IContext,
    { card, requests }: { card: ICardEntry; requests: ILambdaServiceRequest[] },
  ): Promise<void> {
    for (const request of requests) {
      const { lambdaFunctionName, httpMethod, resourcePath, body } = request;
      ctx.logger.info("sending request", {
        lambdaFunctionName,
        httpMethod,
        resourcePath,
        body,
      });
      try {
        await request.send();
      } catch (err) {
        const error = new CIDError(`Error calling event-scheduler for card ${card.ID}`, {
          cause: err,
        });
        throw error;
      }
    }
  }

  static buildDeleteRequests(
    ctx: IContext,
    card: ICardEntry,
    schedule: Partial<ScheduledCardEvent>,
  ): ILambdaServiceRequest[] {
    const { ID } = card;
    const { endDate, endEventId, id: eventId, status, originalCardId } = schedule;
    const entityId = originalCardId ?? ID;
    const baseUrl = `/v3.0/schedule/card/${entityId}`;
    const requests: ILambdaServiceRequest[] = [];

    if (status !== ScheduledEventStatus.Active) {
      requests.push(newApiRequest(ctx, "DELETE", `${baseUrl}/${eventId}`));
    }
    if (endDate && endEventId) {
      requests.push(newApiRequest(ctx, "DELETE", `${baseUrl}/${endEventId}`));
    }

    return requests;
  }

  static buildPostRequests(
    ctx: IContext,
    card: ICardEntry,
    schedule: Omit<ScheduledCardEvent, "status">,
  ): ILambdaServiceRequest[] {
    const { orgID: orgId } = ctx.user;
    const { ID: cardId } = card;
    const { id, type, effectiveDate, endDate, endEventId, createdDate } = schedule;
    const payloads: CardEventPayload[] = [];
    const primaryPayload: CardEventPayload = {
      orgId,
      cardId,
      createdDate,
      eventId: id,
      effectiveDate,
      type,
    };
    payloads.push(primaryPayload);

    if (endDate && endEventId) {
      primaryPayload.childEventId = endEventId;
      payloads.push({
        orgId,
        cardId,
        eventId: endEventId,
        effectiveDate: endDate,
        type,
        parentEventId: primaryPayload.eventId,
        createdDate,
      });
    }

    return payloads.map((p) => {
      const { effectiveDate: date, eventId } = p;
      return newApiRequest(ctx, "POST", `/v3.0/schedule/card/${cardId}/${eventId}`, {
        entityName: "card",
        eventType: type,
        effectiveDate: date,
        entityId: cardId,
        eventId,
        orgID: orgId,
        targetService: "cards",
        targetResourcePath: "/v3.0/execute-schedule",
        targetHttpMethod: "POST",
        payload: p,
      });
    });
  }

  static async getPendingEventsByEffectiveDate(
    ctx: IContext,
    effectiveDate: string,
  ): Promise<EnrichedScheduledEventInfo[]> {
    const request = newApiRequest(
      ctx,
      "GET",
      `/v3.0/schedule/card/status/PENDING/effectiveDate/${effectiveDate}`,
    );
    const response: { createdBy: string; event: string }[] = await request.send();

    return response.map(({ createdBy, event }): EnrichedScheduledEventInfo => {
      const parsedEvent: ScheduledEventInfoResponse = JSON.parse(event);

      return {
        ...parsedEvent.payload,
        createdBy,
        id: parsedEvent.eventId,
        status: "pending",
      };
    });
  }

  static async getCompletedEventsByEffectiveDate(
    ctx: IContext,
    effectiveDate: string,
  ): Promise<EnrichedScheduledEventInfo[]> {
    const request = newApiRequest(
      ctx,
      "GET",
      `/v3.0/schedule/card/status/COMPLETE/effectiveDate/${effectiveDate}`,
    );
    const response: { createdBy: string; event: string }[] = await request.send();

    return response.map(({ createdBy, event }): EnrichedScheduledEventInfo => {
      const parsedEvent: ScheduledEventInfoResponse = JSON.parse(event);

      return {
        ...parsedEvent.payload,
        createdBy,
        id: parsedEvent.eventId,
        status: ScheduledEventStatus.Completed,
      };
    });
  }

  static buildPutRequests(
    ctx: IContext,
    {
      card,
      schedule,
      updates,
    }: {
      card: ICardEntry;
      schedule: ScheduledCardEvent;
      updates: CardScheduleUpdates;
    },
  ): ILambdaServiceRequest[] {
    const requests: ILambdaServiceRequest[] = [];
    const {
      createdDate,
      id: eventId,
      type,
      effectiveDate: oldEffectiveDate,
      endDate: oldEndDate,
      endEventId: oldEndEventId,
      originalCardId,
    } = schedule;
    const { effectiveDate: newEffectiveDate, endDate: newEndDate } = updates;
    const { ID } = card;
    const entityId = originalCardId ?? ID;
    const baseUrl = `/v3.0/schedule/card/${entityId}`;

    const parentPayload: CardEventPayload = {
      orgId: ctx.user.orgID,
      cardId: entityId,
      createdDate,
      eventId,
      effectiveDate: newEffectiveDate ?? oldEffectiveDate,
      type,
      childEventId: oldEndEventId,
    };

    if (newEffectiveDate && newEndDate !== oldEndDate) {
      if (!newEndDate && oldEndDate && oldEndEventId) {
        // We need to delete the child event
        const [request] = CardScheduler.buildDeleteRequests(ctx, card, { id: oldEndEventId });
        delete parentPayload.childEventId;
        if (request) {
          requests.push(request);
        }
      } else if (newEndDate && !oldEndDate) {
        // We need to create a new child event
        const id = randomUUID();
        const [request] = CardScheduler.buildPostRequests(ctx, card, {
          createdDate,
          id,
          effectiveDate: newEndDate,
          type,
        });
        if (request) {
          const childPayload = request.body.payload as CardEventPayload;
          childPayload.parentEventId = eventId;
          parentPayload.childEventId = id;
          requests.push(request);
        }
      } else {
        const body = {
          eventId: oldEndEventId,
          eventType: type,
          entityId,
          entityName: "card",
          effectiveDate: newEndDate,
          targetService: "cards",
          targetResourcePath: "/v3.0/execute-schedule",
          targetHttpMethod: "POST",
          payload: {
            ...parentPayload,
            eventId: oldEndEventId,
            effectiveDate: newEffectiveDate,
            parentEventId: eventId,
          },
        };
        delete body.payload.childEventId;
        const request = newApiRequest(ctx, "PUT", `${baseUrl}/${eventId}`, body);
        requests.push(request);
      }
    }

    if (newEffectiveDate && newEffectiveDate !== oldEffectiveDate) {
      // We need to update the child event
      const request = newApiRequest(ctx, "PUT", `${baseUrl}/${eventId}`, {
        eventId,
        eventType: type,
        entityId,
        entityName: "card",
        effectiveDate: newEffectiveDate ?? oldEffectiveDate,
        targetService: "cards",
        targetResourcePath: "/v3.0/execute-schedule",
        targetHttpMethod: "POST",
        payload: parentPayload,
      });
      requests.unshift(request);
    }
    return requests;
  }

  static async queueDeleteAllEvents(
    ctx: IContext,
    card: Pick<ICardEntry, "cardReferenceID" | "ID" | "orgID" | "scheduledEvents">,
  ): Promise<IApiResponse> {
    if (!(card.scheduledEvents && card.scheduledEvents.length > 0)) {
      return ApiResponse.noContent();
    }
    // Card schedules may reference previous identifiers when the card was replaced
    // we need to fetch replaced cards to pass along the correct ids when deleting
    const cardIds = card.scheduledEvents.map((event) => event.originalCardId ?? card.ID);
    const getCardPromises = cardIds.map((cardId) => Service.getCardByID(ctx, cardId));
    const cards = await Promise.all(getCardPromises);

    const enqueuePromises = cards.map(async (cardToDelete) => {
      return CardsSQSClient.queueMessage(ctx, {
        card: cardToDelete,
        eventType: CardProcessorEventTypes.deleteSchedules,
      });
    });
    await Promise.all(enqueuePromises);
    return ApiResponse.noContent();
  }

  static async deleteAllEvents(ctx: IContext, card: Pick<ICardEntry, "ID">): Promise<IApiResponse> {
    try {
      const url = `/v3.0/schedule/card/${card.ID}`;
      const request = newApiRequest(ctx, "DELETE", url);
      await request.send();
      return ApiResponse.noContent();
    } catch (ex) {
      if (!ApiResponse.isUnexpectedError(ex)) throw ex;

      ctx.logger.error("Unhandled exception", { error: ex });
      throw ApiResponse.serverError(
        new CIDError(`Error deleting schedules fot card ${card.ID}`, { cause: ex }),
      );
    }
  }

  static validateScheduleParameters(schedule: ScheduledCardLimitEvent): void {
    if (schedule.type === ScheduledCardEventType.LimitChange) {
      if (!schedule.limit)
        throw ApiResponse.invalidRequest(`limit is required for event type ${schedule.type}`);
    } else {
      if (schedule.limit)
        throw ApiResponse.invalidRequest(`limit invalid for event type ${schedule.type}`);
    }
  }

  static async handleScheduledEvent(
    payload: CardEventPayload,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const { cardId, orgId, type, eventId, childEventId, parentEventId } = payload;
    if (!(cardId && orgId)) {
      throw ApiResponse.invalidRequest("orgID and cardID are required");
    }
    const initialCard = await Service.getCardByID(ctx, cardId);
    const card = initialCard.replacedBy
      ? await Service.getLatestCard(ctx, initialCard.cardholderID, cardId)
      : initialCard;

    if (!card) {
      throw ApiResponse.notFound("Unable to find replacement card");
    }

    const isEndEvent = !childEventId;
    const isStartWithNoEnd = !parentEventId && !childEventId;

    const scheduleId = parentEventId ?? eventId;
    const schedule = card.scheduledEvents?.find((s) => s.id === scheduleId);
    if (schedule) {
      schedule.status =
        isEndEvent || isStartWithNoEnd
          ? ScheduledEventStatus.Completed
          : ScheduledEventStatus.Active;

      switch (type) {
        case ScheduledCardEventType.AdminLock:
          if (isStartWithNoEnd) {
            await lockCard(ctx, card);
          } else {
            await (isEndEvent ? unlockCard(ctx, card) : lockCard(ctx, card));
          }
          break;
        case ScheduledCardEventType.AdminUnlock:
          if (isStartWithNoEnd) {
            await unlockCard(ctx, card);
          } else {
            await (isEndEvent ? lockCard(ctx, card) : unlockCard(ctx, card));
          }
          break;
        case ScheduledCardEventType.Close:
          await Service.updateCardStatus(ctx, { card, newStatus: CardStatus.Closed });
          break;
        case ScheduledCardEventType.LimitChange: {
          const limitSchedule = schedule as ScheduledCardLimitEvent;
          const createdDate = limitSchedule?.createdDate && new Date(limitSchedule?.createdDate);
          await setCardLimit(ctx, { card, limitSchedule, isEndEvent });
          // if the limit schedule was created today, send notifications since they won't have been sent by the daily job.
          if (createdDate && createdDate?.toDateString() === new Date().toDateString()) {
            await CardSchedulerNotificationService.sendPushNotification(ctx, {
              card,
              schedule,
            });
            await CardSchedulerEmailService.sendNotificationEmail(ctx, {
              card,
              schedule,
            });
          }
          break;
        }
        default:
          ctx.logger.error("Handler not implemented for event", payload);
          return ApiResponse.notImplemented();
      }
      sendScheduleHandlerMetricsEvent(ctx, { card, event: schedule, isEndEvent });
      return ApiResponse.noContent();
    }
    throw ApiResponse.serverError(new CIDError("No such event on card", { details: payload }));
  }
}

export const setCardLimit = async (
  ctx: IContext,
  {
    card,
    limitSchedule,
    isEndEvent,
  }: {
    card: ICardEntry;
    limitSchedule: ScheduledCardLimitEvent;
    isEndEvent?: boolean;
  },
): Promise<void> => {
  // Prevent potential issues with eventual consistency. Always check the latest card template.
  const template = card.templateID
    ? await getCardTemplateById(ctx, card.orgID, card.templateID)
    : null;
  if (card.templateID && !template) {
    ctx.logger.warn("Cannot find template for card. Removing template from card.", {
      cardID: card.ID,
      templateID: card.templateID,
    });
    card.templateID = undefined;
  }
  if (template?.cardLimit) {
    limitSchedule.originalLimit = template.cardLimit;
  }

  const { limit, originalLimit } = limitSchedule;
  const targetLimit = isEndEvent ? originalLimit : limit;

  if (!targetLimit) {
    throw ApiResponse.serverError(
      new CIDError("Invalid card limit", { details: { limitSchedule } }),
    );
  }

  // Update the card's "balance remaining" for the updated limit
  const expendedBalanceAmount = card.limit - (card?.balance || 0);
  card.limit = targetLimit;
  card.balance = targetLimit - expendedBalanceAmount;

  // Build a behaviorProfile with the target limit
  const behaviorProfile: TCardBehaviorProfile = {
    cardBehavior: template?.cardBehavior ?? card.cardBehavior ?? CardBehavior.standard,
    cadence: template?.cadence,
    ...{
      // targetLimit should contain the correct template/original/new limit for the current state.
      cardLimit: targetLimit,
      // Daily and transaction limit only exist on templates (for now) and should remain unchanged
      // even during limit overrides. Nil values will be handled in createProfileLimits() below.
      dailyLimit: template?.dailyLimit,
      transactionLimit: template?.transactionLimit,
    },
  };
  const profileLimits = createProfileLimits(behaviorProfile);

  ctx.logger.verbose("Persisting card limit changes", {
    card,
    behaviorProfile,
    profileLimits,
    isEndEvent,
  });

  // TODO COR-3561 Make sure this is compatible with advanced card controls
  await Service.setCardLimit(ctx, { card, profileLimits });
  await Service.persistCardStatus(card, ctx);
};

const lockCard: (ctx: IContext, card: ICardEntry) => Promise<void> = async (
  ctx: IContext,
  card: ICardEntry,
) => {
  if (card.lockInfo) {
    card.lockInfo.isAdminLocked = true;
  } else {
    card.lockInfo = { isAdminLocked: true };
  }
  await Service.updateCardStatus(ctx, {
    card,
    newStatus: CardStatus.Inactive,
    previousIsAdminLocked: false,
  });
};

const unlockCard: (ctx: IContext, card: ICardEntry) => Promise<void> = async (
  ctx: IContext,
  card: ICardEntry,
) => {
  if (card.lockInfo) {
    card.lockInfo.isAdminLocked = false;
  } else {
    card.lockInfo = { isAdminLocked: false };
  }
  await Service.updateCardStatus(ctx, {
    card,
    newStatus: CardStatus.Open,
    previousIsAdminLocked: true,
  });
};

// eslint-disable-next-line max-params
const newApiRequest = (ctx: IContext, method: string, url: string, body?: unknown) => {
  const request = Utils.getLambdaApiRequest("event-scheduler", 3, 0, method, url, ctx);
  if (body) {
    request.body = body;
  }
  return request;
};
