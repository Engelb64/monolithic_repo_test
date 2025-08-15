import {
  CardBehavior,
  CardFormat,
  CardStatus,
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ICard,
  type ICardEntry,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TCardBehavior,
  type TScheduledCardEventType,
} from "@core/cards-sdk";
import { RoleCode, type IContext, type IUser } from "@core/common";
import type {
  CardEditedProperties,
  CardIssuedProperties,
  CardStatusChangedProperties,
} from "@core/metric-events/src/server/ampli";

const DEFAULT_SCHEDULED_EVENT_METHOD = "manual";

/**
 * These values describe the action that was taken when a scheduled card event is sent.
 * The context of the given action determine what values must be set in the event.
 */
export const CardScheduleAction = {
  create: "create",
  update: "update",
  delete: "delete",
} as const;

export type TCardScheduleAction = (typeof CardScheduleAction)[keyof typeof CardScheduleAction];

export const CardScheduleHandlerAction = {
  apply: "apply",
  expire: "expire",
} as const;

export type TCardScheduleHandlerAction =
  (typeof CardScheduleHandlerAction)[keyof typeof CardScheduleHandlerAction];

export type TActiveCardScheduleAction = Exclude<TCardScheduleAction, "create">;

export const inactiveLimitScheduleActionMap: Record<
  TCardScheduleAction,
  CardEditedProperties["card edited action taken"]
> = {
  create: ["temp card limit scheduled"],
  update: ["unapplied temp card limit edited"],
  delete: ["unapplied temp card limit deleted"],
};

export const activeLimitScheduleActionMap: Record<
  TActiveCardScheduleAction,
  CardEditedProperties["card edited action taken"]
> = {
  update: ["applied temp card limit edited"],
  delete: ["applied temp card limit deleted"],
};

export const scheduleHandlerLimitActionMap: Record<
  TCardScheduleHandlerAction,
  CardEditedProperties["card edited action taken"]
> = {
  apply: ["temp card limit applied"],
  expire: ["temp card limit expired"],
};

const cardScheduleStatusActionTakenMap: Record<
  TScheduledCardEventType,
  Record<TCardScheduleAction, CardStatusChangedProperties["card status action taken"]>
> = {
  [ScheduledCardEventType.AdminLock]: {
    [CardScheduleAction.create]: "card admin lock scheduled",
    [CardScheduleAction.update]: "card admin lock schedule edited",
    [CardScheduleAction.delete]: "card admin lock schedule cancelled",
  },
  [ScheduledCardEventType.AdminUnlock]: {
    [CardScheduleAction.create]: "card admin unlock scheduled",
    [CardScheduleAction.update]: "card admin unlock schedule edited",
    [CardScheduleAction.delete]: "card admin unlock schedule cancelled",
  },
  [ScheduledCardEventType.Close]: {
    [CardScheduleAction.create]: "auto close scheduled",
    [CardScheduleAction.update]: "auto close edited",
    [CardScheduleAction.delete]: "auto close cancelled",
  },
  [ScheduledCardEventType.LimitChange]: {
    [CardScheduleAction.create]: "limit change scheduled",
    [CardScheduleAction.update]: "limit change schedule edited",
    [CardScheduleAction.delete]: "limit change schedule cancelled",
  },
};

const cardScheduleHandlerStatusActionTakenMap: Record<
  Exclude<TScheduledCardEventType, "limit-change">,
  CardStatusChangedProperties["card status action taken"]
> = {
  [ScheduledCardEventType.AdminLock]: "card admin locked",
  [ScheduledCardEventType.AdminUnlock]: "card admin unlocked",
  [ScheduledCardEventType.Close]: "card closed",
};

export const sendCardScheduleMetricsEvent = (
  ctx: IContext,
  {
    action,
    card,
    event,
  }: {
    action: TCardScheduleAction;
    card: ICardEntry;
    event: ScheduledCardEvent;
  },
) => {
  const shared = determineSharedCardProperties(card, ctx.user);
  const { type } = event;
  if (type === ScheduledCardEventType.LimitChange) {
    const { limit: tempLimit, originalLimit, status } = event as ScheduledCardLimitEvent;
    const isScheduleActive = status === ScheduledEventStatus.Active;
    const editAmountLabel = isScheduleActive
      ? "card limit change amount"
      : "temp card limit change amount";

    // Use reverted values for delete operations
    const [cardLimitChangeAmount, newCardLimit] = determineCardLimitProperties(
      originalLimit,
      tempLimit,
      action === CardScheduleAction.delete,
    );
    ctx.params?.metricEvents?.cardEdited(ctx.user.ID, {
      ...shared,
      "card edited action taken": isScheduleActive
        ? activeLimitScheduleActionMap[action]
        : inactiveLimitScheduleActionMap[action],
      "card limit change method": "temporary",
      "card reset frequency": card.cardBehavior === "neverReset" ? "never" : "monthly",
      "new card limit": newCardLimit,
      [editAmountLabel]: cardLimitChangeAmount,
    });
  } else {
    ctx.params?.metricEvents?.cardStatusChanged(ctx.user.ID, {
      ...shared,
      "card status changed method": DEFAULT_SCHEDULED_EVENT_METHOD,
      "card auto close date": determineAutoCloseDate(event),
      "scheduled card lock or unlock duration": determineScheduleDuration(event),
      "card status action taken": cardScheduleStatusActionTakenMap[type][action],
    });
  }
};

