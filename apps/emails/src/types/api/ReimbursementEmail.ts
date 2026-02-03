import {
  type NotificationRecipient,
  type TNotificationType,
  type TReimbursementEventType,
} from "@core/center-sdk";

export type IReimbursementParams = {
  accountCode: string;
  eventType: TReimbursementEventType;
  notificationType: TNotificationType;
  orgID: string;
  recipients: NotificationRecipient[];
  bankAccountNickName?: string;
  customerName?: string;
  financialInstitutionName?: string;
  fmCustomerName?: string;
  fmRecipients?: NotificationRecipient[];
  organizationName?: string; //orgName
  spenderBankAccountNickName?: string;
  spenderBatchedTransferAmount?: number | string;
  spenderCustomerName?: string;
  spenderFinancialInstitutionName?: string;
  timestamp?: string;
  totalBatchedTransferAmount?: number;
};

export type List = {
  lists: List[];
  style: string;
  text: string;
};
