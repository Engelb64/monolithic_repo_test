import type { IAddress } from "@core/common";

import type { ICardProgramInstance } from "./ICardProgramInstance";

export type IOrganization = {
  ID: string;
  cardPrograms: ICardProgramInstance[];
  createdOn: string;
  currencyCode: string;
  email: string;
  kycAMLComplete: boolean;
  name: string;
  programID: string;
  shippingAddress: IAddress;
  stakeholderID: string;
  timeZone: string;
  fiscalYearStartDate?: string;
};
