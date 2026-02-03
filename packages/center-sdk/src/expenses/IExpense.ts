import type { IActivityEvent } from "@core/common";
import type { PaymentType } from "@core/rule-builder";

import type { ISentBack } from ".";
import type { ILevel2ForEx } from "../acxscraper";
import type {
  IAirfareDetails,
  IBooking,
  IHotelDetails,
  IRailDetails,
  IVehicleDetails,
} from "../travel";
import type { ITransactionInfo } from "./Transactions";

export type IEnrichedForEx = {
  billedAmount: number;
  billingCurrencyName: string;
  billingCurrencySymbol: string;
  foreignAmount: number;
  foreignCrossBorderFee: number;
  foreignCurrencyName: string;
  foreignCurrencySymbol: string;
  foreignTotalAmount: number;
} & ILevel2ForEx;

export type IEnrichedLevel2Data = {
  airfare?: IAirfareDetails[];
  forex?: IEnrichedForEx;
  hotel?: IHotelDetails[];
  rail?: IRailDetails[];
  rental?: IVehicleDetails[];
};

export type IExpenseCustomFields = {
  [key: string]: any;
  /** @deprecated properties should all now be in IExpenseFields */
  level2Data?: IEnrichedLevel2Data;
};

export type ICurrencyField = {
  amountRaw: number;
  // for compatibilty with forms, this is `name` but actually matches `ICIDCurrency.code`
  name: string;
  // should be amountRaw + crossBorderFee
  amountTotal?: number;
  crossBorderFee?: number;
  decimalSeparator?: string;
  // matches `ICIDCurrency.namePlural` or `IEnrichedForEx.*CurrencyName`
  namePlural?: string;
  symbol?: string;
  thousandsSeparator?: string;
};

export type IForExDetails = {
  originatingCurrency: ICurrencyField;
  billingCurrency?: ICurrencyField;
  exchangeRate?: number;
};

/**
 * Return value for `GET reimbursement/{orgID}`
 */
export type TUserWithReimbursementExpenses = {
  expenses: TReimbursementExpense[];
  orgID: string;
  userID: string;
};

export type TReimbursementExpense = {
  ID: string;
  amount: number;
  currencyCode: string;
  reimbursementStatus: ReimbursementStatusType;
};

export type IReimbursementDetails = {
  isReimbursable: boolean;
  status: ReimbursementStatusType;
  errorMessage?: string;
  isOrgDirectPolicy?: boolean;
  paymentDateTime?: string;
  scheduledPaymentDateTime?: string;
  transferID?: string;
};

export type IExpenseFields = {
  forex?: IForExDetails;
  mileage?: Record<string, any>;
  reimbursement?: IReimbursementDetails;
  travel?: {
    booking?: IBooking;
    isBooking?: boolean;
    isTravelRelated?: boolean;
    isTrip?: boolean;
    travelerID?: string;
    tripID?: string;
  };
};

/**
 * Dwolla payment statuses: https://developers.dwolla.com/api-reference/transfers#transfer-resource
 */
export const ReimbursementStatus = {
  unpaid: "Unpaid",
  paymentRequested: "Payment Requested", // Payment request sent to Dwolla
  pendingPayment: "Pending Payment", // Webhook received from Dwolla indicating that the payment is pending
  paymentCancelled: "Payment Cancelled", // Payment cancelled in Dwolla
  paidDirect: "Paid - Direct", // Webhook received from Dwolla indicating that the payment was paid
  paidIndirect: "Paid - Indirect", // Payment paid by other means
  paymentError: "Payment Error", // Webhook received from Dwolla indicating that the payment failed
} as const;

export type ReimbursementStatusType =
  (typeof ReimbursementStatus)[keyof typeof ReimbursementStatus];

export type ApprovalStatusType =
  | "pending"
  | "approved"
  | "conditional"
  | "skipped"
  | "rejected"
  | "unsubmitted";
export type ExpenseStatusType =
  | "unsubmitted"
  | "pendingSettlement"
  | "readyToSubmit"
  | "submitted"
  | "approved"
  | "readyToPost"
  | "rejected";

