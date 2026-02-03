import type { UserConstraints } from "@core/access-checker";
import type { FeatureFlags } from "@core/feature-flags/src/server";

import type { Permission, RoleCode } from "../classes/Roles";

export type {
  UserConstraints,
  UserConstraintAction,
  UserConstraintItem,
  UserConstraintList,
} from "@core/access-checker";

export type IAddress = {
  address1: string;
  city: string;
  country: string;
  postalCode: string;
  state: string;
  address?: string;
  address2?: string;
  address3?: string;
  address4?: string;
  address5?: string;
  isChanged?: boolean;
  isVerified?: boolean;
  phone?: string;
  taxID?: string;
  timestamp?: string;
};

export type IEntityReference = {
  ID: string;
  name: string;
};

export type IUserCostCenter = object & IEntityReference;

export type IDeviceToken = {
  android?: string[];
  ios?: string[];
};

export type IUserReference = {
  ID: string;
  firstName: string;
  lastName: string;
  avatarBackgroundColor?: string;
  avatarURI?: string;
};

export enum ITravelArrangerScope {
  Company = "company",
  CostCenters = "costCenters",
}

export enum UserReimbursementPolicies {
  Direct = "direct",
  Indirect = "indirect",
}

export enum ITravelArrangerUserTypes {
  All = "allUsers",
  Employees = "employees",
  GuestTravelers = "guestTravelers",
  SelectedUsers = "selectedUsers",
}

export type ITravelArrangerOfInfo = {
  userType: ITravelArrangerUserTypes;
  costCenters?: IUserCostCenter[];
  scope?: ITravelArrangerScope;
  users?: IUserReference[];
};

export type IDefaultApprover = {
  ID?: string | null;
  name?: string | null;
  ruleID?: string;
};

export type DefaultApproverSchedule = {
  defaultApproverID: string | null;
  effectiveDate: string;
  fromEffectiveDate: boolean;
  ID?: string;
  defaultApprover?: IEntityReference;
};

export enum EmailStatus {
  uncheck = "uncheck", // default, need to check on user-create event
  ignore = "ignore", // for &noemailvalidation query param. we don't want to validate email for this user
  test = "test", // test user with fake email (*@example.com or *@*.domain) - no need to validate these
  unknown = "unknown", // the rest is usebouncer statuses - https://docs.usebouncer.com/#terminology
  undeliverable = "undeliverable",
  risky = "risky",
  deliverable = "deliverable",
}

export const SanctionStatus = {
  Null: "Null",
  PrimarySubmitted: "PrimarySubmitted",
  Screened: "Screened",
  IncrementalInfoRequested: "IncrementalInfoRequested",
  IncrementalInfoCollected: "IncrementalInfoCollected",
  SecondarySubmitted: "SecondarySubmitted",
  Rejected: "Rejected",
  RegionBlocked: "RegionBlocked",
  ValidationError: "ValidationError",
  SanctionsAlert: "SanctionsAlert",
} as const;

export type TSanctionStatus = keyof typeof SanctionStatus;

