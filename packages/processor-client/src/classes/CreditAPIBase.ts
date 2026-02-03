import stringify from "json-stringify-safe";
import _ from "lodash";
import * as soap from "soap";

import { createAxios, type IContext } from "@core/common";

import type { ComdataSOAP } from "../interfaces/ComdataSOAP";
import type { IComdataConfig } from "../interfaces/IComdataConfig";
import { retryOperation } from "./utils";

export type IBusinessException = {
  message: string;
  messageCode: string;
  statusCode: number;
};

type ServiceConfigInfo = {
  maxRows: number;
  password: string;
  url: string;
  userID: string;
};
type ServiceNames = "comdata" | "comdataVirtual" | "mastercard";
type ServiceConfigs = Record<ServiceNames, ServiceConfigInfo>;

export abstract class CreditAPIBase {
  protected ctx: IContext;
  private name: ServiceNames;
  private static configs: ServiceConfigs;
  private static clients: Record<string, soap.Client> = {};
  private passwordRegExp?: RegExp;
  private usernameRegExp?: RegExp;

  // Max number of retries in case of failure.
  // Total attempts is retries + 1, 4 requests will be sent in total.
  protected retries = 3;

  protected constructor(ctx: IContext, service: ServiceNames) {
    this.name = service;
    this.ctx = ctx;
  }

  protected onRequest = (request) => {
    this.ctx.logger.info("soap request", this.maskCredentials(request));
  };

  protected onResponse = (response) => {
    this.ctx.logger.verbose("soap response", this.maskCardFeatures(response));
  };

  protected onSoapError = (error: any, eid: string) => {
    this.ctx.logger.error(`SOAP Error - eid: ${eid}`, this.maskErrorCredentials(error));
  };

  queryConfig(): Promise<IComdataConfig> {
    return this.ctx.queryConfig?.("comdata-config.json");
  }

  protected async getConfig(): Promise<ServiceConfigInfo> {
    if (!CreditAPIBase.configs) {
      const rawConfig = await this.queryConfig();

      CreditAPIBase.configs = {
        comdataVirtual: {
          url: rawConfig.virtualCardWSDLUrl,
          maxRows: rawConfig.maxRows,
          userID: rawConfig.masterCardCredentials.userId,
          password: rawConfig.masterCardCredentials.password,
        },
        comdata: {
          url: rawConfig.wsdlUrl,
          maxRows: rawConfig.maxRows,
          userID: rawConfig.comdataCredentials.userId,
          password: rawConfig.comdataCredentials.password,
        },
        mastercard: {
          url: rawConfig.masterCardUrl,
          maxRows: rawConfig.maxRows,
          userID: rawConfig.masterCardCredentials.userId,
          password: rawConfig.masterCardCredentials.password,
        },
      };
    }

    return CreditAPIBase.configs[this.name];
  }

