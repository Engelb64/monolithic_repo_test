export const CardScheduleReminders = {
  EMAIL_SPENDER_CARD_CLOSED: "email-spender-card-closed",
  EMAIL_SPENDER_CARD_SCHEDULED_CLOSE: "email-spender-card-scheduled-close",
  EMAIL_SPENDER_MULTIPLE_CARDS_CLOSED: "email-spender-multiple-cards-closed",
  EMAIL_ADMIN_CARD_CLOSED: "email-admin-card-closed",
  EMAIL_ADMIN_MULTIPLE_CARDS_CLOSED: "email-admin-multiple-cards-closed",
  EMAIL_CLOSED_FAILED_CARD: "email-closed-failed-card",
  EMAIL_CLOSED_FAILED_MULTIPLE_CARDS: "email-closed-failed-multiple-cards",
  EMAIL_FAILED_CARD_CLOSURE: "email-failed-card-closure",
  EMAIL_FAILED_MULTIPLE_CARDS_CLOSURE: "email-failed-multiple-cards-closures",
  EMAIL_LIST_FAILED_MULTIPLE_CARDS_CLOSURE: "email-list-failed-multiple-cards-closure",
  EMAIL_LIST_MULTIPLE_CARDS_CLOSED: "email-list-multiple-cards-closed",
  EMAIL_LIST_MULTIPLE_CLOSED_FAILED_CARDS: "email-list-multiple-closed-failed-cards",
  EMAIL_REMINDER_CARD_SCHEDULED_CLOSE: "email-reminder-card-scheduled-close",
  EMAIL_REMINDER_MULTIPLE_CARDS_SCHEDULED_CLOSE: "email-reminder-multiple-cards-scheduled-close",
  EMAIL_CARD_LOCKED: "email-card-locked",
  EMAIL_CARD_SCHEDULED_LOCK: "email-card-scheduled-lock",
  EMAIL_CARD_SCHEDULED_UNLOCK: "email-card-scheduled-unlock",
  EMAIL_CARD_TEMPORARY_LOCK: "email-card-temporary-lock",
  EMAIL_CARD_TEMPORARY_LOCKED: "email-card-temporary-locked",
  EMAIL_CARD_UNLOCKED: "email-card-unlocked",
  EMAIL_CARD_TEMPORARY_LIMIT_REVERSED: "email-card-temporary-limit-reversed",
  EMAIL_CARD_TEMPORARY_LIMIT_SCHEDULED: "email-card-temporary-limit-scheduled",
} as const;

export type CardScheduleReminderEmailFields =
  | "userName"
  | "last4"
  | "effectiveDate"
  | "oldLimit"
  | "newLimit";
