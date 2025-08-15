import assert from "assert";
import crypto from "crypto";
import type { AxiosResponse } from "axios";
import _ from "lodash";
import OAuth from "oauth-1.0a";

import type { IContext } from "@core/common";

import type { IDimensionValue } from "../connectors/base/CenterDataFormat";
import type { IAccount } from "../connectors/base/IAccount";
import type { ICostCenter } from "../connectors/base/ICostCenter";
import { AuthError } from "../connectors/errors/AuthError";
import { PermissionError } from "../connectors/errors/PermissionError";
import { ERR_CODE } from "../connectors/netsuite/ERR_CODE";
import NetsuiteDataConverter from "./NetsuiteDataConverter";
import NetSuiteRequests from "./NetsuiteRequests";
import { NetSuiteSOAPClient } from "./NetSuiteSOAPClient";
import type { NetSuiteVendorBill } from "./NetSuiteVendorBill";

const NETSUITE_QUERY_URL = "suitetalk.api.netsuite.com/services/rest/query/v1/suiteql";
const NETSUITE_QUERY_LIMIT = 1000;

type GetDimensionValuesInput = {
  alwaysActive: boolean;
  dimensionName: string;
  lastModifiedPropertyName: string;
  nameProperty: string;
  offset?: number;
  pageSize?: number;
  shouldAppendID?: boolean;
  shouldPrependID?: boolean;
  sinceDate?: string;
};

type CallAPIInput = {
  method: string;
  url: string;
  body?: unknown;
};

type QueryInput = {
  sqlQuery: string;
  limit?: number;
  offset?: number;
};

type CreateVendorInput = {
  emailAddress: string;
  externalID: string;
  fullName: string;
  subsidiaryID?: string;
};

type EnsureVendorExistsInput = {
  emailAddress: string;
  externalID: string;
  fullName: string;
  subsidiaryID?: string;
};

export class NetsuiteClient {
  private readonly account: string;
  private readonly consumerKey: string;
  private readonly consumerSecret: string;
  private readonly token: string;
  private readonly tokenSecret: string;

  /**
   * Creates a Netsuite client.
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

  /**
   * Returns true if Netsuite client is valid.
   * @param ctx
   */
  async isValidClient(ctx: IContext) {
    const response = await this.query(ctx, {
      sqlQuery: "SELECT 1",
    });
    const statusCode = response?.status;
    const statusMessage = response?.statusText;
    if (statusCode === 200) {
      return true;
    } else {
      ctx.logger.error(statusMessage, { error: response });
      return false;
    }
  }

  /**
   * Returns all Netsuite accounts.
   * @param ctx
   */
  async getAccounts(ctx: IContext): Promise<IAccount[]> {
    assert(ctx, "Missing ctx.");
    assert(ctx?.params?.axiosInstance, "Missing axios dependency.");
    const query = "SELECT * FROM account WHERE isinactive = 'F'";
    return this.getCollection(ctx, query, NetsuiteDataConverter.convertAccount);
  }

  /**
   * Returns all Netsuite departments.
   * @param ctx
   */
  async getDepartments(ctx: IContext): Promise<ICostCenter[]> {
    const request = NetSuiteRequests.getDepartments(this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });

    NetsuiteClient.checkResponseForErrors(response);

    const items = response?.data?.items ?? [];

