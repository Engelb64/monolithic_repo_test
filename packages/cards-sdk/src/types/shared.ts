import type { TCadence } from "./corpay";

/**
 * These values describe/control the behavior of cards, which for now specifically refers to
 * various behaviors around card limits. They should remain case insensitively unique.
 */
export const CardBehavior = {
  /** Standard/default card behavior. */
  standard: "standard",
  /** Cards with this behavior will auto-close after the completion of a single transaction. */
  singleTransaction: "singleTransaction",
  /** Sets the card limit to remain constant without any reset cycle. **/
  neverReset: "neverReset",
  /** This behavior has a custom cycle (e.g. "weekly on Monday" or "monthly on the 12th."), specified via TCardBehaviorProfile */
  customCycle: "customCycle",
} as const;

export type TCardBehavior = (typeof CardBehavior)[keyof typeof CardBehavior];

/**
 * This type encapsulates several values related to cardBehavior that are used to build a
 * subset of the properties from IProfileLimits to be passed to Corpay.
 */
export type TCardBehaviorProfile = {
  cardBehavior: TCardBehavior;
  /** Total card limit, in pennies */
  cardLimit: number;
  /**
   * For behaviors other than customCycle, cadence will be set to hard-coded defaults
   * in profileBehaviorToProfileLimitsMap()
   */
  cadence?: TCadence;
  /**
   * Daily limit, in pennies
   * If blank, will be set in to a hard-coded value based on cardBehavior
   */
  dailyLimit?: number;
  /**
   * Individual-transaction limit, in pennies
   * If blank, will be set to a hard-coded value based on cardBehavior
   */
  transactionLimit?: number;
};

export enum CardStatus {
  IssuedInactive = "IssuedInactive",
  Open = "Open",
  Lost = "Lost",
  Stolen = "Stolen",
  NoWithdrawals = "NoWithdrawals",
  Closed = "Closed",
  LostCardNotCaptured = "LostCardNotCaptured",
  StolenCardNotCaptured = "StolenCardNotCaptured",
  Inactive = "Inactive",
  Reissued = "Reissued",
  FraudBlocked = "FraudBlocked",
}

export enum ExportCardLockStatus {
  Blank = "",
  Lock = "lock",
  AdminLock = "admin lock",
  NotLocked = "not locked",
}

export const allowedCardStatusesForAutoReissuance = [
  CardStatus.Open,
  CardStatus.IssuedInactive,
  CardStatus.Inactive,
];

export const ExportCardLimitFrequency = {
  /** Card doesn`t exist. */
  Blank: "",
  /** Cards with this behavior will auto-close after the completion of a single transaction. */
  Never: "never",
  /** Standard/default card behavior. */
  Monthly: "monthly",
} as const;

export type ICardLockInfo = {
  isAdminLocked: boolean;
};

export enum CardReissuedReasonCode {
  Damaged = "damaged",
  Expired = "expired",
  Lost = "lost",
  Stolen = "stolen",
}

export type IReissued = {
  reasonCode: "damaged" | "expired" | "lost" | "stolen";
};

export enum ShippingMethod {
  Standard = "standard",
  Priority = "priority",
}

/**
 * Response to master-funding-account getMFABalance API call
 */
export type ICardBalance = {
  balance: number;
};

export const CardProgramReissuanceScenarios = {
  setShippingPreference: 5, // "ui-set-shipping-preference-selection", "ui-set-shipping-preference-edit": 150-120 days
  approachingNewExpiration: 4, // "ui-approaching-new-expiration-spender", "ui-approaching-new-expiration-admin": 120-90 days
  cardWillRenew: 3, // "ui-card-renewal-notification": 90-new expiration detected VC
  cardRenewed: 2, // "ui-new-expiration-detected": new expiration detected - 30 days VC
  didReceiveCard: 1, // "ui-did-receive-card": 10-0 days
};

export type CardProgramReissuanceScenariosType = keyof typeof CardProgramReissuanceScenarios;
