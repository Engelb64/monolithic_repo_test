import type { ComdataSOAP } from "./ComdataSOAP";

export type IComdataAPI = {
  addCard(params: ComdataSOAP.IAddCardV03Input): Promise<ComdataSOAP.IAddCardV03Output>;
  cardInquiry(params: ComdataSOAP.IInquireCardV02Input): Promise<ComdataSOAP.IInquireCardV02Output>;
  cardListing(params: ComdataSOAP.ICardListingV02Input): Promise<ComdataSOAP.ICardListingV02Output>;
  customerIdListing(
    accountCodes: string[],
    customerIds: string[],
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustIdListingOutput>;
  customerProfileListing(
    customerId: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustomerProfileListingOutput>;
  getCardSecurityCode(
    input: ComdataSOAP.IInquireCardSecurityCodeInput,
  ): Promise<ComdataSOAP.IInquireCardSecurityCodeOutput>;
  intraday(
    startDate: string,
    startTime: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.IIntradayV02Output>;
  realTimeTransactionHistory(
    criteria: ComdataSOAP.IRealTimeTransactionHistoryCriteria,
    pageNbr?: number,
  ): Promise<ComdataSOAP.IRealTimeTransactionHistoryV03Output>;

  updateCard(params: ComdataSOAP.IUpdateCardV02Input): Promise<ComdataSOAP.IUpdateCardV02Output>;
};
