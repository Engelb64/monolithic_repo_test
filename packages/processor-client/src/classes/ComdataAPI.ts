import _ from "lodash";
import momentTZ from "moment-timezone";

import type { IContext } from "@core/common";

import type { ComdataSOAP } from "../interfaces/ComdataSOAP";
import type { IComdataAPI } from "../interfaces/IComdataAPI";
import type { IComdataSoapClient } from "../interfaces/IComdataSoapClient";
import { CreditAPIBase, type IBusinessException } from "./CreditAPIBase";

export class ComdataAPI extends CreditAPIBase implements IComdataAPI {
  protected maxRows = 5000;

  public constructor(ctx: IContext) {
    super(ctx, "comdata");
  }

  public async makeSOAPRequest(methodName: string, params: any): Promise<any> {
    const client = await this.createClient<IComdataSoapClient>();
    return super.forwardSOAPRequest(client, methodName, params);
  }

  private async callComdata<T>(apiName: string, input: any): Promise<any> {
    const logBody = _.clone(input);
    if (_.isString(this.ctx["sensitiveField"])) {
      logBody[this.ctx["sensitiveField"]] = "****";
    }
    this.ctx.logger.info(`Calling Comdata for ${apiName}`, logBody);

    try {
      return (await this.makeSOAPRequest(apiName, input)) as Promise<T>;
    } catch (ex) {
      // @ts-expect-error these parameters don't match signatures
      const statusCode = CreditAPIBase.GetHttpStatusCode(ex);
      // @ts-expect-error these parameters don't match signatures
      ex.statusCode = statusCode;

      if (statusCode >= 500) {
        this.ctx.logger.error("soap error", this.maskErrorCredentials(ex));
      }

      // 404 is not always an error - let the caller decide
      if (statusCode == 404) {
        let result: any = null;
        if (input.pageNbr) {
          this.ctx.logger.info(`Mapping 404 on ${apiName} to empty paged response`);
          // If it's not found and it's a paged request then return an empty paged response
          result = {
            pageCount: 0,
            pageNbr: 1,
            recordCount: 0,
            records: null,
            responseCode: "0",
            responseDescription: null,
          };
        }
        return result;
      } else {
        this.ctx.logger.warn(
          // @ts-expect-error these parameters don't match signatures
          `Comdata call ${apiName} returned with ${statusCode} (${ex.messageCode})`,
        );
        throw ex;
      }
    }
  }

