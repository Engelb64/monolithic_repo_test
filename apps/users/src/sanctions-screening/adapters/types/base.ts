import type { IUserWithData } from "@core/common";

export type SanctionValidationApplicantDetails = {
  addresses: {
    address: {
      addressLine1: string;
      city: string;
      countryCode: string;
      regionAreaCode: string;
      zipCode: string;
    };
    addressType: "CURRENT";
  }[];
  applicationSubmitter: boolean;
  customerType: string;
  identities: {
    identityType: string;
    identityValue: string;
  }[];
  name: {
    firstName: string;
    lastName: string;
    middleName: string;
  };
  phones: {
    number: string;
    phoneType: string;
  }[];
  additionalInformation?: {
    informationText: string;
    informationType: string;
  }[];
};

export type SanctionsConfig = {
  applicationName: string;
  clientIdentifier: string;
  cpliUnitName: string;
  cpliUnitSubGroupName: string;
  groupIdentifier: string;
  predefinedSearchName: string;
  recordAssignType: string;
  reportGenerationIndicator: string;
  roles: string[];
  userIdentifier: string;
};

export type SanctionCheckResponse = {
  description?: string | null;
  results?: {
    checkTypeFilter: string;
    details: {
      caseNumber: string;
      caseStatus: string;
      matchCount: string;
      accountId?: string;
      caseStatusMessage?: string;
      errorCode?: string;
      errorMessage?: string;
    }[];
    errorCode: string | null;
    errorMessage: string | null;
    status: string;
  }[];
  status?: string;
};

export type UserSanctionStatus = Pick<IUserWithData, "ID" | "sanctionStatus">;
