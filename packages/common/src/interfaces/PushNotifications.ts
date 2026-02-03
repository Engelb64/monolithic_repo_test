import { type IUser } from "../index";

export enum ActionsSubjectCode {
  DummyCode = "DUMMY_CODE",
}

export enum AlertsSubjectCode {
  Test = "TEST",
  CardStatusChanged = "CARD_STATUS_CHANGED",
  CardLimitChange = "CARD_LIMIT_CHANGE",
  NewExpense = "NEW_EXPENSE",
  ApprovalPending = "APPROVAL_PENDING",
  CardApprovalRequest = "GUEST_CARD_REQUEST",
  NewCardIssued = "NEW_CARD_ISSUED",
  OneTimeCardUsed = "ONE_TIME_CARD_USED",
  PushApproachingNewExpirationSpender = "VERIFY_ADDRESS",
  PushCardRenewalNotification = "CARD_RENEWAL",
  PushDidReceiveCard = "IS_CARD_RECEIVED",
  SendBack = "SENDBACK",
  TransactionDeclined = "TRANSACTION_DECLINED",
}

export type INotification = {
  meta: Record<string, unknown>;
  subjectCode: AlertsSubjectCode | ActionsSubjectCode;
  ID?: string;
  isRead?: boolean;
  isSilent?: boolean;
  orgID?: string;
  pushNotificationBody?: string;
  pushNotificationTitle?: string;
  sentDateTime?: string;
  text?: string;
  userID?: string;
  version?: string;
};

export type SendPushNotificationInput = {
  notification: INotification;
  userID: string;
  recipient?: IUser;
};