export const REVIEWED_NOT_ARCHIVED_STATUSES: ExpenseStatusType[] = ["approved", "rejected"];
export const APPROVED_STATUSES: ExpenseStatusType[] = ["approved", "readyToPost"];
export const REVIEWED_STATUSES: ExpenseStatusType[] = [
  ...REVIEWED_NOT_ARCHIVED_STATUSES,
  "readyToPost",
];
export const SUBMITTED_STATUSES: ExpenseStatusType[] = ["submitted", ...REVIEWED_STATUSES];
export const UNSUBMITTED_OOP_STATUSES: ExpenseStatusType[] = ["unsubmitted", "readyToSubmit"];
export const UNSUBMITTED_STATUSES: ExpenseStatusType[] = [
  ...UNSUBMITTED_OOP_STATUSES,
  "pendingSettlement",
];
export const NOT_REVIEWED_STATUSES: ExpenseStatusType[] = [...UNSUBMITTED_STATUSES, "submitted"];
export const ALL_EXPENSE_STATUSES: ExpenseStatusType[] = [
  ...UNSUBMITTED_STATUSES,
  ...SUBMITTED_STATUSES,
];

export type IApproverStatus = {
  dateTime: string;
  status: ApprovalStatusType;
  userID: string;
  avatarBackgroundColor?: string;
  userFullName?: string;
};

export type IAttendee = {
  relationship: string;
  firstName?: string;
  fullName?: string;
  lastName?: string;
  userID?: string;
};

export enum FlagSourceEnum {
  policy = "policy",
  travelPolicy = "travelPolicy",
}

export type FlagGroup = {
  name: string;
  type: string;
};

export type IFlag = {
  ID: string;
  description: string;
  group: FlagGroup;
  source: FlagSourceEnum;
  title: string;
  type: string;
};

export type IBubbleItem = {
  flagType: string;
  text: string;
  flagID?: string;
  title?: string;
};

export type IBubble = {
  bgColor: string;
  groupType: string;
  items: IBubbleItem[];
  title: string;
  titleColor: string;
};

/**
 * It would be nice to get some specific typing for the V values here, but lack of typing
 * consistency in existing code/data leaves us with `any` as the best option for now.
 */
export type IExpenseEvent = Record<string, unknown> & IActivityEvent<string, Record<string, any>>;

export type IExpenseMerchant = {
  // untouched full NameAndLocation from issuer-processor
  categoryCode: string | null | undefined;
  name: string;
  rawName: string; // null on some OOP expenses
  ID?: string;
  logoUri?: string;
};

type IBaseExpense = {
  ID: string;
  amount: number;
  costCenterID: string;
  currencyCode: string;
  dateTime: string;
  expenseTypeID: string | null;
  flags: IFlag[];
  hasSplits: boolean;
  isASplit: boolean;
  isMileage: boolean;
  isPersonal: boolean;
  isTransactionSettled: boolean;
  merchant: IExpenseMerchant;
  requiresAttention: boolean;
  status: ExpenseStatusType;
  transactionID: string | undefined;
  userFullName: string;
  userID: string;
  approvals?: never[];
  approvedBy?: {
    fullName: string;
    // approvedBy contains info about FM who approved the expense.
    userID: string;
  };
  approvedDateTime?: string;
  approvers?: IApproverStatus[];
  areSplitsInDraft?: boolean;
  attendees?: IAttendee[] | null;
  bubbles?: IBubble[];
  card?: {
    referenceID: string;
    type: string;
    cardBehavior?: string;
    cardFormat?: "physical" | "virtual";
    fullName?: string;
    last4?: string;
  };
  comments?: {
    dateTime?: string;
    message?: string;
    orgID?: string;
    userID?: string;
    userName?: string;
  };
  costCenterName?: string;
  costCenterRank?: number;
  currentApprover?: {
    costCenter?: {
      ID: string;
      fullName: string;
    };
    user?: {
      ID: string;
      name: string;
    };
  } | null;
  customFields?: IExpenseCustomFields;
  customFieldsValueIDs?: Record<string, string>;
  events?: IExpenseEvent[];
  expenseTypeName?: string;
  expenseTypeRank?: number;
  exportInfo?: {
    errors: string[] | null;
    exportDateTime: string | null;
    status: string;
  };
  fields?: IExpenseFields | null;
  formVersion?: string;
  groupEventID?: string;
  hasAutogeneratedReceipt?: boolean;
  hasPersonalSplits?: boolean;
  hasReceiptAffidavit?: boolean;
  hasReceipts?: boolean;
  // replaces fields.travel.isTravelRelated; indicates that MCC is listed in service-exports/src/travel/MerchantCategoryCode.ts
  hasTravelRelatedMerchant?: boolean;
  isApproved?: boolean;
  isDraft?: boolean;
  // is Out of Pocket expense
  isOOP?: boolean;
  // cannot be boolean since it's an index key. "Y" for true, delete for false	expenseTypeID: string;
  isPendingSettle?: "Y";
  lastEventTimeStamp?: string;
  lockInfo?: ILockInfo;
  lockedDateTime?: string;
  merchantData?: IMerchantData;
  notReadyToSubmitReason?: string | null;
  notes?: string;
  ocrData?: any;
  orgID?: string;
  paymentType?: PaymentType;
  policyID?: string;
  policyRanDateTime?: string;
  postedDateTime?: string;
  purpose?: string;
  receiptAffidavit?: {
    receiptAffidavitAvailable?: boolean;
    receiptAffidavitNotes?: string;
  };
  rejectedBy?: {
    fullName: string;
    // rejectedBy contains info about FM who rejected the expense.
    userID: string;
  };
  rejectedDateTime?: string;
  relatedTransactions?: ITransactionInfo[];
  sentBack?: ISentBack;
  sentBackDateTime?: string;
  submittedDateTime?: string;
  transactionData?: ITransactionData;
  tripID?: string;
  typesOfReceipts?: string[];
  userFirstName?: string;
  userLastName?: string;
};