export const sendScheduleHandlerMetricsEvent = (
  ctx: IContext,
  { card, event, isEndEvent }: { card: ICardEntry; event: ScheduledCardEvent; isEndEvent: boolean },
) => {
  const shared = determineSharedCardProperties(card, ctx.user);
  const { type } = event;
  ctx.logger.info("handler before type check", { type, shared, isEndEvent });
  if (type === ScheduledCardEventType.LimitChange) {
    const { limit: tempLimit, originalLimit } = event as ScheduledCardLimitEvent;
    const actionTaken = isEndEvent ? "expire" : "apply";

    // Use reverted values for delete operations
    const [cardLimitChangeAmount, newCardLimit] = determineCardLimitProperties(
      originalLimit,
      tempLimit,
      isEndEvent,
    );
    ctx.logger.info("handler after type check", { shared, isEndEvent, originalLimit, tempLimit });
    ctx.params?.metricEvents?.cardEdited(ctx.user.ID, {
      ...shared,
      "card edited action taken": scheduleHandlerLimitActionMap[actionTaken],
      "card limit change method": "temporary",
      "card limit change amount": cardLimitChangeAmount,
      "card reset frequency": card.cardBehavior === "neverReset" ? "never" : "monthly",
      "new card limit": newCardLimit,
    });
  } else {
    ctx.params?.metricEvents?.cardStatusChanged(ctx.user.ID, {
      ...shared,
      "card status changed method": DEFAULT_SCHEDULED_EVENT_METHOD,
      "card auto close date": determineAutoCloseDate(event),
      "scheduled card lock or unlock duration": determineScheduleDuration(event),
      "card status action taken": cardScheduleHandlerStatusActionTakenMap[type],
    });
  }
};

export const determineSharedCardProperties = (card: ICardEntry, user: IUser) => ({
  "card id": card.ID,
  "card format": determineCardFormat(card.cardFormat, card.cardBehavior),
  "cardholder type": determineCardHolderType(user),
});

export const determineCardLimitProperties = (
  originalLimit: number,
  tempLimit: number,
  isEndEvent: boolean,
): [cardLimitChangeAmount: number, newCardLimit: number] => {
  return isEndEvent
    ? [originalLimit - tempLimit, originalLimit]
    : [tempLimit - originalLimit, tempLimit];
};

// function for determining card format for amplitude events
export const determineCardFormat = (
  cardFormat: CardFormat | undefined,
  cardBehavior: TCardBehavior | undefined,
): CardIssuedProperties["card format"] => {
  const cardBehaviorVal = cardBehavior ?? CardBehavior.standard;
  if (
    cardFormat === CardFormat.virtual &&
    ([CardBehavior.standard, CardBehavior.neverReset] as unknown[]).includes(cardBehaviorVal)
  ) {
    return "virtual card";
  }
  if (cardFormat === CardFormat.virtual && cardBehaviorVal === CardBehavior.singleTransaction) {
    return "one-time virtual card";
  }
  return "physical";
};

export const determineCardLimitChangeMethod = (
  method?: CardEditedProperties["card limit change method"],
): CardEditedProperties["card limit change method"] => {
  const availableValues: CardEditedProperties["card limit change method"][] = [
    "manual",
    "bulk action",
    "bulk import",
    "temporary",
  ];

  if (availableValues.includes(method)) {
    return method;
  }

  return "manual";
};

// determines card holder type enum value for amplitude
export const determineCardHolderType = (
  user: IUser | undefined,
): CardIssuedProperties["cardholder type"] => {
  if (user === undefined) {
    return "unknown";
  }

  return user.roles.includes(RoleCode.guestTraveler) ? "guest" : "employee";
};

export const determineAutoCloseDate = (event: ScheduledCardEvent | undefined): string => {
  return event?.type == ScheduledCardEventType.Close ? event.effectiveDate : "none set";
};

export const determineScheduleDuration = (event: ScheduledCardEvent | undefined): number => {
  if (!event?.endDate || event?.type === ScheduledCardEventType.Close) return 0;
  return daysBetweenDates(event?.effectiveDate, event?.endDate);
};

const daysBetweenDates = (startDate: string, endDate: string): number => {
  // Parse the date strings as UTC dates
  const d1 = new Date(`${startDate}T00:00:00Z`);
  const d2 = new Date(`${endDate}T00:00:00Z`);

  // Calculate the absolute difference in milliseconds
  const diffInMs = Math.abs(d2.getTime() - d1.getTime());

  // Convert milliseconds to days and ensure it's a whole number
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  return Math.floor(diffInMs / millisecondsPerDay); // Rounds down to the nearest whole day
};

type CardStatusActionInput<T extends ICard | ICardEntry> = {
  card: T;
  newStatus: CardStatus;
  oldStatus: CardStatus;
  isAdminLocked?: boolean;
  isCancelled?: boolean;
  isEdited?: boolean;
  previousIsAdminLocked?: boolean;
  scheduledCardEventType?: TScheduledCardEventType;
};

// determines card status action taken enum value for amplitude
export function determineCardStatusActionTaken<T extends ICard | ICardEntry>({
  card,
  oldStatus,
  newStatus,
  previousIsAdminLocked,
  isAdminLocked,
}: CardStatusActionInput<T>): CardStatusChangedProperties["card status action taken"] {
  if (oldStatus === CardStatus.IssuedInactive && newStatus === CardStatus.Open) {
    return "card activated";
  }
  if (card.replacementFor && newStatus === CardStatus.Stolen) {
    return "card replaced";
  }
  if (newStatus === CardStatus.Closed) {
    return "card closed";
  }
  if (newStatus === CardStatus.Inactive) {
    return isAdminLocked ? "card admin locked" : "card locked";
  }
  if (
    oldStatus === CardStatus.Inactive &&
    newStatus === CardStatus.Open &&
    !previousIsAdminLocked
  ) {
    return "card unlocked";
  }
  if (previousIsAdminLocked && !isAdminLocked) {
    return "card admin unlocked";
  }
  return "card activated";
}
