import assert from "assert";
import * as IA from "@intacct/intacct-sdk";
import _ from "lodash";
import winston from "winston";

import { CIDError, Utils, type IContext } from "@core/common";

import type { IAccount } from "../connectors/base/IAccount";
import type { ICostCenter } from "../connectors/base/ICostCenter";
import { AuthError } from "../connectors/errors/AuthError";
import { PermissionError } from "../connectors/errors/PermissionError";
import { ERR_CODE } from "../connectors/intacct/ERR_CODE";
import type { IAPBill } from "../connectors/intacct/IAPBill";
import type { IAPBillLine } from "../connectors/intacct/IAPBillLine";
import type { IDimension } from "../connectors/intacct/IDimension";
import type { IVendor } from "../connectors/intacct/IDimensionResponseFromIntacct";
import IntacctDataConverters from "./IntacctDataConverters";
import type { JournalEntryUpdate } from "./IntacctJournalEntryUpdate";
import IntacctRequests from "./IntacctRequests";

type GetClientInput = {
  companyID: string;
  entityID: string | null;
  senderID: string;
  senderPassword: string;
  userID: string;
  userPassword: string;
};

const clientCache = {};

const logger = function () {
  return new winston.Logger({
    level: "debug",
    transports: [new winston.transports.Console()],
  });
};

export default class IntacctClient {
  client: IA.OnlineClient;

  /**
   * Instantiates a new instance of the IntacctClient class.
   * DO NOT INSTANTIATE DIRECTLY! Use IntacctClient.getClient() to return
   * a connected instance.
   * @param client    A configured and connected instance of IA.OnlineClient
   */
  constructor(client: IA.OnlineClient) {
    assert(client, "Missing client.");
    this.client = client;
  }