    return items.map((item) => NetsuiteDataConverter.convertDepartment(item));
  }

  /**
   * Returns all Netsuite values for a given object type (dimensionName).
   * @param ctx Center IContext
   * @param dimensionName name of the dimension being queried
   * @param nameProperty the property that is used as the name of the value
   * @param alwaysActive a boolean that indicates that the dimension doesn't go inactive
   * @param sinceDate query for items modified since the given time
   * @param offset the pagination offset
   * @param pageSize the pagination page size
   */
  async getDimensionValues(
    ctx: IContext,
    {
      dimensionName,
      nameProperty,
      lastModifiedPropertyName,
      alwaysActive,
      sinceDate,
      offset = 0,
      pageSize = NETSUITE_QUERY_LIMIT,
      shouldPrependID,
      shouldAppendID,
    }: GetDimensionValuesInput,
  ): Promise<[IDimensionValue[], boolean, number, number]> {
    assert(ctx, "Missing ctx.");
    assert(dimensionName, "Missing dimensionName.");
    assert(nameProperty, "Missing nameProperty.");

    let query = `SELECT id, ${nameProperty} ${
      alwaysActive ? "" : ", isinactive"
    } FROM ${dimensionName}`;

    if (sinceDate) {
      query = `${query} WHERE ${lastModifiedPropertyName} > to_date('${sinceDate}')`;
    }

    const response = await this.query(ctx, {
      sqlQuery: query,
      limit: pageSize,
      offset,
    });
    const items: Record<string, string>[] = response?.data?.items ?? [];
    const values = items.reduce<IDimensionValue[]>((acc, item) => {
      if (_.isNil(item[nameProperty])) {
        ctx.logger.warn(
          `Skipping dimension value with missing ${nameProperty} property with ID ${item.id}`,
        );
      } else {
        acc.push(
          NetsuiteDataConverter.convertDimensionValue(
            item,
            nameProperty,
            shouldPrependID,
            shouldAppendID,
          ),
        );
      }
      return acc;
    }, []);
    const hasMore = Boolean(response?.data?.hasMore);

    return [values, hasMore, pageSize, offset + pageSize];
  }

  /**
   * getCustomDimensions queries NetSuite for available custom dimensions based on the provided type.
   * @param ctx Center ID Context
   * @param dimensionType the type of custom dimension (e.g. "customSegment, "customList")
   * @returns a list of custom dimensions of the given type from NetSuite
   */
  async getCustomDimensions(ctx: IContext, dimensionType: string): Promise<any[]> {
    assert(ctx, "Missing ctx");
    assert(dimensionType, "Missing dimensionType");

    if (!["customSegment", "customList"].includes(dimensionType)) {
      throw new Error(`Unexpected Data: ${dimensionType} is not a supported custom dimension type`);
    }

    const { method, url, body } = NetSuiteRequests.getCustomDimensions(this.account, dimensionType);
    let response = await this.callAPI(ctx, {
      method,
      url,
      body,
    });
    const items = response.data?.items;

    if (!items) {
      ctx.logger.error("NetSuite response body did not contain an items property, body:", {
        error: response.data,
      });

      NetsuiteClient.checkResponseForErrors(response);

      throw new Error("unexpected response from NetSuite");
    }

    while (NetsuiteClient.hasMore(response)) {
      ctx.logger.verbose(`retrieving more ${dimensionType} custom dimensions`);

      const { url: nextUrl } = NetSuiteRequests.getCustomDimensions(
        this.account,
        dimensionType,
        NetSuiteRequests.getNextOffset(response),
      );
      response = await this.callAPI(ctx, {
        method,
        url: nextUrl,
        body,
      });

      if (!response.data?.items) {
        ctx.logger.error("NetSuite response body did not contain an items array, body:", {
          error: response.data,
        });

        throw new Error("unexpected response from NetSuite");
      }

      items.push(...response.data.items);
    }

    return items;
  }

  /**
   * getDimensionMapping queries NetSuite for available custom transaction line fields.
   * @param ctx Center ID Context
   * @returns a list of transaction line fields from NetSuite
   */
  async getDimensionMapping(ctx: IContext): Promise<any[]> {
    assert(ctx, "Missing ctx");

    try {
      const request = NetSuiteRequests.getCustomMappingFields(this.account);
      const response = await this.callAPI(ctx, {
        method: request.method,
        url: request.url,
        body: request.body,
      });
      NetsuiteClient.checkResponseForErrors(response);
      const values = _.get(response, "data.items", []);
      ctx.logger.verbose("Transaction column custom fields list response from NetSuite", {
        values,
      });
      return values;
    } catch (error) {
      ctx.logger.error("Error getting transaction column custom fields list from NetSuite", {
        error,
      });
      return [];
    }
  }

  /**
   * Given a query, and dataConverter, handles pagination to retrieve all Netsuite objects, and converts them to
   * Center objects.
   * @param ctx
   * @param query
   * @param dataConverter
   * @private
   */
  private async getCollection<T>(
    ctx: IContext,
    query: string,
    dataConverter?: (item) => T,
  ): Promise<T[]> {
    assert(ctx, "Missing ctx.");
    assert(ctx?.params?.axiosInstance, "Missing axios dependency.");
    assert(query, "Missing query.");
    assert(dataConverter, "Missing dataConverter.");

    //Get accounts and convert them to center format
    let response = await this.query(ctx, { sqlQuery: query });
    const items = response?.data?.items ?? [];
    const collection: T[] = dataConverter ? items.map((item) => dataConverter(item)) : items;

    //Fetch more accounts if there are more
    let hasMore = Boolean(response?.data?.hasMore);
    let offset = NETSUITE_QUERY_LIMIT;
    while (hasMore) {
      response = await this.query(ctx, {
        sqlQuery: query,
        limit: NETSUITE_QUERY_LIMIT,
        offset,
      });
      const moreItems = response?.data?.items ?? [];
      collection.push(...(dataConverter ? moreItems.map((item) => dataConverter(item)) : items));
      hasMore = Boolean(response?.data?.hasMore);
      offset += NETSUITE_QUERY_LIMIT;
    }

    return collection;
  }

  /**
   * Posts an HTTP request to the Netsuite api.
   * @param ctx
   * @param method
   * @param url
   * @param body
   * @private
   */
  async callAPI(ctx: IContext, { method, url, body }: CallAPIInput): Promise<AxiosResponse> {
    if (typeof ctx?.params?.axiosInstance !== "function") {
      throw new Error("Missing axios dependency in ctx.");
    }

    const token: OAuth.Token = {
      key: this.token,
      secret: this.tokenSecret,
    };

    const consumer: OAuth.Consumer = {
      key: this.consumerKey,
      secret: this.consumerSecret,
    };

    const options: OAuth.RequestOptions = { method, url };

    const oauth = new OAuth({
      consumer,
      realm: this.account,
      signature_method: "HMAC-SHA256",
      hash_function(base_string, key) {
        return crypto.createHmac("sha256", key).update(base_string).digest("base64");
      },
    });

    const authData = oauth.authorize(options, token);
    const headers = { ...oauth.toHeader(authData), Prefer: "transient" };
    const request = { method, url, data: body, headers };

    try {
      const response = await ctx.params.axiosInstance(request);

      ctx.logger.info(`NetSuite Response ${response.status}: ${request.method} ${request.url}`, {
        request,
        response: response.data,
      });

      return response;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      ctx.logger.error(
        `NetSuite ERROR ${error.code} ${error.message} ${request.method} ${request.url}`,
        {
          request,
          response: error.response,
        },
      );
      throw error;
    }
  }

  /**
   * Builds a query and makes a http call to the NetSuite rest api.
   * @param ctx
   * @param sqlQuery
   * @param limit
   * @param offset
   * @private
   */
  private async query(
    ctx: IContext,
    { sqlQuery, limit = NETSUITE_QUERY_LIMIT, offset = 0 }: QueryInput,
  ) {
    const subdomain = this.accountToUrl();
    const params = `limit=${limit}&offset=${offset}`;
    const url = `https://${subdomain}.${NETSUITE_QUERY_URL}?${params}`;
    ctx.logger.info(`Netsuite API query: ${sqlQuery}`);

    const response = await this.callAPI(ctx, {
      method: "POST",
      url,
      body: { q: sqlQuery },
    });

    NetsuiteClient.checkResponseForErrors(response);

    const count = _.get(response, "data.count", -1);
    if (count == -1) {
      const responseBody = _.get(response, "data", null);
      throw new Error(JSON.stringify(responseBody));
    }

    ctx.logger.verbose(`Netsuite API call count: ${count}`);

    return response;
  }

  // If the account ID has an "_" in it, but it gets changed into a "-" when it's in the URL.
  accountToUrl(): string {
    return this.account.replace("_", "-").toLowerCase();
  }

  /**
   * Get all general ledger accounts
   * @param ctx Center context
   * @returns HTTP response object
   */
  async getAllGLAccounts(ctx: IContext) {
    const request = NetSuiteRequests.getGLAccounts(this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  /**
   * Get all vendor bills
   * @param ctx Center context
   * @returns HTTP response object
   */
  async getAllVendorBills(ctx: IContext) {
    const request = NetSuiteRequests.getVendorBills(this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  /**
   * Get vendor by its ID
   * @param ID ID of the vendor
   * @param ctx Center context
   * @returns HTTP response object
   */
  async getVendorByID(ID: string, ctx: IContext) {
    assert(ID, "Missing ID.");

    const request = NetSuiteRequests.getVendorByID(ID, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  /***
   * Find vendor by externalID.
   * @param externalID
   * @param ctx
   * @returns HTTP response object
   */
  async getVendorByExternalID(externalID: string, ctx: IContext) {
    assert(externalID, "Missing externalID.");

    const request = NetSuiteRequests.getVendorByExternalID(externalID, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  /***
   * Find vendor by email address(case insensitive).
   * @param emailAddress
   * @param ctx
   * @returns HTTP response object
   */
  async getVendorByEmailAddress(emailAddress: string, ctx: IContext) {
    assert(emailAddress, "Missing emailAddress.");

    const request = NetSuiteRequests.getVendorByEmailAddress(emailAddress, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  /***
   * Find vendor by name (case insensitive).
   * @param fullName
   * @param ctx
   * @returns HTTP response object
   */
  async getVendorByName(fullName: string, ctx: IContext) {
    assert(fullName, "Missing fullName.");

    const request = NetSuiteRequests.getVendorByName(fullName, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  /**
   * Create a vendor
   * @param externalID
   * @param fullName
   * @param emailAddress
   * @param subsidiaryID
   * @param ctx Center context
   * @returns HTTP response object
   */
  async createVendor(
    ctx: IContext,
    { externalID, fullName, emailAddress, subsidiaryID }: CreateVendorInput,
  ) {
    const request = NetSuiteRequests.createVendor({
      account: this.account,
      externalID,
      fullName,
      emailAddress,
      subsidiaryExternalID: subsidiaryID,
    });
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  /**
   * Create a vendor bill
   * @param user Vendor bill object
   * @param ctx Center context
   * @returns HTTP response object
   */
  async createVendorBill(vendorBill: NetSuiteVendorBill, ctx: IContext) {
    assert(vendorBill, "Missing vendorBill.");
    assert(ctx, "Missing ctx.");

    const request = NetSuiteRequests.createVendorBill(vendorBill, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  async updateVendorBill(vendorBill: NetSuiteVendorBill, ctx: IContext) {
    assert(vendorBill, "Missing vendorBill.");
    assert(ctx, "Missing ctx.");

    const request = NetSuiteRequests.updateVendorBill(vendorBill, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });
    return response;
  }

  async upsertVendorBill(billNumber: string, vendorBill: NetSuiteVendorBill, ctx: IContext) {
    assert(billNumber, "Missing billNumber.");
    assert(vendorBill, "Missing vendorBill.");
    assert(ctx, "Missing ctx.");
    assert(
      billNumber === vendorBill.externalID,
      "billNumber and vendorBill.externalID do not match.",
    );

    ctx.logger.verbose(`Looking for vendor bill with external ID ${billNumber}...`);
    let response = await this.getVendorBillByExternalID(billNumber, ctx);
    if (response?.status === 404) {
      ctx.logger.verbose(`Not found. Creating vendor bill with external ID ${billNumber}...`);
      response = await this.createVendorBill(vendorBill, ctx);
    } else if (response?.status === 200) {
      ctx.logger.verbose(`Found. Updating vendor bill with external ID ${billNumber}...`, {
        response,
      });
      vendorBill.ID = response.data.id;
      response = await this.updateVendorBill(vendorBill, ctx);
    }

    return response;
  }

  /**
   * Get all vendors
   * @param ctx Center context
   * @returns HTTP response object
   */
  async getAllVendors(ctx: IContext) {
    const request = NetSuiteRequests.getVendors(this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  async getVendorBillByID(ID: string, ctx: IContext) {
    assert(ID, "Missing ID.");

    const request = NetSuiteRequests.getVendorBillByID(ID, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  async getVendorBillByExternalID(externalID: string, ctx: IContext) {
    assert(externalID, "Missing externalID.");

    //External ID isn't available with the default REST API, so we use the SOAP API
    //instead so we don't force our customers to opt-in to NetSuite beta programs.
    const soapClient = new NetSuiteSOAPClient({
      account: this.account,
      consumerkey: this.consumerKey,
      consumersecret: this.consumerSecret,
      tokenid: this.token,
      tokensecret: this.tokenSecret,
    });

    return await soapClient.getVendorBillByExternalID(externalID, ctx);
  }

  async getVendorBillExpenseLines(ID: string, lineNumber: string, ctx: IContext) {
    assert(ID, "Missing ID.");

    const request = NetSuiteRequests.getVendorBillExpenseLines(ID, lineNumber, this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  async getAllLocations(ctx: IContext) {
    const request = NetSuiteRequests.getLocations(this.account);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
    });
    return response;
  }

  /**
   * Looks for the specified vendor in NetSuite and creates it if it doesn't exist.
   * @param externalID        External ID of the vendor
   * @param fullName
   * @param emailAddress      Email address of the vendor
   * @param subsidiaryID      Optional subsidiary ID
   * @param ctx               Center context
   * @returns string          The ID of the vendor
   */
  async ensureVendorExists(
    ctx: IContext,
    { externalID, fullName, emailAddress, subsidiaryID }: EnsureVendorExistsInput,
  ): Promise<string> {
    //Check for the vendor.
    // If it exists, return.
    // If it doesn't exist, then try to create it.
    ctx.logger.verbose(`Looking for vendor by name: ${fullName}`);
    let response = await this.getVendorByName(fullName, ctx);
    if (response.status === 200 && response.data.count === 1) {
      ctx.logger.verbose(`Vendor with name "${fullName}" exists.`);
      return response.data.items[0].id;
    }

    ctx.logger.verbose(`Looking for vendor by email address: ${emailAddress}`);
    response = await this.getVendorByEmailAddress(emailAddress, ctx);
    if (response.status === 200 && response.data.count === 1) {
      ctx.logger.verbose(`Vendor with email "${emailAddress}" exists.`);
      return response.data.items[0].id;
    }

    ctx.logger.verbose(`Looking for vendor by externalID: ${externalID}`);
    response = await this.getVendorByExternalID(externalID, ctx);
    if (response.status === 200 && response.data?.id) {
      ctx.logger.verbose(`Vendor with externalID "${externalID}" exists.`);
      return response.data.id;
    }

    ctx.logger.verbose(`Vendor "${fullName}" does not exist. Creating...`);
    response = await this.createVendor(ctx, {
      externalID,
      fullName,
      emailAddress,
      subsidiaryID,
    });
    if (response.status === 204) {
      ctx.logger.verbose("Vendor successfully created.");

      //Get the ID of the vendor from the response header and return it.
      const parts = response.headers.location.split("/");
      return parts.at(-1);
    }

    let error = response.data?.["o:errorDetails"]?.[0]?.detail ?? "Error creating vendor";
    if (error?.includes("This entity already exists")) {
      error =
        "Unable to create this vendor: please confirm the name and/or email match between Center and your ERP.";
    }
    ctx.logger.error(`Error creating vendor "${fullName}" with external ID ${externalID}.`, {
      error: response,
    });
    throw new Error(error);
  }

  static checkResponseForErrors(response: AxiosResponse) {
    const status = _.get(response, "status");

    if (status === Number(ERR_CODE.AUTH_ERROR)) {
      throw new AuthError();
    }

    if (status === Number(ERR_CODE.PERMISSION_ERROR)) {
      throw new PermissionError();
    }
  }

  static hasMore(response: any) {
    return !!response.data?.hasMore;
  }
}
