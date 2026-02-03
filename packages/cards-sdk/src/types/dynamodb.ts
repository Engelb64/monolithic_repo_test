import type { CardProgramType } from "./cardPrograms";
import type { CardFormat, TCardControls } from "./cardsAPI";
import type { IComdataCardID, IProfileLimits, TCadence, TCardLimits } from "./corpay";
import type { ScheduledCardEvent, ScheduledCardLimitEvent } from "./scheduledEvents";
import type { CardStatus, ICardLockInfo, IReissued, ShippingMethod, TCardBehavior } from "./shared";

/**
 * This format represents the record we store in the database and occasionally
 * transmit via SNS. The most notable differences from ICard are:
 * - isProvisioning is not a boolean
 * - cardBehavior is optional (to support legacy values)
 */
export type ICardEntry = {
  ID: string;
  cardProgramInstanceID: string;
  cardReferenceID: string;
  cardholderID: string;
  last4: string;
  /** current card limit */
  limit: number;
  /** our internal ID */
  orgID: string;
  statusCode: CardStatus;
  timeStamp: string;
  type: CardProgramType;
  balance?: number;
  balanceLastSyncedAt?: string;
  cadence?: TCadence;
  cardBehavior?: TCardBehavior;
  cardControls?: TCardControls;
  cardFormat?: CardFormat;
  /** Latest details from CorPay about the card limits/usage */
  cardLimits?: TCardLimits;
  cardholder?: {
    firstName: string;
    lastName: string;
  };
  /** ISO-formatted datetime string */
  closedAt?: string;
  /** This field is specific to Comdata, unique identifiers for each employee in Comdata system */
  comdataID?: IComdataCardID;
  defaultCostCenterID?: string;
  employeeNumber?: string;
  expirationYYMM?: string;
  firstName?: string;
  hasCustomCardName?: boolean;
  isActive?: boolean;
  isLimitProfileLocked?: boolean;
  isPendingClose?: boolean;
  isProvisioning?: "Y";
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
  scheduledEvents?: (ScheduledCardEvent | ScheduledCardLimitEvent)[];
  shippingMethod?: ShippingMethod;
  templateID?: string;
  templateName?: string;
  updatedTimestamp?: string;
};