  private static escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  private static escapeXml(text: string) {
    return text.replace(/[<>&'"]/g, function (c: string) {
      switch (c) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "&":
          return "&amp;";
        case "'":
          return "&apos;";
        case '"':
          return "&quot;";
        default:
          return c;
      }
    });
  }

  private maskCredentials(data: string): string {
    if (this.usernameRegExp && this.passwordRegExp) {
      return (
        data &&
        _.clone(data).replace(this.usernameRegExp, "*****").replace(this.passwordRegExp, "*****")
      );
    }
    return "";
  }

  protected maskErrorCredentials(error: any): any {
    try {
      return typeof error === "string"
        ? this.maskCredentials(error)
        : JSON.parse(this.maskCredentials(stringify(error)));
    } catch (ex) {
      // If masking the secrets fails then return the parsing error so we don't leak secrets
      // in the logs and we have error information to help debug the parsing issue.
      return ex;
    }
  }

  private maskCardFeatures(data: string): string {
    return (
      data &&
      _.clone(data)
        .replace(this.regexMaskValueInXML("cVC2"), "<cVC2>***</cVC2>")
        .replace(this.regexMaskValueInXML("expirationMMYY"), "<expirationMMYY>***</expirationMMYY>")
        .replace(this.regexMaskValueInXML("cardNumber"), "<cardNumber>***</cardNumber>")
    );
  }

  private regexMaskValueInXML(xmlTagName: string): RegExp {
    const regExp = new RegExp(
      "(?:<" + xmlTagName + ">)(w|W|\b|B|.)*?(?:</" + xmlTagName + ">)",
      "gi",
    );
    return regExp;
  }

  protected async createClient<T extends soap.Client>(): Promise<T> {
    const config = await this.getConfig();
    const { url, userID, password } = config;
    this.passwordRegExp = new RegExp(
      CreditAPIBase.escapeRegExp(CreditAPIBase.escapeXml(password)),
      "g",
    );
    this.usernameRegExp = new RegExp(CreditAPIBase.escapeRegExp(userID), "g");

    const endpoint = url.endsWith("?wsdl") ? url.slice(0, -5) : undefined;
    if (!CreditAPIBase.clients[this.name]) {
      try {
        CreditAPIBase.clients[this.name] = await retryOperation(
          () =>
            soap.createClientAsync(
              url,
              {
                wsdl_headers: [{ connection: "keep-alive" }],
                ignoreBaseNameSpaces: false,
                request: createAxios(),
              },
              endpoint,
            ),
          () => true,
          0,
          3,
        );
      } catch (error) {
        this.ctx.logger.error("CreditAPIBase createClient error", error);
        throw error;
      }
    }
    const client: T = CreditAPIBase.clients[this.name] as T;

    const sec: soap.ISecurity = new soap.WSSecurity(userID, password, {
      hasTimeStamp: false,
      hasNonce: false,
    });
    client.setSecurity(sec);

    return client;
  }

  // we want to intercept test calls here to prevent calls to corpay api with invalid payload
  // see https://centerid.atlassian.net/browse/CV3-18990 for more information
  private interceptTestCall(params: any): boolean {
    const customerID =
      params.customerId ||
      params.cardDetails?.customerId ||
      params.cardDetails?.custId ||
      params.requestUtil?.customerId ||
      params.cardProfileLimitRequestUtil?.customerId;

    return customerID?.startsWith("TEST-");
  }

  protected forwardSOAPRequest(
    client: soap.Client,
    methodName: string,
    params: unknown,
  ): Promise<any> {
    // Sending soap request via our client
    // In case of failure, request will be sent again.
    const operation = () =>
      new Promise((resolve, reject) => {
        const onRequest = this.onRequest.bind(this);
        const onResponse = this.onResponse.bind(this);
        const onSoapError = this.onSoapError.bind(this);
        client.on("request", onRequest);
        client.on("response", onResponse);
        client.on("soapError", onSoapError);
        client[methodName](
          params,
          (err, data) => {
            // Remove listeners after callback
            client.removeListener("request", onRequest);
            client.removeListener("response", onResponse);
            client.removeListener("soapError", onSoapError);

            if (err) {
              return reject(this.getError(err));
            }
            resolve(data);
          },
          { timeout: 15000 },
        );
      });
    // Callback, called on retry. Return false to abort retry, true to retry.
    // eslint-disable-next-line unicorn/consistent-function-scoping
    const onRetry = (error: any) => {
      // Make sure that we do retry only on internal server error (5XX).
      const status = CreditAPIBase.GetHttpStatusCode(error);

      if (status >= 500) {
        this.ctx.logger.warn(`${status} error. Sending request again.`, error);
        return true;
      } else {
        return false;
      }
    };
    // Delay between retries in ms.
    const delay = 0;

    if (this.interceptTestCall(params)) {
      return Promise.resolve({
        responseCode: "00",
        responseDescription: "OK",
      });
    }

    return retryOperation(operation, onRetry, delay, this.retries);
  }

  public static GetHttpStatusCode(error: ComdataSOAP.IBusinessException): number {
    switch (error.messageCode) {
      case "99901":
        return 409;
      case "99903":
        return 400;
      case "99904":
        return 401;
      case "99905":
        return 404;
    }
    return 500;
  }

  // must override
  protected abstract getError(err: any): IBusinessException;
}
