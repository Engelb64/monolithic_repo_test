import type { IExpenseMerchant, NotificationRecipient } from "@core/center-sdk";
import type { IOrganization } from "@core/center-sdk/src/organizations/IOrganization";
import type { IUser } from "@core/common";

export enum DayOfWeek {
  Sunday,
  Monday,
  Tuesday,
  Wednesday,
  Thursday,
  Friday,
  Saturday,
}

export enum Frequency {
  Weekly = "weekly",
  LastWeekOfTheMonth = "lastWeekOfTheMonth",
}

export enum NotificationType {
  LOW_CARD_BALANCE = "LOW_CARD_BALANCE",
  CARD_DECLINES = "CARD_DECLINES",
  LOW_PROGRAM_FUNDS = "LOW_PROGRAM_FUNDS",
  SUBMITTAL_REMINDERS = "SUBMITTAL_REMINDERS",
  APPROVAL_REMINDERS = "APPROVAL_REMINDERS",
  REIMBURSEMENTS = "REIMBURSEMENTS",
}

export type LowCardBalanceMetaInfo = {
  threshold?: number;
};

export type RemindersMetaInfo = {
  daysOfWeek?: DayOfWeek[];
  frequency?: Frequency;
};

export type MetaProp = LowCardBalanceMetaInfo & RemindersMetaInfo;

export type IEmailNotification = {
  isEnabled: boolean;
  recipients: string[];
  type: NotificationType;
  meta?: MetaProp;
};

export type IOrgEmailNotification = {
  ID: string;
  data: IEmailNotification[];
};

export type SlackMessage = {
  attachments?: SlackAttachment[];
  icon_emoji?: string;
  text?: string;
  username?: string;
};

type SlackAttachment = {
  color?: string;
  fallback?: string;
  fields?: SlackAttachmentField[];
  text?: string;
};

type SlackAttachmentField = {
  short: boolean;
  title: string;
  value: string;
};

export type IAdditionalDataList = {
  orgDetails: IOrganization;
  userList: NotificationRecipient[];
};

export type IValidationError = {
  message: string;
  property: string;
};

export type SendNotificationToApproverEvent = {
  ID: string;
  amount: number;
  approver: {
    ID: string;
    fullName: string;
  };
  expenseType: {
    ID: string;
    name: string;
  };
  flagged: boolean;
  merchant: IExpenseMerchant;
  spender: {
    ID: string;
    fullName: string;
  };
};

type NotificationAps = {
  alert?: {
    body?: string;
    title?: string;
  };
  category?: string;
  "content-available"?: number;
  "thread-id"?: string;
};

export type IosPushNotification = {
  meta: unknown;
  subjectCode: string;
  aps?: NotificationAps;
};
