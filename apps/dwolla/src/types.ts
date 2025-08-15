import type { Document } from "mongodb";

import type { IOrganization, TNotificationType, TReimbursementEventType } from "@core/center-sdk";
import type { IDwollaIntegretion, IUser } from "@core/common";
import type { MongoUUID } from "@core/mongo";

export type DwollaSecrets = {
  apiKey: string;
  apiSecret: string;
  webhookSignSecret: string;
  environment?: "sandbox"; // No environment specified defaults to production
};

export type BusinessClassification = {
  id: string;
  industries: { id: string; name: string };
  name: string;
};
export type BusinessClassifications = BusinessClassification[];

export type IUserDetails = {
  ID: string;
  archived: boolean;
  avatarBackgroundColor: string;
  avatarURI: string;
  dwollaIntegration: IDwollaIntegretion;
  emailAddress: string;
  firstName: string;
  lastName: string;
};

export type ITransfer = {
  expenses: [
    {
      ID: string;
      amount: number;
      currencyCode: string;
    },
  ];
  fullName: string;
  orgID: string;
  userID: string;
};

export type ISQSBody = {
  body: any;
  type: string;
};

export type ICreateCustomer = {
  email: string;
  firstName: string;
  lastName: string;
  address1?: string;
  address2?: string;
  businessClassification?: "soleProprietorship" | "corporation" | "llc" | "partnership";
  businessName?: string;
  businessType?: string;
  city?: string;
  correlationId?: string;
  dateOfBirth?: string;
  doingBusinessAs?: string;
  ein?: string;
  phone?: string;
  postalCode?: string;
  ssn?: string;
  state?: string;
  type?: "unverified" | "personal" | "business";
  website?: string;
};

export type IUpdateCustomer = {
  address1?: string;
  address2?: string;
  businessClassification?: "soleProprietorship" | "corporation" | "llc" | "partnership";
  businessName?: string;
  businessType?: string;
  city?: string;
  correlationId?: string;
  dateOfBirth?: string;
  doingBusinessAs?: string;
  ein?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  postalCode?: string;
  ssn?: string;
  state?: string;
  type?: "unverified" | "personal" | "business";
  website?: string;
};

export type ICreateWebhookSubscription = {
  secret: string;
  url: string;
};

export type IUpdateWebhookSubscription = {
  paused: boolean;
};

export type HalLinkType = {
  href: string;
  "resource-type"?: string;
  type?: string;
};

export type IHalLinks = Record<string, HalLinkType>;

export type WebLinkType = {
  href: string;
  resourceType?: string;
  type?: string;
};

export type IWebLinks = Record<string, WebLinkType>;

export type ICustomer = {
  [name: string]: string;
  correlationId: string;
  type: "unverified" | "personal" | "business";
};

export type ICreateFundingSource = {
  accountNumber: string;
  bankAccountType: "checking" | "savings" | "general-ledger" | "loan";
  name: string;
  routingNumber: string;
  _links?: IHalLinks;
};

export type IDeleteFundingSource = {
  removed: true;
};

export type IFundingSourceItem = {
  ID: string;
  bankAccountType: string;
  bankName: string;
  id: string;
  name: string;
  removed: boolean;
  status: string;
  type: string;
};

export type IFundingSource = {
  balance: {
    currency: string;
    value: string;
  };
};

export type IUpdateFundingSource = {
  id: string;
  name: string;
  accountNumber?: string;
  bankAccountType?: string;
  routingNumber?: string;
};

export type IRequestClientToken = {
  _links: {
    customer: {
      href: string;
    };
  };
  action: string;
};

export type ITokenRequestBody = {
  _links: IHalLinks;
  action: string;
};

export type IVerifyMicroDeposits = {
  amount1: {
    currency: string;
    value: string;
  };
  amount2: {
    currency: string;
    value: string;
  };
};

export type IDwollaWebhookEvent = {
  _links: IHalLinks;
  created: string;
  id: string;
  resourceId: string;
  timestamp: string;
  topic: TDwollaEvent;
};

