import { ICard } from "@core/cards-sdk";
import { ISendMailParams } from "@core/center-sdk";
import {
  CardReissuanceEmailFields,
  INotification,
  IUser,
  RoleCode,
  SendPushNotificationInput,
} from "@core/common";
import { FeatureFlags } from "@core/feature-flags/src/server";
import { ICondition, LogicalOperator } from "@core/rule-builder";

import { ReissuanceData } from "../modules/reissuance/dto/reissuance.dto";
import { AllowedReminder } from "../modules/reissuance/dto/reminders-sent.dto";
import { IAttachment } from "./reminders";

export type EmailTemplates = "SetShippingPreferenceReminder" | "SetShippingPreference";
export type PushNotificationSubject = "SetShippingPreferenceReminder" | "SetShippingPreference";

export const PushNotificationSubjects = {
  VERIFY_ADDRESS: "VERIFY_ADDRESS",
};

export type ReminderRules = {
  conditions: ICondition[];
  description: string;
  if: LogicalOperator;
};

export type ISendMailBatchParams = {
  fields: object; // whatever the template needs
  template: string;
  attachments?: IAttachment[];
};

export type ReminderContent = SendEmailReminderInput | IReminderNotification | ISendMailBatchParams;

export type SendPushNotificationReminderInput = Omit<SendPushNotificationInput, "receipients">;
export type SendEmailReminderInput = Omit<ISendMailParams, "emails">;
export type ReminderType = {
  content: (...args: any[]) => Promise<ReminderContent>;
  dedupRecipients: boolean;
  id: AllowedReminder;
  involvedRoles: RoleCode[];
  receipients: (entity: EnrichedReissuance) => IUser[];
  type: "email" | "pushNotification";
  duplicateBy?: "virtualCards" | "physicalCards";
} & ReminderRules;

export type EnrichedReissuance = ReissuanceData & {
  accountCode: string;
  cardsMapByFormat: { physical: ICard[]; virtual: ICard[] };
  daysBeforeExpiry: number;
  hasActiveCards: boolean;
  hasUsersWithUnverifiedAddress: boolean;
  hasUsersWithVirtualCards: boolean;
  orgName: string;
  userMap: Record<string, IUser>;
  userMapWithCards: Record<string, ICard[]>;
  usersByRole: Record<string, string[]>;
  usersWithUnverifiedAddress: (IUser | undefined)[];
  emailFields?: Record<CardReissuanceEmailFields, string>;
  expirationDate?: string;
};

export type IReminderTypeConfig = FeatureFlags["configure-card-reissuance-timeline"];

export type IReminderNotification = {
  meta?: (...args: any[]) => Record<string, unknown> | void;
} & Omit<INotification, "meta">;

export type NotificationMetaReminderInput = {
  entity: EnrichedReissuance;
  user: IUser;
};
