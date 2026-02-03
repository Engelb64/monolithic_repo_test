import type { IDescribedEvaluation } from "@core/rule-builder";

import type { IExpenseSummary, IItemSummary } from "../acxscraper";
import type { IExpense, IExpenseMerchant, IForExDetails, IMerchantData } from "../expenses";
import type { IAirfareDetails, IVehicleDetails } from "../travel/IBooking";

/**
 * Original images are stored under this prefix in their s3 buckets.
 * Thumbnails are stored under a path that does not include this prefix.
 *
 * This value is used by both `receipts` and `image-converter` services.
 */
export const ORIGINAL_IMAGE_PREFIX = "original/";

/**
 * Image filenames contain this character sequence as a way to mark them as thumbnails.
 */
export const THUMBNAIL_FEATURE = "-+-*+";

/**
 * These mostly correspond to property names used to designate the different thumbnail types/sizes.
 */
export const ThumbnailTypes = {
  low: "low",
  med: "med",
  hd: "hd",
} as const;
export type TThumbnailTypes = (typeof ThumbnailTypes)[keyof typeof ThumbnailTypes];

/**
 * These are the various sizes of thumbnail that we generate.
 *
 * DO NOT CHANGE OR REMOVE VALUES: the numeric size is embedded in thumbnail filenames stored in S3.
 */
export const ThumbnailSize: Record<TThumbnailTypes, number> = {
  low: 32,
  med: 64,
  hd: 128,
} as const;

export type ISmartReceiptsRecord = IExpenseSummary & IDerivedExpenseData;

export type MerchantSummary = IExpenseMerchant & IMerchantData;

export type IDerivedExpenseData = {
  expenseID: string;
  hasForex: boolean;
  isTravelRelated: boolean;
  /** Whether data is tax law compliant according to the country's tax laws and derived data from IReceiptData */
  canGenerateReceipt?: boolean;
  /** Confidence interval from 0-100, indicating legal compliance */
  complianceConfidenceLevel?: number;
  currencyCode?: string;
  event?: EventInput;
  force?: boolean;
  fuelData?: FuelSummary[];
  hasDisallowedMerchant?: boolean;
  hasValidDescriptions?: boolean;
  /** Contains merchant name, address, logo, and group category */
  merchantData?: MerchantSummary;
  meta?: {
    events: EventInput[];
    isDeleted?: boolean;
  };
  /** Reason for non-compliance */
  nonComplianceReasons?: IDescribedEvaluation[];
  /** Cleansed version of IExpenseSummary.product with additional details */
  receiptData?: IReceiptData;
  receiptType?: ReceiptType;
  s3URI?: string;
  travelData?: ITravelData;
};

export const ReceiptTypes = {
  GENERAL: "General",
  FUEL: "Fuel",
  AIRFARE: "Airfare",
  VEHICLE_RENTAL: "Vehicle Rental",
  FOREX: "Forex",
} as const;

type ReceiptTypeMap = typeof ReceiptTypes;
export type ReceiptType = ReceiptTypeMap[keyof ReceiptTypeMap];

export type ITaxOrFee = {
  amount: number;
  description: string;
  rate?: number;
};

export type IReceiptData = {
  items: IItemSummary[];
  /** Sum amount IItems in the transaction before taxes, fees and/or tips in billing currency */
  subTotal: number;
  /** Total amount that contains subTotal + fees, tip, and taxes in billing currency */
  totalAmount: number;
  /** forex case for negative amounts */
  calculatedTotalBillingAmount?: number;
  /** Customer code for corp purchases */
  customerCode?: string;
  discounts?: ITaxOrFee[];
  fees?: ITaxOrFee[];
  /** Originating and billing currency information if available */
  forex?: IForExDetails;
  taxes?: ITaxOrFee[];
  /** Tip amount in billing currency */
  tip?: number;
  /** Tax amount in billing currency */
  totalTaxAmount?: number;
};

export type SmartReceiptsExpenseEnrichment = {
  data: IExpense;
  event: EventInput;
  force?: boolean;
};

export type ITravelData = {
  bookingID: string;
  // This can be determined from the expenseID, but bookings can be switched between expenses
  airfare?: IAirfareDetails | null;
  hasLevel2Data?: boolean;
  hasTMCData?: boolean;
  vehicleRental?: IVehicleDetailsSummary | null;
};

export type IVehicleDetailsSummary = IVehicleDetails & {
  // IVehicleDetails only has *Date, no time, which TMCs can provide
  checkoutDateTime?: string;
  renterName?: string;
  returnDateTime?: string;
};

export type FuelSummary = {
  amount?: number;
  quantity?: number;
  type?: string;
  unitOfMeasure?: string;
  unitPrice?: number; // e.g. gallon, liter
};

export const MessageSources = {
  UNKNOWN: "Unknown",
  EXPENSES: "Expenses",
  "EXPENSE-CORRELATOR": "ExpenseCorrelator",
} as const;

type MessageSourcesMap = typeof MessageSources;
export type MessageSource = MessageSourcesMap[keyof MessageSourcesMap];

export type EventInput = {
  action: EventType;
  dateTime: string;
  source: MessageSource;
  force?: boolean; // Forced an update
};

type EventType = "create" | "update" | "delete";