export type CurrencyCode =
  | "AFN"
  | "EUR"
  | "ALL"
  | "DZD"
  | "USD"
  | "AOA"
  | "XCD"
  | "ARS"
  | "AMD"
  | "AWG"
  | "AUD"
  | "AZN"
  | "BSD"
  | "BHD"
  | "BDT"
  | "BBD"
  | "BYN"
  | "BYR"
  | "BZD"
  | "XOF"
  | "BMD"
  | "INR"
  | "BTN"
  | "BOB"
  | "BOV"
  | "BAM"
  | "BWP"
  | "NOK"
  | "BRL"
  | "BND"
  | "BGN"
  | "BIF"
  | "CVE"
  | "KHR"
  | "XAF"
  | "CAD"
  | "KYD"
  | "CLP"
  | "CLF"
  | "CNY"
  | "COP"
  | "COU"
  | "KMF"
  | "CDF"
  | "NZD"
  | "CRC"
  | "HRK"
  | "CUP"
  | "CUC"
  | "ANG"
  | "CZK"
  | "DKK"
  | "DJF"
  | "DOP"
  | "EGP"
  | "SVC"
  | "ERN"
  | "ETB"
  | "FKP"
  | "FJD"
  | "XPF"
  | "GMD"
  | "GEL"
  | "GHS"
  | "GIP"
  | "GTQ"
  | "GBP"
  | "GNF"
  | "GYD"
  | "HTG"
  | "HNL"
  | "HKD"
  | "HUF"
  | "ISK"
  | "IDR"
  | "XDR"
  | "IRR"
  | "IQD"
  | "ILS"
  | "JMD"
  | "JPY"
  | "JOD"
  | "KZT"
  | "KES"
  | "KPW"
  | "KRW"
  | "KWD"
  | "KGS"
  | "LAK"
  | "LBP"
  | "LSL"
  | "ZAR"
  | "LRD"
  | "LYD"
  | "CHF"
  | "MOP"
  | "MKD"
  | "MGA"
  | "MWK"
  | "MYR"
  | "MVR"
  | "MRO"
  | "MUR"
  | "XUA"
  | "MXN"
  | "MXV"
  | "MDL"
  | "MNT"
  | "MAD"
  | "MZN"
  | "MMK"
  | "NAD"
  | "NPR"
  | "NIO"
  | "NGN"
  | "OMR"
  | "PKR"
  | "PAB"
  | "PGK"
  | "PYG"
  | "PEN"
  | "PHP"
  | "PLN"
  | "QAR"
  | "RON"
  | "RUB"
  | "RWF"
  | "SHP"
  | "WST"
  | "STD"
  | "SAR"
  | "RSD"
  | "SCR"
  | "SLL"
  | "SGD"
  | "XSU"
  | "SBD"
  | "SOS"
  | "SSP"
  | "LKR"
  | "SDG"
  | "SRD"
  | "SZL"
  | "SEK"
  | "CHE"
  | "CHW"
  | "SYP"
  | "TWD"
  | "TJS"
  | "TZS"
  | "THB"
  | "TOP"
  | "TTD"
  | "TND"
  | "TRY"
  | "TMT"
  | "UGX"
  | "UAH"
  | "AED"
  | "USN"
  | "UYU"
  | "UYI"
  | "UZS"
  | "VUV"
  | "VEF"
  | "VND"
  | "YER"
  | "ZMW"
  | "ZWL"
  | "XBA"
  | "XBB"
  | "XBC"
  | "XBD"
  | "XTS"
  | "XXX"
  | "XAU"
  | "XPD"
  | "XPT"
  | "XAG";

/** @type Dwolla payment types: https://developers.dwolla.com/api-reference/transfers#transfer-resource */
export type DwollaPaymentStatus =
  | "Unpaid"
  | "Paid - Direct"
  | "Paid - Indirect"
  | "Pending Payment"
  | "Payment Cancelled"
  | "Payment Error"
  | "Payment Requested";

/** @type limit for single mass payment is $10_000 batch per spender exceeding is paid partially */
export type TransferType = "fullyPaid" | "partialPaid";

export type IRetryOf = {
  retryCount: number;
  transferID: string;
  createdDateTime?: string;
};

