import type { ITravelArrangerScope, IUser, IUserEventData } from "@core/common";

import {
  type Announcement,
  type AuthConfig,
  type BookerInfoRoleEnum,
  type CardCompanyEnum,
  type Connector,
  type CreditCardAccessAccessTypeEnum,
  type EmergencyContactInfo,
  type Office,
  type OrganizationAgencyId,
  type OrganizationId,
  type PaymentInfoApplicableToEnum,
  type PhoneNumber,
  type PostalAddress,
  type RewardsProgram,
  type RoleInfo,
  type SupportConfig,
  type TmcDefaultConfiguration,
  type UserOrgId,
} from "./swaggerTypes";

/**
 * Organization details request.
 */
export type GetOrganizationRequest = {
  organizationId: OrganizationId;
};

export type GetUserRequest = {
  includeInactive: boolean;
  userOrgId: UserOrgId;
};

export type UpdateRolesRequest = {
  userOrgId: UserOrgId;
  assignRoles?: RoleInfo[];
  deleteRoles?: RoleInfo[];
};
/**
 * Organization details response.
 */
export type OrganizationResponse = {
  organizationNode: {
    organization: Organization;
    costCenters?: string[];
    departments?: string[];
    designations?: string[];
    grades?: string[];
    legalEntityNode?: LegalEntityNode;
    legalEntityNodes?: LegalEntityNode[];
  };
};

export type Organization = {
  id: {
    id: string;
  };
  name: string;
  announcements?: Announcement[];
  authConfig?: AuthConfig;
  bccEmailAddresses?: string[];
  billingCurrency?: string;
  ccEmailAddresses?: string[];
  clientAuthConfig?: ClientAuthConfig;
  companyLogo?: CompanyLogo;
  companyRoles?: string[];
  connectors?: Connector[];
  contractedBy?: {
    id: string;
  };
  costCenters?: string[];
  departments?: string[];
  emailDomains?: string[];
  emergencyContactInfo?: EmergencyContactInfo;
  emergencyContactInfos?: EmergencyContactInfo[];
  employeeCount?: number;
  isActive?: boolean;
  isSelfSignUpEnabled?: boolean;
  organizationAgencyId?: OrganizationAgencyId;
  phoneNumbers?: PhoneNumber[];
  postalAddress?: PostalAddress;
  redirectUrl?: string;
  rewardsProgram?: RewardsProgram;
  supportConfig?: SupportConfig;
  tmcDefaultConfiguration?: TmcDefaultConfiguration;
};

export type LegalEntityNode = {
  legalEntity?: LegalEntity;
  offices?: Office[];
};

export type CompanyLogo = {
  data: string[];
  dimensions: {
    height: number;
    width: number;
  };
  url: string;
};

export type ClientAuthConfig = {
  authProviders: [
    {
      authProviderType: string;
      metadata: {
        azure: {
          id: string;
        };
      };
    },
  ];
};

export type LegalEntity = {
  id: string;
  address?: PostalAddress;
  billingCurrency?: string;
  dba?: string;
  ein?: string;
  employeeCount?: number;
  name?: string;
  offices?: string[];
  phoneNumbers?: PhoneNumber[];
};

export type LegalEntitiesResponse = {
  elements: LegalEntity[];
  length: number;
};

export type OrganizationCreate = {
  billingCurrency?: string;
  companyRoles?: string[];
  emailDomains?: string[];
  emergencyContactInfos?: EmergencyContactInfo[] | undefined;
  employeeCount?: number;
  name?: string;
  phoneNumbers?: PhoneNumber[];
};

export type CreateOrganizationResponse = {
  organizationId: {
    id: string;
  };
};

export type LegalEntityCreate = {
  legalEntity: LegalEntityInput;
  organizationId: {
    id: string;
  };
};

export type LegalEntityInput = {
  address?: PostalAddress;
  billingCurrency?: string;
  ein?: string;
  employeeCount?: number;
  name?: string;
  phoneNumbers?: PhoneNumber[];
};

export type CreateResponse = {
  id: string;
};

export type SpotnanaProcessOrgResponse = {
  data: {
    partnerFields: {
      spotnana: {
        legalEntityID: string;
        officeID: string;
        orgID: string;
        name?: string;
        spotnanaData?: any;
      };
    };
  };
  employeeCount: number;
  tmcOrgId: string;
};