  public async addCard(
    params: ComdataSOAP.IAddCardV03Input,
  ): Promise<ComdataSOAP.IAddCardV03Output> {
    try {
      const input: ComdataSOAP.IAddCardV03Input = params;
      return await this.callComdata("addCardV03", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async addCardV02(
    params: ComdataSOAP.IAddCardV02Input,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    try {
      const input: ComdataSOAP.IAddCardV02Input = params;
      return await this.callComdata("addCardV02", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async availableCreditInquiry(
    accountCode: string,
  ): Promise<ComdataSOAP.IAvailableCreditInquiryOutput> {
    try {
      const input: ComdataSOAP.IAvailableCreditInquiryInput = {
        accountCodes: {
          accountCode: [accountCode],
        },
        activeAccountsOnly: true,
      };

      return await this.callComdata("availableCreditInquiry", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async cardInquiry(
    params: ComdataSOAP.IInquireCardV02Input,
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    try {
      params.maskCardFlag = "Y";
      const input: ComdataSOAP.IInquireCardV02Input = params;
      return await this.callComdata("inquireCardV02", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async cardListing(
    params: ComdataSOAP.ICardListingV02Input,
  ): Promise<ComdataSOAP.ICardListingV02Output> {
    try {
      params.maxRows = params.maxRows ?? this.maxRows;

      return await this.callComdata("cardListingV02", params);
    } catch (err) {
      const error = this.getError(err);
      if (error.message === "Results of query contain no data") {
        // @ts-expect-error these parameters don't match signatures
        return null;
      }

      throw error;
    }
  }

  public async customerIdListing(
    accountCodes: string[],
    customerIds: string[],
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustIdListingOutput> {
    try {
      const input: ComdataSOAP.ICustIdListingInput = {
        maxRows: this.maxRows,
        accountCodes: { accountCode: accountCodes || [] },
        customerIds: { customerId: customerIds || [] },
        pageNbr,
      };

      return await this.callComdata("custIdListing", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async customerProfileListing(
    customerId: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.ICustomerProfileListingOutput> {
    try {
      const input: ComdataSOAP.ICustomerProfileListingInput = {
        customerId,
        maxRows: this.maxRows,
        pageNbr,
      };

      return await this.callComdata("customerProfileListing", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  // eslint-disable-next-line max-params
  public async cardProfileLimitInquiry(
    accountId: string,
    customerId: string,
    empNumCardNumValue: string,
    productCode = "10000",
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput> {
    try {
      const input: ComdataSOAP.IInquireCardProfileLimitsInput = {
        cardProfileLimitRequestUtil: {
          accountCode: accountId,
          customerId,
          productCode,
        },
        empNumCardNumFlag: "e",
        empNumCardNumValue,
      };

      return await this.callComdata("inquireCardProfileLimits", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async intraday(
    startDate: string,
    startTime: string,
    pageNbr: number,
  ): Promise<ComdataSOAP.IIntradayV02Output> {
    try {
      const input: ComdataSOAP.IIntradayV02Input = {
        maxRows: this.maxRows,
        pageNbr,
        maskCardFlag: "Y",
      };

      if (startDate) {
        input.startDate = startDate;
        if (startTime) {
          input.startTime = startTime;
        }
      }

      return await this.callComdata("intradayV02", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async realTimeTransactionHistory(
    criteria: ComdataSOAP.IRealTimeTransactionHistoryCriteria,
    pageNbr?: number,
  ): Promise<ComdataSOAP.IRealTimeTransactionHistoryV03Output> {
    try {
      const args: ComdataSOAP.IRealTimeTransactionHistoryV03Input = {
        // @ts-expect-error these parameters don't match signatures
        criteria: null,
        pageNbr: pageNbr || 1,
      };

      const customerIdArray = criteria.customerIds || [];
      delete criteria.customerIds;

      const customerIds: ComdataSOAP.ICustomerIds = {
        customerId: customerIdArray,
      };
      args.criteria = { ...criteria, customerIds };

      return await this.callComdata("realTimeTransactionHistoryV03", args);
    } catch (err: any) {
      if (err.messageCode == "99905") {
        const output: ComdataSOAP.IRealTimeTransactionHistoryV03Output = {
          pageCount: 0,
          pageNbr: 1,
          recordCount: 0,
          // @ts-expect-error type doesn't match
          records: null,
          responseCode: "0",
          // @ts-expect-error these parameters don't match signatures
          responseDescription: null,
        };

        return Promise.resolve(output);
      }
      return Promise.reject(err);
    }
  }

  public async updateCard(
    input: ComdataSOAP.IUpdateCardV02Input,
  ): Promise<ComdataSOAP.IUpdateCardV02Output> {
    try {
      input.maskCardFlag = "Y";
      return await this.callComdata("updateCardV02", input);
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async cardProfileLimitUpdateRequest(
    params: ComdataSOAP.IUpdateCardProfileLimitsInput,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput> {
    try {
      const result: ComdataSOAP.IUpdateCardProfileLimitsOutput = await this.callComdata(
        "updateCardProfileLimits",
        params,
      );
      this.ctx.logger.info("updateCardProfileLimits returned", result);
      return result;
    } catch (err) {
      throw this.getError(err);
    }
  }

  public async getCardSecurityCode(
    input: ComdataSOAP.IInquireCardSecurityCodeInput,
  ): Promise<ComdataSOAP.IInquireCardSecurityCodeOutput> {
    try {
      return await this.callComdata("inquireCardSecurityCode", input);
    } catch (err) {
      this.ctx.logger.error("Error calling inquireCardSecurityCode", err);
      throw this.getError(err);
    }
  }

  public static getComdataDateTime(isoDate: string): ComdataSOAP.DateTime {
    const timeParts = momentTZ(isoDate)
      .tz("America/Chicago")
      .format("YYYY-MM-DD|HH:mm:ss")
      .split("|");
    return {
      date: timeParts?.[0] ?? "",
      time: timeParts?.[1] ?? "",
    };
  }

  public static getISODateString(date: string, time: string): string {
    if (date) {
      const chicago = momentTZ.tz(`${date} ${time}`, "US/Central");
      const isoString = chicago.toISOString();

      return isoString;
    }
    // @ts-expect-error these parameters don't match signatures
    return null;
  }

  public static getISODateTime(date: string, time: string): ComdataSOAP.DateTime {
    const isoString = ComdataAPI.getISODateString(date, time);
    if (isoString) {
      const dateParts = isoString.split("T");

      return {
        date: dateParts?.[0] ?? "",
        time: dateParts?.[1]?.slice(0, 8) ?? "",
      };
    }
    // @ts-expect-error this doesn't match function signature
    return null;
  }

  protected getError(err: any): IBusinessException {
    if (err) {
      const response = _.get(err, "response");
      if (response) {
        const body = _.get(err, "root.Envelope.Body");
        if (body) {
          const fault = _.get(body, "Fault");
          if (fault) {
            const exception: IBusinessException = _.get(fault, "detail.BusinessException");
            if (exception) {
              return exception;
            } else {
              const error: IBusinessException = {
                statusCode: CreditAPIBase.GetHttpStatusCode({
                  messageCode: fault.faultcode,
                  message: "",
                }),
                messageCode: fault.faultcode,
                message: `Fault: ${fault.faultstring}`,
              };

              return this.maskErrorCredentials(error);
            }
          }
        }
      }
      return this.maskErrorCredentials(err);
    }
    // @ts-expect-error these parameters don't match signatures
    return null;
  }
}
