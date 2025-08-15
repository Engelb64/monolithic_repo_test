import { NotificationType, type TNotificationType } from "@core/center-sdk";
import type { IUser } from "@core/common";

// This type aligns with the type Recipient in apps/notifications/src/handlers/BaseNotificationHandler.ts
export type EmailRecipient = Pick<IUser, "ID" | "emailAddress" | "firstName" | "lastName">;

export class IReimbursementParams {
  // @ts-expect-error TS2564
  eventType: ReimbursementEventType;
  notificationType: TNotificationType = NotificationType.FM;
  // @ts-expect-error TS2564
  accountCode: string;
  customerName?: string;
  bankAccountNickName?: string;
  financialInstitutionName?: string;
  fmCustomerName?: string;
  fmRecipients?: EmailRecipient[];
  totalBatchedTransferAmount?: number;
  spenderCustomerName?: string;
  spenderBatchedTransferAmount?: number | string;
  spenderBankAccountNickName?: string;
  spenderFinancialInstitutionName?: string;
  organizationName?: string; //orgName
  // @ts-expect-error TS2564
  orgID: string;
  timestamp?: string;
  // @ts-expect-error TS2564
  recipients: EmailRecipient[];
}

export type List = {
  lists: List[];
  style: string;
  text: string;
};
