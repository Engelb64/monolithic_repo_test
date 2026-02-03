import type { ICardProgramInstance } from "@core/cards-sdk";
import type { IDwollaInfo, User } from "@core/common";

import type { ITravelManagementCompany } from "../travel/ITravelManagementCompany";
import type { IOrgPartners } from "./IOrgPartners";

export type IOrganization = {
  ID: string;
  cardPrograms: ICardProgramInstance[];
  createdOn: string;
  currencyCode: string;
  fiscalYearStartDate: string;
  kycAMLComplete: boolean;
  name: string;
  shippingAddress: User.IAddress;
  timeZone: string;
  chatbotConfig?: IChatbotConfig;
  creditStatements?: Record<
    string,
    {
      statementName: string;
      timeStamp: string;
    }
  >;
  dwollaInfo?: IDwollaInfo;
  email?: string;
  googleApiKey?: string;
  partnerFields?: IOrgPartners;
  programID?: string;
  sandbox?: boolean;
  stakeholderID?: string;
  status?: OrgStatus;
  travelPartners?: ITravelManagementCompany[];
  /** @deprecated to be replaced by partnerFields */
  travelPartnersIDs?: string[];
};

export enum OrgStatus {
  Onboarding = "onboarding",
  Active = "active",
  Archived = "archived",
}

export type OrgQueryParams = {
  limit?: number;
  returnOnlyIDs?: boolean;
  skip?: number;
  status?: string;
};

export type IChatbotConfig = {
  developerName: string;
  orgID: string;
  scrtURL: string;
  siteURL: string;
};