export type IUserBase = {
  ID: string;
  emailAddress: string;
  firstName: string;
  hasRole(role: string | RoleCode): boolean;
  hasToggle(toggleName: string): boolean;
  highestRole(): RoleCode | null;
  lastName: string;
  loginID: string;
  orgID: string;
  roles: (RoleCode | string)[];
  DOB?: string;
  archived?: boolean;
  avatarBackgroundColor?: string;
  avatarURI?: string;
  billingAddress?: IAddress;
  cardItems?: any[];
  cardOrdering?: { status: string; cardApprovalRequestID?: string };
  constraints?: UserConstraints;
  costCenters?: IUserCostCenter[];
  createdAt?: string;
  defaultAllowance?: any;
  defaultApprover?: IDefaultApprover | null;
  defaultApproverSchedule?: DefaultApproverSchedule[];
  defaultCostCenter?: IUserCostCenter;
  delegateOf?: IUserReference[];
  department?: string;
  deviceDetails?: any;
  deviceInfo?: any;
  dwollaInfo?: IDwollaInfo;
  emailStatus?: EmailStatus;
  employeeID?: string;
  expenseHubConfiguredFields?: string[];
  featureFlags?: FeatureFlags;
  flags?: string[];
  fraudEnrolled?: boolean;
  homeAddress?: IAddress;
  iconURI?: string;
  /** FIXME: I think insightsViewerOf type is incorrect, or at least applied inconsistently in the code */
  insightsViewerOf?: IUserCostCenter[];
  integrationInfo?: TIntegrationInfo;
  isFronteggLocked?: boolean;
  /**
   * This flag is connected to the kill-switch-decommissioned-org feature flag, and
   * essentially acts as a cache so we don't have to query LaunchDarkly about every
   * org for every multi-entity login/session.
   */
  loginDecommissioned?: boolean;
  /**
   * This indicates whether user can login to the Center and get an access token.
   * Because this also has downstream effects around ordering of cards, it should
   * not to be confused with the loginDecommissioned property that works similarly
   * for decommissioned orgs but without the additional side effects.
   */
  loginRestricted?: boolean;
  office?: string;
  permissions?: Permission[];
  phone?: string;
  pushDeviceTokens?: IDeviceToken;
  reimbursementPolicy?: UserReimbursementPolicies;
  sanctionCaseNumber?: string[];
  sanctionStatus?: TSanctionStatus;
  title?: string;
  tmcCostCenterID?: string;
  toggles?: string[];
  travelArrangerOf?: IUserReference[];
  travelArrangerOfInfo?: ITravelArrangerOfInfo;
  travelPolicies?: string[];
  undeliverableReason?: string;
  userScreenedTimestamp?: string;
};

export type IUser = {
  cards: string[] | { ID: string }[];
  data?: any;
  defaultApproverID?: string;
  defaultApproverName?: string;
  defaultCostCenterID?: string;
  defaultCostCenterName?: string;
  fullName?: string;
} & IUserBase;

export type IUserWithData = IUser & {
  key?: string;
  timeStamp?: string;
};

export type IUserEventData = {
  changes?: string[];
  costCentersDifference?: IEntityReference[];
  creatorID?: string;
  office?: string;
  spotnanaPersonaType?: string;
  syncDefaultApproverId?: string;
  tmcCostCenterID?: string;
  tmcDefaultApproverId?: string;
} & Partial<IUser>;

export type IUserExternal = {
  cards: { ID: string }[];
} & IUserBase;

export type IUserCard = {
  ID: string;
  cardReferenceID: string;
  description: string;
  deviceID: string;
  last4: string;
  programID: string;
  status: string;
  type: string; // debit/credit
};

export type TDwollaFundingSource = {
  accountName: string;
  accountType: string;
  bankName: string;
  id: string;
  isVerified: boolean;
  uses: "REIMBURSEMENTS" | null;
};

export type IDwollaInfo = {
  customerID: string;
  fundingSources: TDwollaFundingSource[];
};

export type IExternalKey = {
  [key: string]: any;
  externalID: string;
};

export type SpotnanaIntegrationInfo = {
  externalID: string;
  persona: "EMPLOYEE" | "GUEST";
  travelPolicies?: unknown;
};

export type TIntegrationInfo = { spotnana?: SpotnanaIntegrationInfo } & Record<
  string,
  IExternalKey
>;

export type ITMCIntegration = {
  // placeholder, in case we need to extend
} & IExternalKey;

export type IDwollaIntegration = {
  fundingSources: {
    accountName: string;
    accountType: string;
    bankName: string;
    id: string;
    isVerified: boolean;
    uses: "REIMBURSEMENTS" | null;
  }[];
} & IExternalKey;

// Type predicates
export const isDwollaIntegration = (
  integration: IExternalKey,
): integration is IDwollaIntegration => {
  return !!(integration as IDwollaIntegration).fundingSources;
};
