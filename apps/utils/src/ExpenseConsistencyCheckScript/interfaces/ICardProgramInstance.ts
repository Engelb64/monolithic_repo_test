export type IComdataCustomerID = {
  accountCode: string;
  customerID: string;
};

export type IBankSetup = {
  error: string; //Last error received from processor during bank account setup.
  infoEntered: boolean;
  pennyTransfersVerified: boolean;
  name?: string;
};

export type IRecurringFunding = {
  depositAmount: number;
  enabled: boolean;
  thresholdAmount: number;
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
  masterFundingAccountReferenceID?: string;
  recurring?: IRecurringFunding;
};
