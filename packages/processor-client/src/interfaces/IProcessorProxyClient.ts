import type { CardStatus, ICard, ICardProgramInstance } from "@core/cards-sdk";
import type { IAddress, IContext, IUser } from "@core/common";

import type { ComdataSOAP } from "./ComdataSOAP";
import type { IAccountBalance } from "./IAccountBalance";
import type { ICardRequest } from "./ICardRequest";
import type { IMFACardTransactionHistory } from "./ICardTransactionHistory";
import type { IGetCardProfileResponse } from "./IGetCardProfileResponse";
import type { IGetMultiCardTransactionsHistory } from "./IGetMultiCardTransactionsHistory";
import type { IGetVirtualCardProfileResponse } from "./IGetVirtualCardProfileResponse";

export type GetCardListingInput = {
  accountCode: string;
  customerId: string;
  maskCardFlag: ComdataSOAP.MaskCardFlag;
  maxRows?: number;
  pageNumber?: number;
  status?: string;
};

export type GetVirtualCardInfoInput = {
  accountCode: string;
  cardToken: string;
  customerID: string;
};

export type OrderReplacementCardInput = {
  cardRequest: ICardRequest;
  ctx: IContext;
  existingCardReferenceID: string;
  reissueType: number;
  userID: string;
};

export type UpdateCardProfileInput = {
  cardFormat: "physical" | "virtual" | undefined;
  profile: IUser;
  referenceID: string;
  stakeholderID: string | null;
};

export type UpdateCardProfileShippingAddressInput = {
  referenceID: string;
  shippingAddress: IAddress;
  stakeholderID: string;
};

export type VerifyBankAccountInput = {
  amount1: number;
  amount2: number;
  bankAccountReferenceID: string;
  referenceID: string;
};

export type IProcessorProxyClient = {
  activate(referenceID: string, ctx: IContext): Promise<{ ResponseCode: string }>;

  cardProfileLimitInquiry(
    ctx: IContext,
    referenceID: string,
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput>;

  // not used by cards service
  getCardBalance(ctx: IContext, cardOrProgram: ICard | ICardProgramInstance): Promise<number>;

  getCardListing(
    ctx: IContext,
    input: GetCardListingInput,
  ): Promise<ComdataSOAP.ICardListingV02Output>;

  getCardProgramBalance(ctx: IContext): Promise<IAccountBalance>;

  getCardSecurityCode(
    ctx: IContext,
    employeeNumber: string,
    cardExpiration: string,
  ): Promise<ComdataSOAP.IInquireCardSecurityCodeOutput>;

  getCardSpent(
    ctx: IContext,
    referenceID: string,
    programID: string,
  ): Promise<{ limit: number; spent: number }>;

  getCardStatus(referenceID: string, ctx: IContext): Promise<CardStatus>;

  getCardVehicleNumber(
    ctx: IContext,
    input: {
      accountCode: string;
      customerID: string;
      referenceID: string;
    },
  ): Promise<string>;

  getCardholderProfileWithReferenceID(
    ctx: IContext,
    referenceID: string,
  ): Promise<IGetCardProfileResponse>;

  getCustomerIdListing(
    ctx: IContext,
    accountCodes: string[],
    customerIds: string[],
  ): Promise<ComdataSOAP.ICustIdListingOutput | null>;

  getProductAvailableFlag(ctx: IContext, employeeNumber: string): Promise<string | undefined>;

  getRawProfileWithID(
    ctx: IContext,
    id: string,
    idType: "T" | "E",
  ): Promise<ComdataSOAP.IInquireCardV02Output>;

  // not used by cards service
  getTransactionsMultiAccounts(
    ctx: IContext,
    cardProgram: ICardProgramInstance,
    options: IGetMultiCardTransactionsHistory,
  ): Promise<IMFACardTransactionHistory>;

  // not used by cards service
  getVirtualCardInfo(
    ctx: IContext,
    input: GetVirtualCardInfoInput,
  ): Promise<IGetVirtualCardProfileResponse>;

  orderNewSupplementaryCard(
    cardRequest: ICardRequest,
    ctx: IContext,
  ): Promise<ComdataSOAP.IAddCardV02Output>;

  orderReplacementCard(
    ctx: IContext,
    input: OrderReplacementCardInput,
  ): Promise<ComdataSOAP.IAddCardV02Output>;

  setCardLimit(
    referenceID: string,
    ctx: IContext,
    profileLimits: ComdataSOAP.IProfileLimits,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput>;

  setCardStatus(referenceID: string, status: CardStatus, ctx: IContext): Promise<CardStatus>;

  unenrollCard(ctx: IContext, referenceID: string): Promise<void>;

  updateCard(
    ctx: IContext,
    referenceID: string,
    input: ComdataSOAP.IUpdateCardV02PartialInput,
  ): Promise<ComdataSOAP.IUpdateCardV02Output>;

  updateCardProfile(ctx: IContext, input: UpdateCardProfileInput): Promise<void>;

  updateCardProfileShippingAddress(
    ctx: IContext,
    input: UpdateCardProfileShippingAddressInput,
  ): Promise<void>;
};
