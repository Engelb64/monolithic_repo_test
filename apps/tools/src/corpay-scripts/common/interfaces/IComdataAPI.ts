import type * as ComdataSOAP from "./ComdataSOAP";
import type * as IMasterCardSOAP from "./IMasterCardSOAP";

export type IMasterCardAPI = {
  getMasterCard(
    input: IMasterCardSOAP.IGetMasterCardInput,
  ): Promise<IMasterCardSOAP.IGetMasterCardOutput>;
  updateMasterCard(
    input: IMasterCardSOAP.IUpdateMasterCardInput,
  ): Promise<IMasterCardSOAP.IUpdateMasterCardOutput>;
};

export type IComdataAPI = {
  addCard(params: ComdataSOAP.IAddCardV03Input): Promise<ComdataSOAP.IAddCardV03Output>;
  availableCreditInquiry(accountId: string): Promise<ComdataSOAP.IAvailableCreditInquiryOutput>;
  call(name: string, params: any);
  cardInquiry(params: ComdataSOAP.IInquireCardV02Input): Promise<ComdataSOAP.IInquireCardV02Output>;
  cardListing(params: ComdataSOAP.ICardListingV02Input): Promise<ComdataSOAP.ICardListingV02Output>;
  cardProfileLimitsInquiry(
    input: ComdataSOAP.IInquireCardProfileLimitsInput,
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput>;
  customerIdListing(
    accountCodes: string[],
    customerIds: string[],
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustIdListingOutput>;
  customerProfileListing(
    customerId: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustomerProfileListingOutput>;
  inquireCustomerProfileLimits(
    accountCode: string,
    customerID: string,
    profileID: string,
    product: number,
  ): Promise<ComdataSOAP.IInquireCustomerProfileLimitsOutput>;
  intraday(
    startDate: string,
    startTime: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.IIntradayV02Output>;
  realTimeTransactionHistory(
    criteria: ComdataSOAP.IRealTimeTransactionHistoryCriteria,
    pageNbr?: number,
  ): Promise<ComdataSOAP.IRealTimeTransactionHistoryV03Output>;
  recycleCardLimits(
    input: ComdataSOAP.IRecycleCardLimitsInput,
  ): Promise<ComdataSOAP.IRecycleCardLimitsOutput>;
  setCardDetails(
    accountCode: string,
    customerId: string,
    cardToken: string,
    cardDetails: any,
  ): Promise<ComdataSOAP.IUpdateCardV02Output>;
  setCardProfileLimits(
    input: ComdataSOAP.IUpdateCardProfileLimitsInput,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput>;
  updateCard(params: ComdataSOAP.IUpdateCardV02Input): Promise<ComdataSOAP.IUpdateCardV02Output>;
};
