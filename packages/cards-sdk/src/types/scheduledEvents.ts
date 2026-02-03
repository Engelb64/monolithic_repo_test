export const ScheduledCardEventType = {
  AdminLock: "admin-lock",
  AdminUnlock: "admin-unlock",
  Close: "close",
  LimitChange: "limit-change",
} as const;

export type TScheduledCardEventType =
  (typeof ScheduledCardEventType)[keyof typeof ScheduledCardEventType];

export const ScheduledEventStatus = {
  Active: "active",
  Completed: "completed",
  Failed: "failed",
  Pending: "pending",
} as const;

export type TScheduledEventStatus =
  (typeof ScheduledEventStatus)[keyof typeof ScheduledEventStatus];

export type ScheduledCardEvent = {
  effectiveDate: string;
  id: string;
  status: TScheduledEventStatus;
  type: TScheduledCardEventType;
  createdDate?: string;
  endDate?: string;
  endEventId?: string;
  originalCardId?: string;
};

export type ScheduledCardLimitEvent = ScheduledCardEvent & {
  endDate: string;
  limit: number;
  originalLimit: number;
};
