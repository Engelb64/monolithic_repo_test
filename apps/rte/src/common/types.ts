import type { Permission, RoleCode } from "@core/access-checker";
import type { CardTemplate } from "@core/card-templates-sdk";
import type { TCadence, TCardBehavior, TCardControls } from "@core/cards-sdk";

import type { ICardProgram } from "../features/UserInfoPage/types";
import type { FeatureFlag } from "../utils/featureFlags";

export type CardFormat = "physical" | "virtual";
export type CardBehavior = TCardBehavior;
export type CardLimitFrequency = "Monthly" | "Never resets";

export type CardStatus =
  | "IssuedInactive"
  | "Open"
  | "Lost"
  | "Stolen"
  | "NoWithdrawals"
  | "Closed"
  | "LostCardNotCaptured"
  | "StolenCardNotCaptured"
  | "Inactive"
  | "Reissued"
  | "FraudBlocked";

export type CardRequestStatus = "inReview" | "approved" | "denied";

export enum CardReissuedReasonCode {
  DAMAGED = "damaged",
  EXPIRED = "expired",
  LOST = "lost",
  STOLEN = "stolen",
}

export type ScheduledCardEventType = "admin-lock" | "admin-unlock" | "close" | "limit-change";

export type ScheduledCardEvent = {
  effectiveDate: string;
  id: string;
  status: "pending" | "active";
  type: ScheduledCardEventType;
  endDate?: string;
  limit?: number;
  originalLimit?: number;
};

export type CardType = {
  ID: string;
  balance: number;
  cardFormat: CardFormat;
  cardInfo: CardInfo;
  cardholderID: string;
  expirationYYMM: string;
  firstName: string;
  isProvisioning: boolean;
  lastName: string;
  limit: number;
  statusCode: CardStatus;
  cadence?: TCadence;
  cardBehavior?: CardBehavior;
  cardControls?: TCardControls;
  cardProgramInstanceID?: string;
  cardholder?: Cardholder;
  defaultCostCenterID?: string;
  isActive?: boolean;
  isAdminLocked?: boolean;
  isPendingClose?: boolean;
  last4?: string;
  limitDescriptionCard?: string;
  mccControls?: TCardControls[];
  mccGroupControls?: TCardControls[];
  newStatus?: string;
  orgID?: string;
  reissued?: { reasonCode: CardReissuedReasonCode };
  scheduledEvents?: ScheduledCardEvent[];
  status?: string;
  statusLabel?: string;
  template?: CardTemplate;
  templateID?: string | null;
  templateName?: string;
  type?: string;
  typeLabel?: string;
};

export type CardInfo = {
  ID: string;
  activeState: boolean;
  canUnlock: boolean;
  isClosed: boolean;
  isLocked: boolean;
  isRequested: boolean;
  hasReissued?: boolean;
  reissuedReason?: string | null;
};

export type BillingAddress = {
  address: string;
  city: string;
  country: string;
  postalCode: string;
  state: string;
  address2?: string;
  isChanged?: boolean;
  isVerified?: boolean;
  timestamp?: string;
};

export type CostCenterReference = {
  ID: string;
  name: string;
};

export type Cardholder = {
  ID: string;
  billingAddress: BillingAddress;
  defaultCostCenter: CostCenterReference;
  firstName: string;
  fraudEnrolled: boolean;
  fullName: string;
  lastName: string;
  roles: string[];
  phone?: string;
};

type Spotnana = {
  icon: string;
  label: string;
  legalEntityID: string;
  name: string;
  orgID: string;
  ssoLink: string;
  urlPolicyiFrame: string;
};

type PartnerFields = {
  spotnana?: Spotnana;
};

export type UserReference = {
  ID: string;
  firstName: string;
  fullName: string;
  lastName: string;
};

export type DefaultApprover = {
  ID: string;
  name: string;
  ruleID?: string;
};

export type DefaultApproverSchedule = {
  defaultApprover: DefaultApprover;
  effectiveDate: string;
  fromEffectiveDate: boolean;
};

export type TravelArrangerUserType = "allUsers" | "employees" | "guestTravelers" | "selectedUsers";

export type TravelArrangerScope = "company" | "costCenters";

export type TravelArrangerUserReference = {
  ID: string;
  firstName?: string;
  fullName?: string;
  lastName?: string;
};

export type TravelArrangerOfInfo = {
  userType: TravelArrangerUserType;
  costCenters?: CostCenterReference[];
  scope?: TravelArrangerScope;
  users?: TravelArrangerUserReference[];
};

export type UserType = {
  ID: string;
  billingAddress: BillingAddress;
  defaultApprover: DefaultApprover;
  defaultCostCenter: CostCenterReference;
  emailAddress: string;
  emailStatus: string;
  firstName: string;
  fraudEnrolled: boolean;
  fullName: string;
  lastName: string;
  loginRestricted: boolean;
  organization: {
    cardPrograms: ICardProgram[];
    currencyCode: string;
    partnerFields: PartnerFields;
    shippingAddress: {
      address1: string;
      address2: string;
    };
    ID?: string;
  };
  reimbursementPolicy: string;
  roles: string[];
  toggles: FeatureFlag[];
  archived?: boolean;
  cardItems?: CardType[];
  defaultApproverSchedule?: DefaultApproverSchedule[];
  delegateOf?: UserReference[];
  insightsViewerOf?: { costCenters: CostCenterReference[] };
  integrationInfo?: { spotnana?: { persona: unknown } };
  loginDecommissioned?: boolean;
  travelArrangerOf?: UserReference[];
  travelArrangerOfInfo?: TravelArrangerOfInfo;
};

export const SorterDirectionType = {
  ascend: "ascend",
  descend: "descend",
};

export const SortDirectionType = {
  asc: "asc",
  desc: "desc",
};

export type DeepPartial<T> =
  T extends Record<string, unknown>
    ? {
        [P in keyof T]?: DeepPartial<T[P]>;
      }
    : T;

export type Expense = {
  ID: string;
  costCenter?: {
    ID: string;
    name: string;
  };
  costCenterID?: string;
  merchant?: {
    name: string;
  };
  userFullName?: string;
};