export type CreateUserResponse = {
  ID: string;
};

export type UpdateUserResponse = {
  [key: string]: unknown;
  ID: string;
};

export type LoyaltyProgramsOption = {
  ID: string;
  name: string;
};

export type SyncTravelArrangersForCostCenterData = {
  costCenterIDs: string[];
  orgID: string;
  users: SyncTravelArrangersForCostCenterUsers;
};

export type SyncTravelArrangersForCostCenterUsers = {
  current: string[];
  remove?: string[];
};

export type SyncTravelArrangersCompanyScope = {
  spotnanaUserID: string;
  userData: IUserEventData;
};

export type CostCentersChangedUsers = {
  current: string[];
  remove?: string[];
};

export type SyncTravelArrangersCostCentersScope = {
  costCenterIDs: string[];
  currentUser?: Partial<IUser>;
  users?: CostCentersChangedUsers;
};

export type SyncTravelArrangers = {
  scope: ITravelArrangerScope[];
  company?: SyncTravelArrangersCompanyScope;
  costCenters?: SyncTravelArrangersCostCentersScope;
};

export enum SyncTravelArrangersRolesEventENUM {
  UserCreated = "USER_CREATED",
  UserUpdated = "USER_UPDATED",
  CostCenterUpdated = "COST_CENTER_UPDATED",
}

export enum SyncTravelArrangersRolesUserTypeENUM {
  TravelArranger = "TRAVEL_ARRANGER",
  GuestTraveler = "GUEST_TRAVELER",
}

export type SyncTravelArrangersRolesUpdateUserData = {
  centerUserID: string;
  ignoreTAUpdate: boolean;
};

export type SyncTravelArrangersRolesCreateUserData = {
  spotnanaUserID: string;
} & SyncTravelArrangersRolesUpdateUserData;

export type SyncTravelArrangersRolesCostCenterUpdatedData = {
  affectedUsersIDs: {
    currentCostCentersUsersIDs: string[];
    deletedCostCentersUsersIDs: string[];
  };
  costCenterID: string;
};

export type SyncTravelArrangersRolesByUsersCenterIDs = {
  event: SyncTravelArrangersRolesEventENUM;
  costCenterUpdateData?: SyncTravelArrangersRolesCostCenterUpdatedData;
  createUserData?: SyncTravelArrangersRolesCreateUserData;
  updateUserData?: SyncTravelArrangersRolesUpdateUserData;
};

export type HttpOptions = {
  headers?: Record<string, string>;
  queryParams?: Record<string | number, any>;
  skipAuthorization?: boolean;
};

/**
 * PNRs can have multiple and sometimes slightly different records for each possible booker.
 * This represents a consolidated/normalized version of one unique person in that list so they
 * can be matched against our own user/card data.
 */
export type TNormalizedBookerInfo = {
  email: string;
  names: string[];
  role?: BookerInfoRoleEnum;
};

/**
 * This is a variation of Spotnana's `Name` type but with all properties required (converted
 * to blank strings instead of undefined), and suffix as a string instead of an enum
 */
export type TTravelerName = {
  family1: string;
  family2: string;
  given: string;
  middle: string;
  preferred: string;
  suffix: string;
};

/**
 * PNRs can have multiple and sometimes slightly different records for each possible traveler.
 * This represents a consolidated/normalized version of one unique person in that list so they
 * can be matched against our own user list and L2 traveler data.
 */
export type TNormalizedTravelerInfo = {
  email: string;
  names: TTravelerName[];
};

/**
 * PNRs can have multiple and sometimes slightly different records for each possible payment info.
 * This represents a consolidated/normalized version of one unique payment method in that list so
 * it can be matched against our own user/card data to identify the true spender for a booking.
 */
export type TNormalizedPaymentInfos = {
  accessTypes: CreditCardAccessAccessTypeEnum[];
  addressLines: string[];
  applicableTo: PaymentInfoApplicableToEnum[];
  company: CardCompanyEnum | undefined;
  expirationYYMM: string;
  labels: string[];
  last4: string;
  names: string[];
};
