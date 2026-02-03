import type { IUser } from "@core/common";

export const ReimbursementEventType = {
  AccountCreated: "AccountCreated",
  AccountVerified: "AccountVerified",
  AccountSuspended: "AccountSuspended",
  VerificationDocRequired: "VerificationDocRequired",
  VerificationDocUploaded: "VerificationDocUploaded",
  VerificationDocApproved: "VerificationDocApproved",
  VerificationDocFailed: "VerificationDocFailed",
  FundingSourceAdded: "FundingSourceAdded",
  FundingSourceVerified: "FundingSourceVerified",
  FundingSourceRemoved: "FundingSourceRemoved",
  MicroDepositsInitiated: "MicroDepositsInitiated",
  MicroDepositsCompleted: "MicroDepositsCompleted",
  MicroDepositsFailed: "MicroDepositsFailed",
  PaymentInitiated: "PaymentInitiated",
  PaymentUnsuccessful: "PaymentUnsuccessful",
  PaymentCancelled: "PaymentCancelled",
  PaymentSuccessful: "PaymentSuccessful",
} as const;

export type TReimbursementEventType =
  (typeof ReimbursementEventType)[keyof typeof ReimbursementEventType];

export const NotificationType = {
  FM: "fm",
  SP: "sp",
} as const;

export type TNotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export type NotificationRecipient = Pick<
  IUser,
  | "orgID"
  | "ID"
  | "emailAddress"
  | "loginID"
  | "firstName"
  | "lastName"
  | "loginDecommissioned"
  | "emailStatus"
>;

/**
 * This is used for _.pick() calls to produce a subset of IUser that complies
 * with NotificationRecipient with no additional properties.
 */
export const notificationRecipientKeys: (keyof NotificationRecipient)[] = [
  "orgID",
  "ID",
  "emailAddress",
  "loginID",
  "firstName",
  "lastName",
  "loginDecommissioned",
  "emailStatus",
];
