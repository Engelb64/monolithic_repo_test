/**
 * Types in this file predominantly refer to the Cards REST API
 */

import type {
  CardProgramType,
  CardStatus,
  ICardEntry,
  ICardLockInfo,
  IComdataCustomerID,
  IProfileLimits,
  IReissued,
  ScheduledCardEvent,
  ShippingMethod,
  TCadence,
  TCardBehavior,
  TCardLimits,
} from ".";

export type TCardControls = {
  amount: number;
  amountBalance: number;
  amountHold: number;
  amountUsed: number;
  dailyAmountLimit: number;
  dailyAmountLimitBalance: number;
  dailyAmountLimitHold: number;
  dailyAmountLimitUsed: number;
  transactionAmountLimit: number;
  ID?: string;
};

/**
 * This type represents card data returned from various card API endpoints.
 */
export type ICard = {
  /** our internal ID */
  ID: string;
  cardBehavior: TCardBehavior;
  cardProgramInstanceID: string;
  /** card token */
  cardReferenceID: string;
  /** user ID */
  cardholderID: string;
  isProvisioning: boolean;
  last4: string;
  /** current card limit */
  limit: number;
  orgID: string;
  /** current status */
  statusCode: CardStatus;
  timeStamp: string;
  type: CardProgramType;
  balance?: number;
  balanceLastSyncedAt?: string;
  cadence?: TCadence;
  cardControls?: TCardControls;
  cardFormat?: CardFormat;
  cardLimits?: TCardLimits;
  cardholder?: {
    firstName?: string;
    lastName?: string;
  };
  closedAt?: Date;
  comdataID?: IComdataCustomerID;
  defaultCostCenterID?: string;
  expirationYYMM?: string;
  firstName?: string;
  hasCustomCardName?: boolean;
  isActive?: boolean;
  isAdminLocked?: boolean;
  /** for fleet cards */
  isLimitProfileLocked?: boolean;
  /** Card is in a state where it will soon auto-close based on a configured trigger (e.g. singleTransaction) */
  isPendingClose?: boolean;
  lastName?: string;
  limitProfile?: string;
  lockInfo?: ICardLockInfo;
  mccControls?: TCardControls[];
  mccGroupControls?: TCardControls[];
  previousExpirationYYMM?: string;
  profileLimits?: IProfileLimits;
  reissued?: IReissued;
  replacedBy?: string;
  replacementFor?: string;
  scheduledEvents?: ScheduledCardEvent[];
  shippingMethod?: ShippingMethod;
  templateID?: string | null;
  templateName?: string;
};

export enum CardStatusCodes {
  IssuedInactive = "Awaiting activation",
  Open = "Active",
  Lost = "Lost",
  Stolen = "Stolen",
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
  NoWithdrawals = "Active",
  Closed = "Closed",
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
  LostCardNotCaptured = "Lost",
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
  StolenCardNotCaptured = "Stolen",
  Inactive = "Locked",
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
  Reissued = "Awaiting activation",
  FraudBlocked = "Blocked",
}

export enum CardApprovalRequestStatus {
  InReview = "inReview",
  Approved = "approved",
  Denied = "denied",
}

export type IAccountBalance = {
  accountBalance: number;
  accountCode: string;
  creditLimit: number;
};

type ICardAddress = {
  address: string;
  city: string;
  country: string;
  postalCode: string;
  state: string;
  address2?: string;
};

export enum CardFormat {
  physical = "physical",
  virtual = "virtual",
}

export type ICardInfo = {
  address: ICardAddress;
  billingCity: string;
  billingCountry: string;
  billingState: string;
  billingZipOrPostalCode: string;
  cardFormat: CardFormat | null;
  cardProgramInstanceID: string;
  firstName: string | null;
  lastName: string | null;
  limit: number;
  shippingMethod: ShippingMethod;
  userID: string;
  cadence?: TCadence;
  cardBehavior?: TCardBehavior | null;
  isAdminLocked?: boolean;
  templateID?: string;
} & Partial<IReissued>;

export type ICardApprovalRequest = {
  ID: string;
  cardInfo: ICardInfo;
  processedAt: Date;
  requestedDateTime: Date;
  requestor: string;
  status: CardApprovalRequestStatus;
  purpose?: string;
};

type ICardRequestUser = {
  ID: string;
  name: string;
  avatarBackgroundColor?: string;
};

/**
 * This type represents "card request" data returned from various card-requests API endpoints.
 */
export type ICardRequest = {
  ID: string;
  cardBehavior: TCardBehavior;
  cardFormat: string;
  firstName: string;
  isGuest: boolean;
  lastName: string;
  limit: number;
  requestedFor: ICardRequestUser;
  requestor: ICardRequestUser;
  shippingAddress: ICardInfo["address"];
  shippingMethod: ShippingMethod;
  status: CardApprovalRequestStatus;
  processedAt?: string;
  purpose?: string;
};

export const CardProcessorEventTypes = {
  cardReissuanceCompleted: "cardReissuanceCompleted",
  create: "create",
  delete: "delete",
  update: "update",
  enroll: "enroll",
  unenroll: "unenroll",
  setCorpayStatus: "set-corpay-status",
  deleteSchedules: "delete-schedules",
  addSchedules: "add-schedules",
} as const;

export type TCardProcessorEventTypes =
  (typeof CardProcessorEventTypes)[keyof typeof CardProcessorEventTypes];

export type ICardSQSRecordMessage = {
  eventType: TCardProcessorEventTypes;
  orgID: string;
};

/**
 * Message body for events on the cards-apply-template-changes SQS
 */
export type TCardApplyTemplateChangesMessage = {
  ID: ICardEntry["ID"];
  cardReferenceID: ICardEntry["cardReferenceID"];
  orgID: ICardEntry["orgID"];
  statusCode: ICardEntry["statusCode"];
  templateID: ICardEntry["templateID"];
};
