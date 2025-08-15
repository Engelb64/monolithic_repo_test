import assert from "assert";
import { promisify } from "util";
import type { AxiosRequestConfig } from "axios";
import _ from "lodash";
import { parseString as parseStringCallbackified } from "xml2js";

import type { IContext } from "@core/common";

import type { IHTTPRequest } from "./IHTTPRequest";
import { NetSuiteSOAPRequests } from "./NetSuiteSOAPRequests";
import { NetSuiteSOAPResponses } from "./NetSuiteSOAPResponses";

const parseString = promisify(parseStringCallbackified);

export class NetSuiteSOAPClient {
  private readonly account: string;
  private readonly consumerKey: string;
  private readonly consumerSecret: string;
  private readonly token: string;
  private readonly tokenSecret: string;

  /**
   * Creates a NetSuite SOAP API client.
   * @param credentials
   */
  constructor(credentials: Record<string, string>) {
    assert(credentials.account, "NetSuite credentials are missing account");
    assert(credentials.consumerkey, "NetSuite credentials are missing consumerkey");
    assert(credentials.consumersecret, "NetSuite credentials are missing consumersecret");
    assert(credentials.tokenid, "NetSuite credentials are missing tokenid");
    assert(credentials.tokensecret, "NetSuite credentials are missing tokensecret");

    this.account = credentials.account;
    this.consumerKey = credentials.consumerkey;
    this.consumerSecret = credentials.consumersecret;
    this.token = credentials.tokenid;
    this.tokenSecret = credentials.tokensecret;
  }

  private async callAPI(req: IHTTPRequest, ctx: IContext) {
    // Make sure to convert IHTTPRequest to AxiosRequestConfig before passing it to axios
    // Type are compatible and typescript does not help to detect problem
    const axiosRequest: AxiosRequestConfig = {
      data: req.body,
      headers: req.headers,
      method: req.method,
      url: req.url,
    };
    const response = await ctx.params?.axiosInstance?.(axiosRequest);
    ctx.logger.verbose("Raw response from NetSuite", { response });

    //Convert the XML to a generic JSON format.
    //Then check for errors in the response. If there is an error, get the first one,
    //pretty it up, and return it. Save the other devs some time.
    //If no errors are found, then return the ugly generic JSON.
    //Devs can write converters to clean them up.
    const responseJSON = await parseString(response?.data);
    if (response)
      response.data = this.isSuccess(ctx, responseJSON)
        ? responseJSON
        : this.getFirstError(ctx, responseJSON);

    return response;
  }

  /**
   * Factory to instantiate a new NetSuiteSOAPRequests request builder
   * @private
   * @returns NetSuiteSOAPRequests
   */
  private createRequestBuilder(): NetSuiteSOAPRequests {
    return new NetSuiteSOAPRequests(
      this.account,
      this.consumerKey,
      this.consumerSecret,
      this.token,
      this.tokenSecret,
    );
  }

  async getCustomForms(formType: string, ctx: IContext) {
    const netSuiteRequests = this.createRequestBuilder();
    const req = netSuiteRequests.getCustomForms(formType);
    const response = await this.callAPI(req, ctx);
    const refList = this.extractResult(ctx, response?.data);
    return _.get(refList, "platformCore:baseRefList.0.platformCore:baseRef", []);
  }

  async getVendorBillByExternalID(externalID: string, ctx: IContext) {
    assert(externalID, "Missing externalID.");

    const netSuiteRequests = this.createRequestBuilder();
    const request = netSuiteRequests.getVendorBillByExternalID(externalID);

    const response = await this.callAPI(request, ctx);
    if (_.get(response?.data, "code", null) === "INVALID_KEY_OR_REF") {
      if (response) response.status = 404;
    } else {
      if (response) response.data = NetSuiteSOAPResponses.vendorBillXMLtoJSON(response?.data);
    }

    return response;
  }

  // Response and result keys are specific to function (or maybe SOAPAction) that was requested
  // E.g.:
  // SOAPAction=get returns getResponse[0].readResponse[0]
  // SOAPAction=getSelectValue returns getSelectValueResponse[0].getSelectValueResponse[0]
  // SOAPAction=getCustomizationId returns getCustomizationIdResponse[0].getCustomizationIdResponse[0]
  // etc.
  // Code below assumes body to contain *Response tag that will contain *Result or *Response tag
  // that contains status and all other relevant information
  private extractResult(ctx: IContext, responseJSON: Record<string, unknown>) {
    const body = _.get(responseJSON, "soapenv:Envelope.soapenv:Body[0]") as Record<string, unknown>;
    try {
      // getResponse|getSelectedValueResponse|getCustomizationIdResponse|...
      const responseKey = Object.keys(body).find((key) => key.endsWith("Response"));
      // @ts-expect-error TS2538
      const [response] = body[responseKey];
      // readResponse|getSelectedValueResult|getCustomizationIdResult|...
      const resultKey = Object.keys(response).find(
        (key) => key.endsWith("Result") || key.endsWith("Response"),
      );
      const [result] = response[resultKey];
      ctx.logger.verbose("Extracted result from NetSuite", { result });
      return result;
    } catch (error) {
      ctx.logger.error("Unable to extract result from NetSuite SOAP response", { error });
      return body;
    }
  }

  getFirstError(ctx, responseJSON: any): { code: string; message: string; type: string } {
    const readResponse = this.extractResult(ctx, responseJSON);
    const statusDetail = _.get(readResponse, "platformCore:status[0].platformCore:statusDetail[0]");

    return {
      type: _.get(statusDetail, '["$"].type'),
      code: _.get(statusDetail, "platformCore:code[0]"),
      message: _.get(statusDetail, "platformCore:message[0]"),
    };
  }

  isSuccess(ctx, responseJSON: any): boolean {
    const readResponse = this.extractResult(ctx, responseJSON);
    const success = _.get(readResponse, "platformCore:status[0][$].isSuccess");
    return success === "true";
  }
}