  /**
   * Sends the specified API request to Intacct
   * @param request           Intacct API request
   * @param ctx               CID context object
   */
  protected async callAPI(
    request: IA.Functions.IFunction,
    ctx: IContext,
  ): Promise<IA.Xml.Response.Result> {
    assert(request, "Missing request.");
    assert(ctx, "Missing ctx.");

    try {
      ctx.logger.verbose("INTACCT API REQUEST:", { request });
      const response = await this.client.execute(request);
      ctx.logger.verbose("INTACCT API RESPONSE:", { response });

      // @ts-expect-error TS2367
      const success = _.get(response, "_control._status", "fail") === "success";
      if (!success)
        ctx.logger.error("Unexpected Error:", { error: CIDError.exposeErrorProperties(response) });

      const result = response.getResult();
      ctx.logger.info("INTACCT API RESULT:", { result });
      return result;
    } catch (err) {
      // @ts-expect-error TS18046
      ctx.logger.error(`UNEXPECTED ERROR: ${err.message || err}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      if (
        IntacctClient.hasErrorCode(err, ERR_CODE.PERMISSION_ERROR, false) ||
        IntacctClient.hasPermissionErrorCode(err)
      ) {
        // @ts-expect-error TS18046
        throw new PermissionError(err.message);
      }
      if (IntacctClient.hasErrorCode(err, ERR_CODE.AUTH_ERROR)) {
        // @ts-expect-error TS18046
        throw new AuthError(err.message);
      }
      throw err;
    }
  }

  /**
   * Gets an Intacct API client to communicate with an Intacct company
   * @param senderID          Center's developer sender ID
   * @param senderPassword    Center's developer sender password
   * @param companyID         Customer's company ID
   * @param entityID			Customer's entity ID
   * @param userID            Customer's user ID
   * @param userPassword      Customer's password
   * @param ctx               CID context object
   */
  static async getClient(
    ctx: IContext,
    { senderID, senderPassword, companyID, entityID, userID, userPassword }: GetClientInput,
  ): Promise<IntacctClient> {
    try {
      assert("senderID", "Missing senderID.");
      assert("senderPassword", "Missing senderPassword.");
      assert("companyID", "Missing companyID.");
      assert("userID", "Missing userID.");
      assert("userPassword", "Missing userPassword.");
      assert("ctx", "Missing ctx.");

      const clientKey = entityID ? `${companyID}_${entityID}` : companyID;
      let client: IntacctClient = clientCache[clientKey];
      if (client) {
        ctx.logger.verbose(`Intacct client with key ${clientKey} retrieved from cache.`);
      } else {
        ctx.logger.verbose("Creating new Intacct API client...");

        const clientConfig = new IA.ClientConfig();
        clientConfig.sessionTimeout = "90000";
        clientConfig.senderId = senderID;
        clientConfig.senderPassword = senderPassword;
        clientConfig.companyId = companyID;
        if (entityID) clientConfig.entityId = entityID;
        clientConfig.userId = userID;
        clientConfig.userPassword = userPassword;

        //Log XML requests and responses.
        const logLevel = _.get(process.env, "CID_LOG_LEVEL", "info");
        if (logLevel.toLowerCase() === "verbose") {
          // @ts-expect-error this needs to be looked at
          clientConfig.logger = logger();
          clientConfig.logMessageFormatter = new IA.Logging.MessageFormatter();
        }

        const sessionConfig = await IA.SessionProvider.factory(clientConfig);
        const intacctOnlineClient = new IA.OnlineClient(sessionConfig);

        client = new IntacctClient(intacctOnlineClient);

        clientCache[clientKey] = client;

        ctx.logger.verbose(`Client cached with key ${clientKey}.`);
      }

      return client;
    } catch (error) {
      if (
        IntacctClient.hasErrorCode(error, ERR_CODE.PERMISSION_ERROR, false) ||
        IntacctClient.hasPermissionErrorCode(error)
      ) {
        ctx.logger.error("Intacct Permission Error", {
          error: CIDError.exposeErrorProperties(error),
        });
        throw new PermissionError();
      }

      if (IntacctClient.hasErrorCode(error, ERR_CODE.AUTH_ERROR)) {
        ctx.logger.error("Intacct Auth Error", { error: CIDError.exposeErrorProperties(error) });
        throw new AuthError();
      }

      ctx.logger.error("Unexpected error", { error: CIDError.exposeErrorProperties(error) });
      throw error;
    }
  }

  /**
   * Creates a vendor
   * @param vendor            A populated vendor object
   * @param ctx               CID context object
   * @returns The record ID of the new vendor
   */
  async createVendor(
    vendor: {
      vendorName: string;
      printAs?: string;
    },
    ctx: IContext,
  ): Promise<string | undefined> {
    assert("vendor", "Missing vendor.");
    assert("ctx", "Missing ctx.");

    const request = IntacctRequests.createCreateVendorRequest(vendor);
    const response = await this.callAPI(request, ctx);
    if (response?.count > 1) {
      ctx.logger.warn("Received multiple values in response to createVendor", { response });
    }
    return IntacctDataConverters.convertCreateVendorResponse(response);
  }

  /**
   * Returns all accounts
   * @param ctx               CID context object
   * @returns an array of accounts
   */
  async getAllAccounts(ctx: IContext): Promise<IAccount[]> {
    assert("ctx", "Missing ctx.");

    let accounts: IAccount[];
    const request = IntacctRequests.createGetAllAccountsRequest();
    let response = await this.callAPI(request, ctx);
    accounts = IntacctDataConverters.convertGetAllAccountsResponse(response);
    const { resultId } = response;
    let { numRemaining } = response;
    while (numRemaining > 0) {
      // @ts-expect-error TS2740
      response = await this.getNextPage(resultId, ctx);
      // eslint-disable-next-line prefer-destructuring, unicorn/consistent-destructuring
      numRemaining = response.numRemaining;
      const moreAccounts = IntacctDataConverters.convertGetAllAccountsResponse(response);
      accounts = [...accounts, ...moreAccounts];
    }
    return accounts;
  }

  async getAllEmployees(ctx: IContext) {
    const request = IntacctRequests.createGetAllEmployeesRequest();
    const response = await this.callAPI(request, ctx);
    return IntacctDataConverters.convertGetAllEmployeesResponse(response);
  }

  /**
   *
   * @param ctx
   */
  async getAllDepartments(ctx: IContext) {
    assert("ctx", "Missing ctx.");

    let departments: ICostCenter[];
    const request = IntacctRequests.createGetAllDepartmentsRequest();
    let response = await this.callAPI(request, ctx);
    const { resultId } = response;
    let { numRemaining } = response;

    departments = IntacctDataConverters.convertGetAllDepartmentsResponse(response);
    while (numRemaining > 0) {
      // @ts-expect-error TS2740
      response = await this.getNextPage(resultId, ctx);
      // eslint-disable-next-line prefer-destructuring, unicorn/consistent-destructuring
      numRemaining = response.numRemaining;
      const more = IntacctDataConverters.convertGetAllDepartmentsResponse(response);
      departments = [...departments, ...more];
    }
    return departments;
  }

  /**
   * Returns dimension values
   * @param dimension		the name and fieldID of the dimension to get values for
   * @param sinceISODate  an ISO date string, items modified since this date will be returned (pass null for all values)
   * @param pageSize      number of items to return per page (0 will use Intacct default page size)
   * @param ctx           Center context
   *
   * @returns the data, result ID and number of remaining values returned by Intacct. The result ID can be used
   *          with the getNextPage method to get the next page of data.
   */
  // eslint-disable-next-line max-params
  async getDimensionValuesSince(
    dimension: IDimension,
    sinceISODate: string,
    pageSize: number,
    ctx: IContext,
  ) {
    assert(dimension, "Missing dimension.");
    assert(ctx, "Missing ctx.");

    const sinceISODateToConvert = new Date(sinceISODate);
    sinceISODateToConvert.setUTCHours(sinceISODateToConvert.getUTCHours() - 1);

    const sinceDate = IntacctDataConverters.convertISODateToIntacctDate(
      sinceISODateToConvert.toString(),
      true,
    );

    const request = IntacctRequests.getDimensionValues(dimension, pageSize, sinceDate);
    const response = await this.callAPI(request, ctx);
    const { data, numRemaining, resultId } = response;

    return { data, numRemaining, resultId };
  }

  async getMoreDimensionValues(resultID: string, ctx: IContext) {
    assert(resultID, "Missing result ID");

    ctx.logger.verbose(`Getting more dimensions with result ID: ${resultID}`);

    return IntacctDataConverters.convertGetAllDimensionsResponse(
      await this.getNextPage(resultID, ctx),
    );
  }

  /**
   * Returns next page in a paginated response. The type of item returned, the page to be returned, the
   * number of items per page, and any other query information is remembered by Intacct based on the result
   * ID. Each call with a given result ID will return a new page of data. Once all the pages of data have
   * been returned, calls using that result ID will fail.
   * @param resultId an id provided by Intacct for getting the next page of data
   * @param ctx      Center context
   *
   * @returns the next page of data and the number of items remaining. When the number of items remaining
   *          reaches 0, the result ID should not be used anymore.
   */
  async getNextPage(resultId: string, ctx: IContext) {
    assert(resultId, "resultId was not provided.");
    assert(ctx, "ctx was not provided");

    const request = IntacctRequests.readMore(resultId);
    const response = await this.callAPI(request, ctx);
    const { data, numRemaining } = response;

    return { data, numRemaining };
  }

  /**
   * Get the specified vendor bill
   * @param billNumber
   * @param ctx
   * @returns
   */
  async getAPBillByBillNumber(billNumber: string, ctx: IContext) {
    assert(billNumber, "Missing billNumber.");
    assert("ctx", "Missing ctx.");

    const request = IntacctRequests.createGetAPBillByBillNumber(billNumber);
    const response = await this.callAPI(request, ctx);
    return IntacctDataConverters.convertGetAPBillByBillNumberResponse(response);
  }

  /**
   * Get the specified vendor
   * @param vendorName
   * @param ctx
   * @returns
   */
  async getAPVendorByVendorName(vendorName: string, ctx: IContext): Promise<IVendor | undefined> {
    assert(vendorName, "Missing vendorName.");
    assert("ctx", "Missing ctx.");

    const request = IntacctRequests.createGetAPVendorByName(vendorName);
    const response = await this.callAPI(request, ctx);
    if (response?.count > 1) {
      ctx.logger.warn("Received multiple values in response to getAPVendorByVendorName", {
        vendorName,
        response,
      });
    }
    return IntacctDataConverters.convertGetAPVendorByVendorName(response);
  }

  /**
   * Gets a journal entry by its external ID
   * @param externalID        The external ID/document number of the journal entry
   * @param ctx               CID context object
   * @returns a journal entry object that can be updated
   */
  async getJournalEntryByExternalID(
    externalID: string,
    ctx: IContext,
  ): Promise<JournalEntryUpdate> {
    assert(externalID, "Missing externalID.");
    assert("ctx", "Missing ctx.");

    //
    //Querying a journal entry by something other than a record number will return
    //the header, but no lines (entries). So we can do the query by external ID, and
    //then grab the record number, and read the journal entry that way.
    //It's an extra API call, but it works. :-/
    //
    const request = IntacctRequests.createGetJournalEntryByExternalIDRequest(externalID);
    const response = await this.callAPI(request, ctx);
    // @ts-expect-error TS2322
    if (response.data.length === 0) return null;
    return IntacctDataConverters.convertGetJournalEntryByIDResponse(response, false);
  }

  /**
   * Gets a journal entry by its ID
   * @param journalEntryID    The ID/record number of the journal entry
   * @param ctx               CID context object
   * @returns a journal entry object that can be updated
   */
  async getJournalEntryByID(journalEntryID: number, ctx: IContext): Promise<JournalEntryUpdate> {
    assert(journalEntryID, "Missing journalEntryID.");
    assert("ctx", "Missing ctx.");

    const request = IntacctRequests.createGetJournalEntryByIDRequest(journalEntryID);

    return await Utils.retry(
      async () => {
        const response = await this.callAPI(request, ctx);

        if (!response.data.length) {
          await Utils.wait(5000);
          throw new Error("No journalEntry fetched from Intacct ERP");
        }

        return IntacctDataConverters.convertGetJournalEntryByIDResponse(response);
      },
      () => true,
      5,
    );
  }

  /**
   * Gets journal entries by their external IDs
   * @param externalIDs    The external ID/document number of the journal entries
   * @param ctx               CID context object
   * @returns a journal entry objects that can be updated
   */
  async queryJournalEntriesByExternalIDs(
    externalIDs: string[],
    ctx: IContext,
  ): Promise<Record<string, JournalEntryUpdate>> {
    assert(externalIDs, "Missing externalIDs.");
    assert("ctx", "Missing ctx.");

    const request = IntacctRequests.createQueryJournalEntriesByExternalIDsRequest(externalIDs);
    const response = await this.callAPI(request, ctx);
    return IntacctDataConverters.convertQueryJournalEntriesByExternalIDsResponse(response);
  }

  /**
   * Creates AP Bill
   * @param APBill
   * @param ctx
   * @returns
   */
  async createPostAPBillRequest(APBill: IAPBill, ctx: IContext) {
    assert(APBill, "Missing APBill.");
    assert(ctx, "Missing ctx.");

    const createAPBillRequest = IntacctRequests.createAPBill(APBill);
    const response = await this.callAPI(createAPBillRequest, ctx);
    return IntacctDataConverters.convertCreateAPBillResponse(response);
  }

  /**
   * Gets the recordNumber and APPBillLines array to pass to createPostAPBillUpdateRequest function.
   * @param recordNumber
   * @param APBillLines
   * @param ctx
   * @returns
   */
  async updateAPBill(
    ctx: IContext,
    {
      recordNumber,
      APBillLines,
      approved,
    }: { APBillLines: IAPBillLine[] | null; recordNumber: number; approved?: boolean },
  ) {
    assert(recordNumber, "Missing recordNumber.");
    assert(ctx, "Missing ctx.");
    assert(APBillLines, "Missing APBillLines.");

    const createAPBillRequest = IntacctRequests.createPostAPBillUpdateRequest(
      recordNumber,
      APBillLines,
      approved,
    );
    const response = await this.callAPI(createAPBillRequest, ctx);
    return IntacctDataConverters.convertUpdateAPBillByIDResponse(response);
  }

  /**
   * Updates an existing journal entry
   * @param journalEntry          An updated journal entry object
   * @param ctx                   Center context object
   */
  async updateJournalEntry(journalEntry: JournalEntryUpdate, ctx: IContext) {
    assert(journalEntry, "Missing journalEntry.");
    assert(ctx, "Missing ctx.");

    return await this.callAPI(journalEntry, ctx);
  }

  static hasErrorCode(err: unknown, code: ERR_CODE, strictMatch = true) {
    const codeLowerCase = code.toLowerCase();
    const { ResponseException, ResultException } = IA.Exceptions;

    if (err instanceof ResponseException || err instanceof ResultException) {
      const { errors } = err;
      if (errors.length) {
        const action = strictMatch ? "every" : "some";
        return errors[action]((msg) => msg.toLowerCase().startsWith(codeLowerCase));
      }
    }

    if (err instanceof Error) {
      const action = strictMatch ? "startsWith" : "includes";
      const msgLowerCase = err.message.toLowerCase();
      return msgLowerCase?.[action](codeLowerCase);
    }

    return false;
  }

  static hasPermissionErrorCode(err: unknown) {
    const { ResponseException, ResultException } = IA.Exceptions;
    if (
      err instanceof Error ||
      err instanceof ResponseException ||
      err instanceof ResultException
    ) {
      return !!err.message.match(/[P]+[L]+\d+\d/g);
    }
    return false;
  }
}