/** @type Dwolla mass payment/transfer object */
export type MongoDwollaTransferDoc = {
  _id: {
    ID: MongoUUID;
    orgID: MongoUUID;
  };
  _search: {
    /** Indexed to improve efficiency of the sumTransfers query */
    lastEventOrCreatedDate: Date;
  };
  createdDateTime: Date;
  currencyCode: CurrencyCode;
  /**
   * When null, this is temporarily initialized but not final
   * Note: there is a TTL index that will remove anything that should expire
   */
  expiresOn: Date | null;
  /**
   * If not null, this has been retried. Refer to that ID for more details.
   */
  retriedByTransferID: {
    ID: MongoUUID;
    orgID: MongoUUID;
  } | null;
  spender: {
    avatar: {
      color: string;
      uri: string;
    };
    firstName: string;
    lastName: string;
    userID: {
      ID: string;
      orgID: MongoUUID;
    };
  };
  status: DwollaPaymentStatus;
  // TODO: BigInt is safer
  totalAmount: number;
  updatedDateTime: Date;
  batchID?: MongoUUID;
  destinationFundingSourceId?: MongoUUID;
  expenses?: MongoDwollaPayment[];
  isStandardClearing?: boolean;
  lastStatusEventDateTime?: Date;
  paymentDateTime?: Date;
  retryOf?: {
    createdDateTime: Date;
    retryCount: number;
    transferID: {
      ID: MongoUUID;
      orgID: MongoUUID;
    };
  };
  sourceFundingSourceId?: MongoUUID;
  transactionID?: MongoUUID;
  type?: TransferType;
};

export type IErrorDetails = {
  code: string;
  description: string;
  errorDateTime: string;
  explanation?: string;
};

export type IDwollaTransfer = {
  ID: string;
  createdDateTime: string;
  currencyCode: CurrencyCode;
  destinationFundingSourceId: string | null;
  expenses: IDwollaPayment[];
  isStandardClearing: boolean;
  orgID: string;
  sourceFundingSourceId: string | null;
  spender: IDwollaSpender;
  status: DwollaPaymentStatus;
  // TODO: BigInt is safer
  totalAmount: number;
  type: TransferType;
  updatedDateTime: string;
  batchID?: string;
  createdBy?: {
    firstName: string;
    lastName: string;
    userID: string;
  };
  errorDetails?: IErrorDetails;
  expiresOn?: string;
  lastStatusEventDateTime?: string;
  paymentDateTime?: string;
  retriedByTransferID?: string;
  retryOf?: IRetryOf;
  trasactionID?: string;
} & Document;

/** @type single expense in Dwolla mass payment batch */
export type MongoDwollaPayment = {
  ID: {
    ID: MongoUUID;
    orgID: MongoUUID;
  };
  amount: number; //TODO: BigInt is safer
};

export type IDwollaPayment = {
  ID: string;
  amount: number; //TODO: BigInt is safer
};

/** @type user profile avatar data */
export type Avatar = {
  color: string;
  uri: string;
};

/** @type user data for Dwolla Transfers */
export type IDwollaSpender = {
  userID: string;
  avatar?: Avatar;
  firstName?: string;
  lastName?: string;
  prefix?: string;
};

export type ExpenseFinderResponse = {
  data: Transfer[];
};

export type Transfer = {
  expenses: ReimbursementExpense[];
  orgID: string;
  userID: string;
  batchID?: string;
};

export type ReimbursementExpense = {
  ID: string;
  amount: number;
};

export type FindDwollaTransferParams = {
  limit?: number;
  offset?: number;
  pipeline?: Record<string, any>[];
};

export type FindTransfersResult = {
  transfers: IDwollaTransfer[];
  transfersCount: number;
};

export type ExpenseFinderParams = {
  orgID: string;
  scheduledPaymentDateTime: string;
};
export const DwollaEvent = {
  CUSTOMER_CREATED: "customer_created",
  CUSTOMER_VERIFIED: "customer_verified",
  CUSTOMER_SUSPENDED: "customer_suspended",
  CUSTOMER_VERIFICATION_DOCUMENT_NEEDED: "customer_verification_document_needed",
  CUSTOMER_VERIFICATION_DOCUMENT_UPLOADED: "customer_verification_document_uploaded",
  CUSTOMER_VERIFICATION_DOCUMENT_APPROVED: "customer_verification_document_approved",
  CUSTOMER_VERIFICATION_DOCUMENT_FAILED: "customer_verification_document_failed",
  CUSTOMER_FUNDING_SOURCE_ADDED: "customer_funding_source_added",
  CUSTOMER_FUNDING_SOURCE_VERIFIED: "customer_funding_source_verified",
  CUSTOMER_FUNDING_SOURCE_REMOVED: "customer_funding_source_removed",
  CUSTOMER_FUNDING_SOURCE_UNVERIFIED: "customer_funding_source_unverified",
  CUSTOMER_FUNDING_SOURCE_UPDATED: "customer_funding_source_updated",
  CUSTOMER_MICRODEPOSITS_ADDED: "customer_microdeposits_added",
  CUSTOMER_MICRODEPOSITS_FAILED: "customer_microdeposits_failed",
  CUSTOMER_MICRODEPOSITS_COMPLETED: "customer_microdeposits_completed",
  CUSTOMER_TRANSFER_CREATED: "customer_transfer_created",
  CUSTOMER_TRANSFER_CANCELLED: "customer_transfer_cancelled",
  CUSTOMER_TRANSFER_FAILED: "customer_transfer_failed",
  CUSTOMER_TRANSFER_COMPLETED: "customer_transfer_completed",
  CUSTOMER_BANK_TRANSFER_CANCELLED: "customer_bank_transfer_cancelled",
  CUSTOMER_BANK_TRANSFER_FAILED: "customer_bank_transfer_failed",
  CUSTOMER_BANK_TRANSFER_CREATION_FAILED: "customer_bank_transfer_creation_failed",
} as const;

