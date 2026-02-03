import type { User } from "@core/common";

import type { IComdataCustomerID } from ".";

export const CHECKING = "01";
export const SAVINGS = "11";

export type ICardProgram = {
  ID: string;
  active: boolean;
  bank: string;
  issueCards: boolean;
  name: string;
  startingNumbers: string;
  type: string;
};

export type IBankSetup = {
  infoEntered: boolean;
  pennyTransfersVerified: boolean;
  /** Last error received from processor during bank account setup. */
  error?: string;
  name?: string;
};

export type ICardProgramInstance = {
  ID: string;
  active: boolean;
  bankSetup: IBankSetup;
  issueCards: boolean;
  name: string;
  programID: string;
  bankAccountReferenceID?: string;
  comdataID?: IComdataCustomerID;
  defaultCardLimit?: string;
  defaultLimitProfile?: string;
  expirationYYMM?: string;
  isPrefunded?: boolean;
  masterFundingAccountReferenceID?: string;
  overwrittenAccFunding?: boolean;
  recurring?: IRecurringFunding;
  /** v2 only */
  shippingAddress?: User.IAddress;
  /** v2 only */
  stakeholderID?: string;
  type?: string;
};

export type IBankInfo = {
  accountNumber: string;
  description: string;
  name: string;
  routingNumber: string;
  type: string;
};

export type IRecurringFunding = {
  depositAmount: number;
  enabled: boolean;
  thresholdAmount: number;
};

export enum CardProgramType {
  debit = "debit",
  credit = "credit",
  /** TODO
  creditVirtual = "creditVirtual",
   */
  /** @deprecated? */
  mfa = "mfa",
}