export type ISplit = IBaseExpense & {
  splits: never[];
  //Back pointer from a split to the original expense.
  parent?: IBaseExpense;
};

export type IParentExpense = IBaseExpense & {
  splits: ISplit[];
  parent?: never;
};

export type IExpense = IParentExpense | ISplit;

export type IExpenseCreate = IExpense & {
  merchantCategoryCode: string;
  merchantName: string;
  merchantRawName: string;
  merchantID?: string;
};

export enum CardPresence {
  CardPresent = "Card Present",
  CardNotPresent = "Card not Present",
  Unknown = "Unknown",
}

export type ILockInfo = {
  isLocked: boolean;
  originatorId?: string;
};

export type ITransactionData = {
  acquirerID?: string;
  cardPresence?: CardPresence;
  // mapped from CardAcceptor.DeviceType
  deviceType?: string;
  entryDescription?: string;
};

export type IMerchantData = {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  code?: string;
  location?: string;
  logoUri?: string;
  name?: string;
  state?: string;
  zip?: string;
};

export type IExpenseType = {
  ID: string;
  externalID: string;
  glCode: {
    ID: string;
    code: string;
    name: string;
  };
  glCodeID: string;
  group: {
    ID: string;
    name: string;
  };
  isDeleted: boolean;
  name: string;
  parentID: string;
  children?: IExpenseType[];

  mccs?: string[];
};

export type IExpenseTypeFilter = {
  limit?: number | string;
  onlyCount?: boolean;
  showDeleted?: boolean;
  showParents?: boolean;
};

export enum RuleType {
  ApprovalRules = "approval",
  MappingRules = "mapping",
  FlagRules = "flags",
}

export enum EventType {
  update = "update",
  create = "create",
  delete = "delete",
}

export type ExpenseSQSRecordMessage = {
  entityID: string;
  entityType: "expense";
  eventType: EventType;
  payload: Partial<IExpense>;
  orgID?: string;
};

export type IAdjustAmountForReversal = {
  ID: string;
  merchantName: string;
  postedDateTime: string;
  transactionInfo: ITransactionInfo;
};

export type IAdjustAmountForAuth = {
  ID: string;
  transactionInfo: ITransactionInfo;
  merchantData?: IMerchantData;
  merchantName?: string;
  merchantRawName?: string;
  transactionData?: ITransactionData;
};

export type ITripExpenses = {
  ID: string;
  bookingTypes: string[];
  expenseCount: number;
  spent: number;
  statuses: string[];
};

export type ITripsRelatedExpenses = Record<string, ITripExpenses>;