export type TDwollaEvent = (typeof DwollaEvent)[keyof typeof DwollaEvent];

export type IReimbursementParams = {
  accountCode: string;
  notificationType: TNotificationType;
  //orgName
  orgID: string;
  recipients: Partial<IUser>[];
  bankAccountNickName?: string;
  customerName?: string;
  eventType?: TReimbursementEventType;
  financialInstitutionName?: string;
  fmCustomerName?: string;
  fmRecipients?: Partial<IUser>[];
  organizationName?: string;
  spenderBankAccountNickName?: string;
  spenderBatchedTransferAmount?: string;
  spenderCustomerName?: string;
  spenderFinancialInstitutionName?: string;
  timestamp?: string;
  totalBatchedTransferAmount?: string;
};

type SQSDwollaEventData<T> = {
  isActive: boolean;
  params: T;
};

export type SNSDwollaEventData = {
  email: SQSDwollaEventData<IReimbursementParams>;
  organization: SQSDwollaEventData<any>;
  user: SQSDwollaEventData<any>;
};

export type LowCardBalanceMetaInfo = {
  threshold?: number;
};

export type MetaProp = LowCardBalanceMetaInfo;

export const EmailNotificationType = {
  LOW_CARD_BALANCE: "LOW_CARD_BALANCE",
  CARD_DECLINES: "CARD_DECLINES",
  LOW_PROGRAM_FUNDS: "LOW_PROGRAM_FUNDS",
  SUBMITTAL_REMINDERS: "SUBMITTAL_REMINDERS",
  APPROVAL_REMINDERS: "APPROVAL_REMINDERS",
  REIMBURSEMENTS: "REIMBURSEMENTS",
} as const;

export type TEmailNotificationType =
  (typeof EmailNotificationType)[keyof typeof EmailNotificationType];

export type IEmailNotification = {
  isEnabled: boolean;
  recipients: string[];
  type: TEmailNotificationType;
  meta?: MetaProp;
};

export type IOrgEmailNotification = {
  ID: string;
  data: IEmailNotification[];
};

export type IEventData = {
  notificationType: TNotificationType;
  organization: IOrganization;
  timestamp: string;
  users: IUserDetails[];
  destinationFundingSource?: IFundingSourceItem;
  fmUsers?: IUserDetails[];
  fundingSource?: IFundingSourceItem;
  transfer?: {
    currencyCode: string;
    totalAmount: number;
  };
};

export type ITransferSummary = {
  status: DwollaPaymentStatus;
  totalAmount: number;
};

export const overlapDwollaEvents = new Set<string>([
  DwollaEvent.CUSTOMER_CREATED,
  DwollaEvent.CUSTOMER_SUSPENDED,
  DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED,
  DwollaEvent.CUSTOMER_FUNDING_SOURCE_VERIFIED,
  DwollaEvent.CUSTOMER_FUNDING_SOURCE_REMOVED,
  DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED,
  DwollaEvent.CUSTOMER_MICRODEPOSITS_COMPLETED,
  DwollaEvent.CUSTOMER_MICRODEPOSITS_FAILED,
  DwollaEvent.CUSTOMER_TRANSFER_CREATED,
  DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
  DwollaEvent.CUSTOMER_TRANSFER_FAILED,
]);
