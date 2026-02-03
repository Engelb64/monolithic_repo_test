/**
 * This file contains types that refer to or mirror values used to interact with the Corpay API
 */

export type IComdataCustomerID = {
  accountCode: string;
  customerID: string;
};

export type IComdataCardID = {
  employeeNumber?: string;
} & IComdataCustomerID;

export const CycleType = {
  monthly: "M",
  weekly: "W",
  neverReset: "T",
} as const;

export type TCycleType = (typeof CycleType)[keyof typeof CycleType];

export const CadenceFrequency = {
  daily: "daily",
  monthly: "monthly",
  never: "never",
  weekly: "weekly",
} as const;
export type TCadenceFrequency = (typeof CadenceFrequency)[keyof typeof CadenceFrequency];
export type TCadenceDaily = typeof CadenceFrequency.daily;
export type TCadenceNever = typeof CadenceFrequency.never;

/**
 * These are the day-of-week values used in IProfileLimits.cycleDay
 */
export const CadenceCycleWeekdays = {
  friday: "friday",
  monday: "monday",
  saturday: "saturday",
  sunday: "sunday",
  thursday: "thursday",
  tuesday: "tuesday",
  wednesday: "wednesday",
} as const;

export type TCadenceCycleWeekdays =
  (typeof CadenceCycleWeekdays)[keyof typeof CadenceCycleWeekdays];

/**
 * These are the day-of-month values used in IProfileLimits.cycleDay
 */
export const CadenceCycleMonthDays = {
  // TODO COR-3561: Zero prefix is for SOAP API, and may need to be removed for REST.
  1: "01",
  2: "02",
  3: "03",
  4: "04",
  5: "05",
  6: "06",
  7: "07",
  8: "08",
  9: "09",
  10: "10",
  11: "11",
  12: "12",
  13: "13",
  14: "14",
  15: "15",
  16: "16",
  17: "17",
  18: "18",
  19: "19",
  20: "20",
  21: "21",
  22: "22",
  23: "23",
  24: "24",
  25: "25",
  26: "26",
  27: "27",
  28: "28",
  // TODO COR-3561: uncomment/fix after confirming this value exists in the API.
  // endOfMonth: "00",
} as const;

export type TCadenceCycleMonthDays =
  (typeof CadenceCycleMonthDays)[keyof typeof CadenceCycleMonthDays];

export type TCadence =
  | TCadenceDaily
  | TCadenceNever
  | TCadenceCycleWeekdays
  | TCadenceCycleMonthDays;

/**
 * This is essentially a pared-down and normalized version of packages/comdata/ICardLimits.ICardLimits
 */
export type TCardLimits = {
  /** Total card limit. Also available at ICard.limit */
  cycleAmountLimit: number;
  /** Amount of limit available to be spent. Also available at ICard.balance */
  cycleAmountLimitAvailable: number;
  /** Amount of the limit that is auth'd but not yet settled */
  cycleAmountLimitHold: number;
  /** Maximum number of settled transactions allowed in this cycle */
  cycleTxnLimit: number;
  /** Number of allowed transactions remaining to be used */
  cycleTxnLimitAvailable: number;
  /** Number of transactions that are auth'd but have not yet settled */
  cycleTxnLimitHold: number;
};

/**
 * Properties within IProfileLimits that control the cycle.
 * Isolated here so they can be worked with directly in relation to Cadence.
 */
export type TProfileCycle = {
  cycleDay?: string;
  cycleType?: TCycleType; // TODO: why is this optional?
};

/*
 * Reflects the limits set on a card profile, as derived from the Comdata API.
 * Defined here separately in case of other card providers.
 */
export type IProfileLimits = TProfileCycle & {
  cycleDollarLimit?: string;
  cycleQuantityLimit?: number;
  cycleTransactionLimit?: number;
  dailyDollarLimit?: string;
  dailyQuantityLimit?: number;
  dailyTransactionLimit?: number;
  openCloseFlag?: string;
  productAvailableFlag?: string;
  transactionDollarLimit?: string;
  transactionQuantityLimit?: number;
};
