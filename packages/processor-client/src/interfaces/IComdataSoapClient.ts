import type { Client } from "soap";

import type { ComdataSOAP } from "./ComdataSOAP";

export type IComdataSoapClient = {
  addCardV03: (
    input: ComdataSOAP.IAddCardV03Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.IAddCardV03Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  availableCreditInquiry: (
    input: ComdataSOAP.IAvailableCreditInquiryInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IAvailableCreditInquiryOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  //	proprietaryIntraday: (input: IProprietaryIntradayInput, cb: (err: unknown, result: IProprietaryIntradayOutput, raw: string, soapHeader: { [k: string]: any; }) => any, options?: any, extraHeaders?: any) => void;
  cardListingV02: (
    input: ComdataSOAP.ICardListingV02Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.ICardListingV02Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  custIdListing: (
    input: ComdataSOAP.ICustIdListingInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.ICustIdListingOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  customerProfileListing: (
    input: ComdataSOAP.ICustomerProfileListingInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.ICustomerProfileListingOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  inquireCardProfileLimits: (
    input: ComdataSOAP.IInquireCardProfileLimitsInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IInquireCardProfileLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  inquireCardSecurityCode: (
    input: ComdataSOAP.IInquireCardSecurityCodeInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IInquireCardSecurityCodeOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  inquireCardV02: (
    input: ComdataSOAP.IInquireCardV02Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.IInquireCardV02Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  inquireCustomerProfileLimits: (
    input: ComdataSOAP.IInquireCustomerProfileLimitsInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IInquireCustomerProfileLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  intradayV02: (
    input: ComdataSOAP.IIntradayV02Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.IIntradayV02Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  oneTimePurchaseOverride: (
    input: ComdataSOAP.IOneTimePurchaseOverrideInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IOneTimePurchaseOverrideOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  realTimeTransactionHistoryV03: (
    input: ComdataSOAP.IRealTimeTransactionHistoryV03Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.IRealTimeTransactionHistoryV03Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  recycleCardLimits: (
    input: ComdataSOAP.IRecycleCardLimitsInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IRecycleCardLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  updateCardProfileLimits: (
    input: ComdataSOAP.IUpdateCardProfileLimitsInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IUpdateCardProfileLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  updateCardV02: (
    input: ComdataSOAP.IUpdateCardV02Input,
    cb: (
      err: unknown,
      result: ComdataSOAP.IUpdateCardV02Output,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  updateCustomerProfileLimits: (
    input: ComdataSOAP.IUpdateCustomerProfileLimitsInput,
    cb: (
      err: unknown,
      result: ComdataSOAP.IUpdateCustomerProfileLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
} & Client;
