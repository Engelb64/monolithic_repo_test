import moment from "moment-timezone";
import * as soap from "soap";

import { getCtx, type IContext } from "@core/common";

import type * as ComdataSOAP from "./interfaces/ComdataSOAP";
import type { IComdataAPI, IMasterCardAPI } from "./interfaces/IComdataAPI";
import type * as IMasterCardSOAP from "./interfaces/IMasterCardSOAP";

type IMasterCardSoapClient = {
  getMasterCard: (
    input: IMasterCardSOAP.IGetMasterCardInput,
    cb: (
      err: any,
      result: IMasterCardSOAP.IGetMasterCardOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  updateMasterCard: (
    input: IMasterCardSOAP.IUpdateMasterCardInput,
    cb: (
      err: any,
      result: IMasterCardSOAP.IUpdateMasterCardOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
};

type IComdataSoapClient = {
  addCardV03: (
    input: ComdataSOAP.IAddCardV03Input,
    cb: (
      err: any,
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
      err: any,
      result: ComdataSOAP.IAvailableCreditInquiryOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
  cardListingV02: (
    input: ComdataSOAP.ICardListingV02Input,
    cb: (
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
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
      err: any,
      result: ComdataSOAP.IUpdateCustomerProfileLimitsOutput,
      raw: string,
      soapHeader: Record<string, any>,
    ) => any,
    options?: any,
    extraHeaders?: any,
  ) => void;
};

export class MasterCardAPI implements IMasterCardAPI {
  private client: IMasterCardSoapClient | undefined;
  private env: string;
  private logSOAP: boolean;
  private ctx: IContext;

  public constructor(env: string, logSOAP?: boolean) {
    this.env = env;
    this.ctx = getCtx();
    this.logSOAP = !!logSOAP;
  }

  private async getSoapClient(): Promise<IMasterCardSoapClient> {
    if (!this.client) {
      if (!this.ctx.queryConfig) throw new Error("Missing queryConfig");
      const config = await this.ctx.queryConfig("comdata-config");
      const client: any = await this.createClient(
        config.masterCardUrl,
        config.masterCardCredentials.userId,
        config.masterCardCredentials.password,
      );
      this.client = client as IMasterCardSoapClient;
    }

    return this.client;
  }

  private createClient(url: string, userID: string, password: string): Promise<soap.Client> {
    return new Promise<soap.Client>((resolve, reject) => {
      soap.createClient(url, { ignoreBaseNameSpaces: false }, (err, client) => {
        if (err) return reject(err);

        const sec: soap.ISecurity = new soap.WSSecurity(userID, password, { hasTimeStamp: false });

        client.setSecurity(sec);

        if (this.logSOAP) {
          client.on("request", (data) => {
            console.log("soap request", data);
          });
          client.on("response", (data) => {
            console.log("soap response", data);
          });
        }

        resolve(client);
      });
    });
  }

  public getMasterCard(
    input: IMasterCardSOAP.IGetMasterCardInput,
  ): Promise<IMasterCardSOAP.IGetMasterCardOutput> {
    return new Promise<IMasterCardSOAP.IGetMasterCardOutput>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client.getMasterCard(input, (err, data) => {
        if (err) reject(err);
        else resolve(data);
      });
    });
  }

  public updateMasterCard(
    input: IMasterCardSOAP.IUpdateMasterCardInput,
  ): Promise<IMasterCardSOAP.IUpdateMasterCardOutput> {
    return new Promise<IMasterCardSOAP.IUpdateMasterCardOutput>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client.updateMasterCard(input, (err, data) => {
        if (err) reject(err);
        else resolve(data);
      });
    });
  }
}

export class ComdataAPI implements IComdataAPI {
  private static MaxRows = 500;
  private env: string;
  private logSOAP: boolean | undefined;
  private ctx: IContext;

  public constructor(env: string, logSOAP?: boolean) {
    this.env = env;
    this.ctx = getCtx();
    if (logSOAP) this.logSOAP = logSOAP;
  }

  recycleCardLimits(
    input: ComdataSOAP.IRecycleCardLimitsInput,
  ): Promise<ComdataSOAP.IRecycleCardLimitsOutput> {
    return new Promise(async (resolve, reject) => {
      this.getSoapClient()
        .then((client) => {
          client.recycleCardLimits(input, (err, data) => (err ? reject(err) : resolve(data)));
        })
        .catch((ex) => reject(ex));
    });
  }

  private client: IComdataSoapClient | undefined;

  private async getSoapClient(): Promise<IComdataSoapClient> {
    if (!this.client) {
      if (!this.ctx.queryConfig) throw new Error("Missing comdata-config");
      const config = await this.ctx.queryConfig("comdata-config");
      const client: any = await this.createClient(
        config.wsdlUrl,
        config.comdataCredentials.userId,
        config.comdataCredentials.password,
      );
      this.client = client as IComdataSoapClient;
    }

    return this.client;
  }

  private createClient(url: string, userID: string, password: string): Promise<soap.Client> {
    return new Promise<soap.Client>((resolve, reject) => {
      soap.createClient(url, { ignoreBaseNameSpaces: false }, (err, client) => {
        if (err) return reject(err);

        const sec: soap.ISecurity = new soap.WSSecurity(userID, password, {
          hasTimeStamp: false,
          hasNonce: true,
        });

        client.setSecurity(sec);

        if (this.logSOAP) {
          client.on("request", (data) => {
            console.log("soap request", data);
          });
          client.on("response", (data) => {
            console.log("soap response", data);
          });
        }

        resolve(client);
      });
    });
  }

  public addCard(params: ComdataSOAP.IAddCardV03Input): Promise<ComdataSOAP.IAddCardV03Output> {
    return new Promise<ComdataSOAP.IAddCardV03Output>(async (resolve, reject) => {
      const client = await this.getSoapClient();

      client.addCardV03(params, (err, data) =>
        err ? reject(ComdataAPI.getError(err)) : resolve(data),
      );
    });
  }

  public async cardInquiry(
    params: ComdataSOAP.IInquireCardV02Input,
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    return new Promise<ComdataSOAP.IInquireCardV02Output>(async (resolve, reject) => {
      const client = await this.getSoapClient();

      client.inquireCardV02(params, (err, data) =>
        err ? reject(ComdataAPI.getError(err)) : resolve(data),
      );
    });
  }

  public async cardListing(
    params: ComdataSOAP.ICardListingV02Input,
  ): Promise<ComdataSOAP.ICardListingV02Output> {
    return new Promise<ComdataSOAP.ICardListingV02Output>(async (resolve, reject) => {
      params.maskCardFlag = "Y";
      params.maxRows = 500;
      const client = await this.getSoapClient();

      client.cardListingV02(params, (err, data) => {
        if (err) {
          reject(ComdataAPI.getError(err));
        } else {
          resolve(data);
        }
      });
    });
  }

  public customerIdListing(
    accountCodes: string[],
    customerIds: string[],
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustIdListingOutput> {
    return new Promise<ComdataSOAP.ICustIdListingOutput>(async (resolve, reject) => {
      try {
        const input: ComdataSOAP.ICustIdListingInput = {
          maxRows: ComdataAPI.MaxRows,
          accountCodes: { accountCode: accountCodes || [] },
          customerIds: { customerId: customerIds || [] },
          pageNbr,
        };

        const client = await this.getSoapClient();

        client.custIdListing(input, (err, data) =>
          err ? reject(ComdataAPI.getError(err)) : resolve(data),
        );
      } catch (e) {
        reject(e);
      }
    });
  }

  public call(name: string, params: any) {
    return new Promise<any>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client[name](params, (err, data) => (err ? reject(err) : resolve(data)));
    });
  }

  public inquireCustomerProfileLimits(
    accountCode: string,
    customerID: string,
    profileID: string,
    product: number,
  ): Promise<ComdataSOAP.IInquireCustomerProfileLimitsOutput> {
    return new Promise<ComdataSOAP.IInquireCustomerProfileLimitsOutput>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      const params: ComdataSOAP.IInquireCustomerProfileLimitsInput = {
        requestUtil: {
          accountCode,
          customerId: customerID,
          profileID,
          productCode: product,
        },
      };
      client.inquireCustomerProfileLimits(params, (err, data) =>
        err ? reject(err) : resolve(data),
      );
    });
  }

  public customerProfileListing(
    customerId: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustomerProfileListingOutput> {
    return new Promise<ComdataSOAP.ICustomerProfileListingOutput>(async (resolve, reject) => {
      try {
        const input: ComdataSOAP.ICustomerProfileListingInput = {
          customerId,
          maxRows: ComdataAPI.MaxRows,
          pageNbr,
        };

        const client = await this.getSoapClient();

        client.customerProfileListing(input, (err, data) =>
          err ? reject(ComdataAPI.getError(err)) : resolve(data),
        );
      } catch (e) {
        reject(e);
      }
    });
  }

  public availableCreditInquiry(
    accountId: string,
  ): Promise<ComdataSOAP.IAvailableCreditInquiryOutput> {
    return new Promise<ComdataSOAP.IAvailableCreditInquiryOutput>(async (resolve, reject) => {
      try {
        const input: ComdataSOAP.IAvailableCreditInquiryInput = {
          accountCodes: {
            accountCode: [accountId],
          },
          activeAccountsOnly: false,
        };

        const client = await this.getSoapClient();

        client.availableCreditInquiry(input, (err, data) =>
          err ? reject(ComdataAPI.getError(err)) : resolve(data),
        );
      } catch (e) {
        reject(e);
      }
    });
  }

  public intraday(
    startDate: string,
    startTime: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.IIntradayV02Output> {
    return new Promise<any>(async (resolve, reject) => {
      try {
        const input: ComdataSOAP.IIntradayV02Input = {
          maxRows: ComdataAPI.MaxRows,
          pageNbr,
          maskCardFlag: "Y",
        };

        if (startDate) {
          input.startDate = startDate;
          if (startTime) {
            input.startTime = startTime;
          }
        }

        const client = await this.getSoapClient();
        client.intradayV02(input, (err, data) =>
          err ? reject(ComdataAPI.getError(err)) : resolve(data),
        );
      } catch (e) {
        reject(e);
      }
    });
  }

  public realTimeTransactionHistory(
    criteria: ComdataSOAP.IRealTimeTransactionHistoryCriteria,
    pageNbr?: number,
  ): Promise<ComdataSOAP.IRealTimeTransactionHistoryV03Output> {
    return new Promise<ComdataSOAP.IRealTimeTransactionHistoryV03Output>(
      async (resolve, reject) => {
        try {
          const args: ComdataSOAP.IRealTimeTransactionHistoryV03Input = {
            // @ts-expect-error TS2322
            criteria: null,
            pageNbr: pageNbr || 1,
          };

          const customerIdArray = criteria.customerIds || [];
          delete criteria.customerIds;

          const customerIds: ComdataSOAP.ICustomerIds = { customerId: customerIdArray };

          args.criteria = { ...criteria, customerIds };

          const client = await this.getSoapClient();
          client.realTimeTransactionHistoryV03(args, (err, data) => {
            if (!err) {
              return resolve(data);
            }
            const error = ComdataAPI.getError(err);
            if (error.messageCode == "99905") {
              const output: ComdataSOAP.IRealTimeTransactionHistoryV03Output = {
                pageCount: 0,
                pageNbr: 1,
                recordCount: 0,
                // @ts-expect-error TS2322
                records: null,
                responseCode: "0",
                responseDescription: error.message,
              };

              return resolve(output);
            }
            return reject(error);
          });
        } catch (e) {
          reject(e);
        }
      },
    );
  }

  public cardProfileLimitsInquiry(
    input: ComdataSOAP.IInquireCardProfileLimitsInput,
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput> {
    return new Promise<ComdataSOAP.IInquireCardProfileLimitsOutput>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client.inquireCardProfileLimits(input, (err, data) => (err ? reject(err) : resolve(data)));
    });
  }

  public setCardProfileLimits(
    input: ComdataSOAP.IUpdateCardProfileLimitsInput,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput> {
    return new Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client.updateCardProfileLimits(input, (err, data) => (err ? reject(err) : resolve(data)));
    });
  }

  public setCardDetails(
    accountCode: string,
    customerId: string,
    cardToken: string,
    cardDetails: ComdataSOAP.ICardDetails,
  ): Promise<ComdataSOAP.IUpdateCardV02Output> {
    cardDetails.accountCode = accountCode;
    cardDetails.customerId = customerId;

    const input: ComdataSOAP.IUpdateCardV02Input = {
      cardIdentifierType: "T",
      cardIdentifier: cardToken,
      maskCardFlag: "Y",
      cardDetails,
    };

    return new Promise<ComdataSOAP.IUpdateCardV02Output>(async (resolve, reject) => {
      const client = await this.getSoapClient();
      client.updateCardV02(input, (err, data) => (err ? reject(err) : resolve(data)));
    });
  }

  private static getError(err: any): ComdataSOAP.IBusinessException {
    if (err) {
      const { response, root } = err;
      if (response) {
        const body = root.Envelope.Body;
        if (body) {
          const fault = body.Fault;
          if (fault) {
            const exception: ComdataSOAP.IBusinessException = fault.detail.BusinessException;
            if (exception) {
              return exception;
            } else {
              const error: ComdataSOAP.IBusinessException = {
                messageCode: fault.faultcode,
                message: fault.faultstring,
              };

              return error;
            }
          }
        }
      }

      console.log("Double Crap!", err);
      throw err;
    }

    // @ts-expect-error TS2322
    return null;
  }

  updateCard(params: ComdataSOAP.IUpdateCardV02Input): Promise<ComdataSOAP.IUpdateCardV02Output> {
    // @ts-expect-error TS2322
    return undefined;
  }

  public static getISODateString(date?: string, time?: string): string | null {
    if (date) {
      const chicago = moment.tz(`${date} ${time}`, "US/Central");
      const isoString = chicago.toISOString();

      return isoString;
    }

    return null;
  }
}
