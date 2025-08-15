import assert from "assert";
import type {
  AbstractJournalEntry,
  JournalEntryCreate,
} from "@intacct/intacct-sdk/dist/Functions/GeneralLedger";

import type { IContext, IUser } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import type { IChange, IEmployeeIntacct } from "../../changelist/ChangeList";
import IntacctClient from "../../clients/IntacctClient";
import IntacctDataConverters from "../../clients/IntacctDataConverters";
import type { JournalEntryUpdate } from "../../clients/IntacctJournalEntryUpdate";
import IntacctRequests from "../../clients/IntacctRequests";
import Secrets from "../../clients/Secrets";
import { Users } from "../../clients/Users";
import type { IDimensionValues } from "../base/CenterDataFormat";
import { ClientCredentialsConnector } from "../base/ClientCredentialsConnector";
import { Connector } from "../base/Connector";
import type { IAccount } from "../base/IAccount";
import type { IConnectorInstanceConfig } from "../base/IConnectorInfo";
import type { ICostCenter } from "../base/ICostCenter";
import type { ISourceType } from "../base/ISourceType";
import { OAuthConnector } from "../base/OAuthConnector";
import { AuthError } from "../errors/AuthError";
import type { IAPBill } from "./IAPBill";
import type { IAPBillLine } from "./IAPBillLine";
import type { IDimensionResponseFromIntacct, IVendor } from "./IDimensionResponseFromIntacct";

const AUTH_PROP_COMPANY_ID = "companyID";
const AUTH_PROP_USER_ID = "userID";
const AUTH_PROP_USER_PASSWORD = "userPassword";
const AUTH_PROP_SENDER_ID = "senderID";
const AUTH_PROP_SENDER_PASSWORD = "senderPassword";
const DEFAULT_JOURNAL_SYMBOL = "GJ";
const KEY_INTACCT_DEV_CREDS = "connector.dev.intacct.credentials";

type CreateVendorBillHeaderInput = {
  billNumber: string;
  currency: string;
  dueDate: Date;
  exchangeRate: number;
  vendorID: string;
  approved?: boolean;
};

type CreateBillInput = {
  billNumber: string;
  change: IChange;
  vendorID: string;
  employeeId?: string;
  employees?: IEmployeeIntacct[];
  vendorBill?: IAPBill;
};

type GetMeAJournalEntryToWorkWithInput = {
  client: IntacctClient;
  externalID: string;
  postingDate: string;
  approved?: boolean;
};

type CreateJournalEntryHeaderInput = {
  externalID: string;
  postingDate: string;
  approved?: boolean;
};

export class IntacctERPConnectorV2 extends ClientCredentialsConnector {
  /**
   * Returns a value indicating if this specific connector version supports syncing dimensions.
   */
  isDimensionSyncSupported(): boolean {
    return true;
  }

  public async executeChange(change: IChange, ctx: IContext) {
    try {
      const userID = change?.data?.spender?.ID;
      const user = await Users.get(userID, ctx);
      change.data.spender.employeeID = user?.employeeID;

      switch (change.entityType) {
        case "expense": {
          await this.upsertExpense();
          break;
        }
        case "journalEntry": {
          if (change?.data?.isOOP) {
            await this.upsertJournalEntryForReimbursibleExpense(change, ctx);
          } else if (change?.data?.isPersonal) {
            await this.upsertJournalEntryForPersonalExpense(change, ctx);
          } else {
            await this.upsertJournalEntryForBusinessExpense(change, ctx);
          }

          break;
        }
        case "vendorBill": {
          await this.upsertBill(user, change, ctx);
          break;
        }
        default: {
          throw new Error(`Invalid entityType: ${change.entityType}`);
        }
      }
    } catch (err) {
      if (err instanceof AuthError) {
        await this.updateAllDimensionError(err, ctx);
      }
      throw err;
    }
  }

  /**
   * convertDimensionToCenterFormat converts dimension data from the format we receive from Intacct to
   * a generic format we can use to create Fields and Field Values in Center.
   * @param dimensionResponse data as it was received from Intacct
   * @param dimension name of the dimension we are converting
   * @returns dimensions data in common, Center format
   */
  public convertDimensionToCenterFormat(
    dimensionResponse: { data: Record<string, unknown>[]; numRemaining: number; resultId: string },
    dimensionID?: string,
    prependID?: boolean,
  ): IDimensionValues {
    assert(
      IntacctERPConnectorV2.isIDimensionResponseFromIntacct(dimensionResponse),
      "expected Intacct to send a dimension list",
    );

    const { data, numRemaining, resultId } = dimensionResponse;
    const lastPage = numRemaining === 0;
    const paginationMeta = lastPage ? {} : { resultId };
    // @ts-expect-error TS2322
    const dimensionValues: IDimensionValues = { lastPage, paginationMeta, values: [] };

    for (const dimension of data) {
      // @ts-expect-error TS2538
      const externalID: string = dimension[dimensionID];
      const name = prependID ? Connector.prependID(externalID, dimension.NAME) : dimension.NAME;
      const isDeleted = dimension.STATUS !== "active";

      dimensionValues.values.push({ name, externalID, isDeleted });
    }

    return dimensionValues;
  }

  /**
   * Disconnect from Intacct
   * @param ctx       Center context
   */
  async disconnect(ctx: IContext) {
    const key = OAuthConnector.getKeyForUserOAuthToken(ctx, this.connectorInfo.type);
    await Secrets.delete(key, ctx);
    await super.disconnect(ctx);
  }

  public async validateCredentials(
    credentials: Record<string, string>,
    ctx: IContext,
  ): Promise<Record<string, string>> {
    ctx.logger.verbose("Verifying credentials with Intacct...");
    const developerCredentials = await Secrets.get(KEY_INTACCT_DEV_CREDS, ctx);
    const senderID = developerCredentials[AUTH_PROP_SENDER_ID];
    const senderPassword = developerCredentials[AUTH_PROP_SENDER_PASSWORD];
    const companyID = credentials[AUTH_PROP_COMPANY_ID];
    const userID = credentials[AUTH_PROP_USER_ID];
    const userPassword = credentials[AUTH_PROP_USER_PASSWORD];

    if (!companyID) {
      throw new Error("Invalid Intacct credentials: missing companyID");
    }
    if (!userID) {
      throw new Error("Invalid Intacct credentials: missing userID");
    }
    if (!userPassword) {
      throw new Error("Invalid Intacct credentials: missing userPassword");
    }

    // throws if the credentials are not valid
    await IntacctClient.getClient(ctx, {
      senderID,
      senderPassword,
      companyID,
      entityID: null,
      userID,
      userPassword,
    });

    ctx.logger.verbose("Credentials verified successfully.");

    return credentials;
  }

  public async getDimensionValuesFromERP(sourceType: ISourceType, ctx: IContext) {
    try {
      ctx.logger.verbose("In IntacctERPConnectorV2.getDimensionValuesFromERP()");

      const { senderID, senderPassword, companyID, userID, userPassword } =
        await this.getERPCredentials(ctx);

      const lastSyncCheck = sourceType.lastSyncCheck ?? null;
      ctx.logger.info(`Last sync check: ${lastSyncCheck}`);

      const client = await IntacctClient.getClient(ctx, {
        senderID,
        senderPassword,
        companyID,
        entityID: null,
        userID,
        userPassword,
      });
      const dimension = IntacctERPConnectorV2.translateIntacctDimensionType(sourceType.sourceType);
      const { paginationMeta } = sourceType;
      const resultId = paginationMeta?.resultId;
      const shouldPrependID = Connector.shouldPrependID(sourceType);
      const response = resultId
        ? await client.getMoreDimensionValues(resultId, ctx)
        : await client.getDimensionValuesSince(
            dimension,
            // @ts-expect-error TS2345
            lastSyncCheck,
            this.erpPageSize,
            ctx,
          );

      return this.convertDimensionToCenterFormat(response, dimension.id, shouldPrependID);
    } catch (error) {
      // @ts-expect-error TS18046
      ctx.logger.error(`Get ERP Dimension value Intacct ${error.message}`, { error });

      throw error;
    }
  }

  /**
   * Gets all general ledger accounts (expense types) from Intacct for the GET /accounts endpoint
   * @param ctx           Center context
   * @returns an array of Intacct general ledger accounts
   */
  async getAccounts(ctx: IContext): Promise<IAccount[]> {
    try {
      const { senderID, senderPassword, companyID, userID, userPassword } =
        await this.getERPCredentials(ctx);

      ctx.logger.verbose("Getting all general ledger accounts from Intacct...");
      const client = await IntacctClient.getClient(ctx, {
        senderID,
        senderPassword,
        companyID,
        entityID: null,
        userID,
        userPassword,
      });
      return await client.getAllAccounts(ctx);
    } catch (error) {
      ctx.logger.error(
        // @ts-expect-error TS18046
        `Error when getting general ledger accounts (Expense Types) from Intacct ERP  ${error.message}`,
        { error },
      );
      throw error;
    }
  }

  /**
   * Gets all departments (cost centers) from Intacct for the GET /costcenters endpoint
   * @param ctx           Center context
   * @returns an array of Intacct departments
   */
  async getCostCenters(ctx: IContext): Promise<ICostCenter[]> {
    try {
      const { senderID, senderPassword, companyID, userID, userPassword } =
        await this.getERPCredentials(ctx);

      ctx.logger.verbose("Getting all departments from Intacct...");
      const client = await IntacctClient.getClient(ctx, {
        senderID,
        senderPassword,
        companyID,
        entityID: null,
        userID,
        userPassword,
      });
      return await client.getAllDepartments(ctx);
    } catch (error) {
      ctx.logger.error(
        // @ts-expect-error TS18046
        `Error when getting departments (Cost Centers) from Intacct ERP ${error.message}`,
        { error },
      );
      throw error;
    }
  }

  /**
   * Gets all credentials required to make API calls with Intacct.
   * @param ctx           Center context object
   * @returns Intacct developer and customer ERP credentials
   */
  async getERPCredentials(ctx: IContext): Promise<{
    companyID: string;
    senderID: string;
    senderPassword: string;
    userID: string;
    userPassword: string;
  }> {
    // The super class gets the customers credentials, so it gets called here. It is then combined
    // with the Center developer credentials for Intacct.
    const companySecrets = await super.getERPCredentials(ctx);

    const { companyID, userID, userPassword } = companySecrets;
    ctx.logger.verbose(
      `Customer's Intacct credentials retrieved successfully. Company ID: ${companyID}`,
    );

    //Load Center's developer credentials for Intacct from Secrets Manager.
    const intacctSecrets = await Secrets.get(KEY_INTACCT_DEV_CREDS, ctx);
    const { senderID, senderPassword } = intacctSecrets;
    ctx.logger.verbose(
      `Intacct developer credentials retrieved successfully. Sender ID: ${senderID}`,
    );

    if (!companyID) {
      throw new Error("Misconfigured Intacct credentials: missing companyID");
    }
    if (!userID) {
      throw new Error("Misconfigured Intacct credentials: missing userID");
    }
    if (!userPassword) {
      throw new Error("Misconfigured Intacct credentials: missing userPassword");
    }

    return {
      senderID,
      senderPassword,
      companyID,
      userID,
      userPassword,
    };
  }

  /**
   * Creates an external ID for use with journal entries and vendor bills.
   * @param change A single change from a change set
   * @param source
   * @returns An external ID unique to the subsidiary and posting date/time
   */
  static createExternalID(change: IChange, source: string): string {
    assert(change, "Missing change.");
    assert(source, "Missing source.");

    return IntacctERPConnectorV2.createExternalIDByPostingDate(change?.data?.postingDate, source);
  }

  static createExternalIDByPostingDate(postingDate: string, source: string): string {
    const dateTime = postingDate.replace(/-|:|T|Z|\./g, "");
    return `${dateTime}${source}`;
  }

  /**
   * Returns an external ID for the specified custom field name.
   * @param change
   * @param customFieldName
   * @returns An external ID for the custom field
   */
  static getCustomFieldValue(change: IChange, customFieldName: string): string | undefined {
    const customFields = change?.data?.customFields ?? null;
    if (customFields && customFieldName) {
      return customFields[customFieldName];
    }
  }

  /**
   * Gets the full text for a memo field on a journal entry credit line
   * @param change A single change from a change set
   */
  public static getCreditMemo(change: IChange) {
    if (change.data.creditMemo) {
      return change.data.creditMemo;
    }

    return "CenterCard Expenses";
  }

  /**
   * Gets the full text for a memo field on a journal entry debit line
   * @param change A single change from a change set
   */
  public static getDebitMemo(change: IChange) {
    if (change.data.debitMemo) {
      return change.data.debitMemo;
    }

    const businessPurpose = change?.data?.businessPurpose;
    const merchantName = change?.data?.merchantName;
    const spender = change?.data?.spender;

    assert(spender, "Missing spender.");
    assert(merchantName, "Missing merchantName.");
    assert(businessPurpose, "Missing businessPurpose.");

    return `${spender.firstName} ${spender.lastName} - ${merchantName} - ${businessPurpose}`;
  }

  /**
   * Because NetSuite updates source types more often, and because users can add source types,
   * it's important, when checking source types, to make sure that we still have an up-to-date
   * version. Here we override getSourceTypes, so it retrieves them from DynamoDB.
   * @param ctx
   * @returns
   */
  public async getSourceTypes(ctx: IContext): Promise<ISourceType[]> {
    const response = await getDBClient(ctx).get<IConnectorInstanceConfig>("ConnectorInstances", {
      ID: this.getID(),
    });
    const { sourceTypes } = response;

    return sourceTypes || [];
  }

  /**
   * Creates or updates a bill/invoice in the ERP system
   * NOTE: This method is an IO function. Do not unit test.
   * @param user
   * @param change
   * @param ctx
   */
  public async upsertBill(user: IUser, change: IChange, ctx: IContext) {
    //client to call
    const { senderID, senderPassword, companyID, userID, userPassword } =
      await this.getERPCredentials(ctx);
    const entityID = change.data.customFields?.entity || null;
    const client = await IntacctClient.getClient(ctx, {
      senderID,
      senderPassword,
      companyID,
      entityID,
      userID,
      userPassword,
    });

    const { spender, approved } = change.data;
    const vendor = await this.getVendorByName(spender.name, ctx, client);

    let vendorId: string | undefined;
    if (vendor) {
      vendorId = vendor.VENDORID;
      ctx.logger.info("Vendor exists: ", { vendorId });
    } else {
      ctx.logger.info("Creating new vendor.", { name: spender.name || "<EMPTY>" });
      vendorId = await IntacctERPConnectorV2.createVendor(spender.name, ctx, client);
      ctx.logger.info("New vendor created:", { vendorId });
    }

    let vendorBillToAdd: IAPBill | null = null;
    let response = "";

    const billNumber = IntacctERPConnectorV2.createExternalID(change, "VB") + vendorId;

    ctx.logger.info(`Looking for Vendor Bill by bill number ${billNumber}...`);
    const vendorBill = await this.getVendorBillByBillNumber(billNumber, ctx, client);
    const allEmployees: IEmployeeIntacct[] = await client.getAllEmployees(ctx);

    if (vendorBill) {
      ctx.logger.info("Vendor bill found.");
      vendorBillToAdd = IntacctERPConnectorV2.createBill({
        change,
        // @ts-expect-error TS2345
        vendorID: vendorId,
        billNumber,
        vendorBill: vendorBill as unknown as IAPBill,
        employeeId: user?.employeeID,
        employees: allEmployees,
      });

      response = await client.updateAPBill(ctx, {
        recordNumber: vendorBill.recordNumber,
        APBillLines: vendorBillToAdd.lines,
        approved,
      });
    } else {
      ctx.logger.info("Vendor bill not found.");
      vendorBillToAdd = IntacctERPConnectorV2.createBill({
        change,
        // @ts-expect-error TS2345
        vendorID: vendorId,
        billNumber,
        vendorBill,
        employeeId: user?.employeeID,
        employees: allEmployees,
      });
      response = await client.createPostAPBillRequest(vendorBillToAdd, ctx);
    }

    if (response) return;
    IntacctERPConnectorV2.bubbleFirstError();
  }

  public static bubbleFirstError() {
    throw new Error("Request failed");
  }

  /**
   * Creates empty header for a Vendor
   * @param spenderName
   * @returns
   */
  static createVendorHeader(spenderName: string) {
    assert(spenderName, "Missing spenderName.");

    const vendor = {
      vendorName: spenderName,
      printAs: spenderName,
    };

    return vendor;
  }

  /**
   * Creates a vendor
   * @param spenderName
   * @param ctx
   * @param client
   * @returns
   */
  public static async createVendor(
    spenderName: string,
    ctx: IContext,
    client: IntacctClient,
  ): Promise<string | undefined> {
    assert(spenderName, "Missing spenderName.");

    const vendor = IntacctERPConnectorV2.createVendorHeader(spenderName);
    const response = await client.createVendor(vendor, ctx);
    ctx.logger.info("createAPVendor response", { response: response || "<EMPTY>" });
    return response;
  }

  /**
   * Gets a vendor bill by bill number
   * @param billNumber
   * @param ctx
   * @param client
   * @returns
   */
  public async getVendorBillByBillNumber(billNumber: string, ctx: IContext, client: IntacctClient) {
    assert(billNumber, "Missing billNumber.");
    assert(ctx, "Missing ctx.");

    const response = await client.getAPBillByBillNumber(billNumber, ctx);
    ctx.logger.info("getVendorBill response", { response: response || "<EMPTY>" });
    return response;
  }

  /**
   * Creates empty header for a Vendor Bill
   * @param vendorID
   * @param currency
   * @param exchangeRate
   * @param dueDate
   * @param billNumber
   * @returns
   */
  static createVendorBillHeader({
    vendorID,
    currency,
    exchangeRate,
    dueDate,
    billNumber,
    approved,
  }: CreateVendorBillHeaderInput) {
    assert(vendorID, "Missing vendorID.");
    assert(currency, "Missing currency.");
    assert(exchangeRate, "Missing exchangeRate.");
    assert(dueDate, "Missing dueDate.");

    const vendorBill: IAPBill = {
      vendorId: vendorID,
      baseCurrency: currency,
      transactionCurrency: currency,
      exchangeRateValue: exchangeRate,
      exchangeRateDate: dueDate,
      dueDate,
      transactionDate: dueDate,
      glPostingDate: dueDate,
      billNumber,
      approved,
      lines: [],
    };

    return vendorBill;
  }

  /**
   * Creates a bill to be passed to the ERP system.
   * @param change
   * @param vendorID
   * @param billNumber
   * @param vendorBill
   * @param employeeId
   * @param employees
   * @returns
   */
  public static createBill({
    change,
    vendorID,
    billNumber,
    vendorBill,
    employeeId,
    employees,
  }: CreateBillInput) {
    assert(change, "Missing change.");
    assert(vendorID, "Missing vendorID.");

    const { amount: rawAmount, postingDate, expenseAccount, costCenter } = change?.data ?? {};

    const amount = rawAmount / 100;
    const dueDate = new Date(IntacctDataConverters.removeTimeZone(postingDate));
    const currency = "USD"; //Always "USD";
    const exchangeRate = 1; //Always 1;
    const locationId = IntacctERPConnectorV2.getCustomFieldValue(change, "locations");
    const projectId = IntacctERPConnectorV2.getCustomFieldValue(change, "projects");
    const classId = IntacctERPConnectorV2.getCustomFieldValue(change, "classes");
    const customerId = IntacctERPConnectorV2.getCustomFieldValue(change, "customers");

    const memoFormatedForIntacct = IntacctERPConnectorV2.getDebitMemo(change);
    const employee = employees?.find((e: IEmployeeIntacct) => e.ID === employeeId);

    assert(expenseAccount.code, "Missing expenseAccount.code.");

    const line: IAPBillLine = {
      glAccountNumber: expenseAccount.code,
      departmentNumber: costCenter?.externalID ?? null,
      transactionAmount: amount,
      locationId: locationId ?? null,
      projectId: projectId ?? null,
      vendorId: vendorID,
      classId: classId ?? null,
      customerId: customerId ?? null,
      memo: memoFormatedForIntacct,
      employeeId: employee?.ID ?? null,
    };

    let adjustedVendorBill = vendorBill;

    if (adjustedVendorBill) {
      adjustedVendorBill.lines = [];
    } else {
      adjustedVendorBill = IntacctERPConnectorV2.createVendorBillHeader({
        vendorID,
        currency,
        exchangeRate,
        dueDate,
        billNumber,
        approved: change.data.approved,
      });
    }

    adjustedVendorBill.lines.push(line);

    return adjustedVendorBill;
  }

  /**
   * Get vendor by vendor name
   * @param vendorName
   * @param ctx
   * @param client
   * @returns
   */
  public async getVendorByName(
    vendorName: string,
    ctx: IContext,
    client: IntacctClient,
  ): Promise<IVendor | undefined> {
    assert(vendorName, "Missing vendorName.");
    assert(ctx, "Missing ctx.");

    const response = await client.getAPVendorByVendorName(vendorName, ctx);
    return response;
  }

  /**
   * Creates or updates an expense in the ERP system
   * NOTE: This method is an IO function. Do not unit test.
   */
  public upsertExpense(): Promise<void> {
    throw new Error("Not implemented.");
  }

  private static isIDimensionResponseFromIntacct(response: {
    data: Record<string, unknown>[];
    numRemaining: number;
    resultId: string;
  }): response is IDimensionResponseFromIntacct {
    if (response.data.length === 0) return true;
    else if (!response.data?.[0]?.NAME) return false;
    else if (!response.data?.[0]?.STATUS) return false;
    return true;
  }

  /**
   * translateIntacctDimensionType fixes a specific (and annoying) issue we have where dimension names
   * are pluralized in Intacct v1, but need to be singular in v2+. Because we are using the same connector,
   * this has to be corrected outside the connector.
   *
   * This function should return fixed dimension names if it receives an affected one, and it should just pass
   * the dimension name back, unchanged, otherwise.
   * @param dimension the name of the dimension
   * @returns either a fixed dimension name, or the name passed in
   */
  public static translateIntacctDimensionType(dimension: string): { id: string; name: string } {
    switch (dimension.toUpperCase()) {
      case "CUSTOMERS":
        return { name: "CUSTOMER", id: "CUSTOMERID" };
      case "PROJECTS":
        return { name: "PROJECT", id: "PROJECTID" };
      case "VENDORS":
        return { name: "VENDOR", id: "VENDORID" };
      case "CLASSES":
        return { name: "CLASS", id: "CLASSID" };
      case "LOCATIONS":
        return { name: "LOCATION", id: "LOCATIONID" };
      case "ENTITY":
        return { name: "LOCATIONENTITY", id: "LOCATIONID" };
      default:
        // Either this is a new dimension that is unaffected by the issue with dimension names in v1, or we
        // fixed dimensions names for new connectors, and it's already correctly named! Either way, we can just
        // pass it back after making sure it's capitalized.
        return { name: dimension.toUpperCase(), id: `${dimension.toUpperCase()}ID` };
    }
  }

  /**
   * Creates a new journal entry object
   * @param externalID            The external ID you wish to set on the journal entry
   * @param postingDate           The posting date for the journal entry
   * @param approved              The journal entry state
   * @returns a journal entry object that can be updated before sending to Intacct
   */
  public static createJournalEntryHeader({
    externalID,
    postingDate,
    approved,
  }: CreateJournalEntryHeaderInput): JournalEntryCreate {
    assert(externalID, "Missing externalID.");
    assert(postingDate, "Missing postingDate.");

    const journalEntry = IntacctRequests.createCreateJournalEntryRequest();
    journalEntry.journalSymbol = DEFAULT_JOURNAL_SYMBOL;
    journalEntry.postingDate = new Date(IntacctDataConverters.removeTimeZone(postingDate));
    journalEntry.referenceNumber = externalID;
    journalEntry.description = "Centercard Expenses";
    journalEntry.action = approved ? "Posted" : "Draft";
    journalEntry.lines = [];
    return journalEntry;
  }

  /**
   * Updates a journal entry specifically for business expenses
   * @param journalEntry          The journal entry object to be modified
   * @param change                The change from the changeset
   * @param employees				All employees from Sage Intacct
   * @returns the modified journal entry object
   */
  public static updateJournalEntryForBusinessExpense(
    journalEntry: AbstractJournalEntry,
    change: IChange,
    employees: IEmployeeIntacct[],
  ): AbstractJournalEntry {
    assert(journalEntry, "Missing journalEntry.");
    assert(change, "Missing change.");

    const amount = change?.data?.amount / 100;
    const costCenterExternalID = change?.data?.costCenter?.externalID;
    const creditMemo = IntacctERPConnectorV2.getCreditMemo(change);
    const currencyCode = "USD";
    const expenseAccount = change?.data?.expenseAccount;
    const employeeID = change?.data?.spender?.employeeID;
    const locationID = IntacctERPConnectorV2.getCustomFieldValue(change, "locations");
    const debitMemo = IntacctERPConnectorV2.getDebitMemo(change);
    const classId = IntacctERPConnectorV2.getCustomFieldValue(change, "classes");
    const projectId = IntacctERPConnectorV2.getCustomFieldValue(change, "projects");
    const customerId = IntacctERPConnectorV2.getCustomFieldValue(change, "customers");
    const vendorId = IntacctERPConnectorV2.getCustomFieldValue(change, "vendors");
    const paymentAccount = change?.data.paymentAccount;
    const employee = employees?.find((e: IEmployeeIntacct) => e.ID === employeeID);

    //Intacct doesn't have explicit debit & credit lines. Instead, you set the TR_TYPE field
    //on the line item. You set it to 1 for debit, or -1 for credit.
    //The SDK, however, doesn't expose the property, so you must set the amount to negative
    //for a credit line:
    //
    //From https://developer.intacct.com/api/general-ledger/journal-entries/#create-journal-entry
    //
    //      TR_TYPE	Required	string	Transaction type. 1 for Debit, otherwise -1 for Credit.
    //
    const creditLine = IntacctRequests.createJournalEntryLine();
    creditLine.glAccountNumber = paymentAccount.code;
    creditLine.transactionAmount = -amount;
    creditLine.transactionCurrencyCode = currencyCode;
    creditLine.memo = creditMemo;
    if (classId) creditLine.classId = classId;
    if (projectId) creditLine.projectId = projectId;
    if (customerId) creditLine.customerId = customerId;
    if (vendorId) creditLine.vendorId = vendorId;
    if (locationID) creditLine.locationId = locationID;
    if (employee) creditLine.employeeId = employee.ID;
    if (costCenterExternalID) creditLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(creditLine);

    const debitLine = IntacctRequests.createJournalEntryLine();
    debitLine.glAccountNumber = expenseAccount.code;
    debitLine.transactionAmount = amount;
    debitLine.transactionCurrencyCode = currencyCode;
    if (classId) debitLine.classId = classId;
    if (projectId) debitLine.projectId = projectId;
    if (customerId) debitLine.customerId = customerId;
    if (vendorId) debitLine.vendorId = vendorId;
    debitLine.memo = debitMemo;
    if (locationID) debitLine.locationId = locationID;
    if (employee) debitLine.employeeId = employee.ID;
    if (costCenterExternalID) debitLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(debitLine);

    return journalEntry;
  }

  /**
   * Updates a journal entry specifically for personal expenses
   * @param journalEntry          The journal entry object to be modified
   * @param change                The change from the changeset
   * @param employees                All employees from Sage Intacct
   * @returns the modified journal entry object
   */
  public static updateJournalEntryForPersonalExpense(
    journalEntry: AbstractJournalEntry,
    change: IChange,
    employees: IEmployeeIntacct[],
  ): AbstractJournalEntry {
    assert(journalEntry, "Missing journalEntry.");
    assert(change, "Missing change.");

    const amount = change?.data?.amount / 100;
    const costCenterExternalID = change?.data?.costCenter?.externalID;
    const creditMemo = IntacctERPConnectorV2.getCreditMemo(change);
    const currencyCode = "USD";
    const expenseAccount = change?.data?.expenseAccount;
    const employeeID = change?.data?.spender?.employeeID;
    const locationID = IntacctERPConnectorV2.getCustomFieldValue(change, "locations");
    const debitMemo = IntacctERPConnectorV2.getDebitMemo(change);
    const classId = IntacctERPConnectorV2.getCustomFieldValue(change, "classes");
    const projectId = IntacctERPConnectorV2.getCustomFieldValue(change, "projects");
    const vendorId = IntacctERPConnectorV2.getCustomFieldValue(change, "vendors");
    const customerId = IntacctERPConnectorV2.getCustomFieldValue(change, "customers");
    const paymentAccount = change?.data?.paymentAccount;
    const employee = employees.find((e: IEmployeeIntacct) => e.ID === employeeID);

    //Intacct doesn't have explicit debit & credit lines. Instead, you set the TR_TYPE field
    //on the line item. You set it to 1 for debit, or -1 for credit.
    //The SDK, however, doesn't expose the property, so you must set the amount to negative
    //for a credit line:
    //
    //From https://developer.intacct.com/api/general-ledger/journal-entries/#create-journal-entry
    //
    //      TR_TYPE	Required	string	Transaction type. 1 for Debit, otherwise -1 for Credit.
    //
    const creditLine = IntacctRequests.createJournalEntryLine();
    creditLine.glAccountNumber = paymentAccount.code;
    creditLine.transactionAmount = -amount;
    creditLine.transactionCurrencyCode = currencyCode;
    creditLine.memo = creditMemo;
    if (classId) creditLine.classId = classId;
    if (projectId) creditLine.projectId = projectId;
    if (customerId) creditLine.customerId = customerId;
    if (locationID) creditLine.locationId = locationID;
    if (vendorId) creditLine.vendorId = vendorId;
    if (employee) creditLine.employeeId = employee.ID;
    if (costCenterExternalID) creditLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(creditLine);

    const debitLine = IntacctRequests.createJournalEntryLine();
    debitLine.glAccountNumber = expenseAccount.code;
    debitLine.transactionAmount = amount;
    debitLine.transactionCurrencyCode = currencyCode;
    debitLine.memo = debitMemo;
    if (classId) debitLine.classId = classId;
    if (projectId) debitLine.projectId = projectId;
    if (customerId) debitLine.customerId = customerId;
    if (locationID) debitLine.locationId = locationID;
    if (vendorId) debitLine.vendorId = vendorId;
    if (employee) debitLine.employeeId = employee.ID;
    if (costCenterExternalID) debitLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(debitLine);

    return journalEntry;
  }

  /**
   * Updates a journal entry specifically for reimbursable expenses
   * @param journalEntry          The journal entry object to be modified
   * @param change                The change from the changeset
   * @param employees				All employees from Sage Intacct
   * @returns the modified journal entry object
   */
  public static updateJournalEntryForReimbursibleExpense(
    journalEntry: AbstractJournalEntry,
    change: IChange,
    employees: IEmployeeIntacct[],
  ): AbstractJournalEntry {
    assert(journalEntry, "Missing journalEntry.");
    assert(change, "Missing change.");
    const amount = change?.data?.amount / 100;
    const costCenterExternalID = change?.data?.costCenter?.externalID;
    const creditMemo = IntacctERPConnectorV2.getCreditMemo(change);
    const currencyCode = "USD";
    const expenseAccount = change?.data?.expenseAccount;
    const locationID = IntacctERPConnectorV2.getCustomFieldValue(change, "locations");
    const paymentAccount = change?.data?.paymentAccount;
    const employeeID = change?.data?.spender?.employeeID;
    const classId = IntacctERPConnectorV2.getCustomFieldValue(change, "classes");
    const projectId = IntacctERPConnectorV2.getCustomFieldValue(change, "projects");
    const vendorId = IntacctERPConnectorV2.getCustomFieldValue(change, "vendors");
    const customerId = IntacctERPConnectorV2.getCustomFieldValue(change, "customers");
    const debitMemo = IntacctERPConnectorV2.getDebitMemo(change);
    const employee = employees.find((e: IEmployeeIntacct) => e.ID === employeeID);

    //Intacct doesn't have explicit debit & credit lines. Instead, you set the TR_TYPE field
    //on the line item. You set it to 1 for debit, or -1 for credit.
    //The SDK, however, doesn't expose the property, so you must set the amount to negative
    //for a credit line:
    //
    //From https://developer.intacct.com/api/general-ledger/journal-entries/#create-journal-entry
    //
    //      TR_TYPE	Required	string	Transaction type. 1 for Debit, otherwise -1 for Credit.
    //
    const creditLine = IntacctRequests.createJournalEntryLine();
    creditLine.glAccountNumber = paymentAccount.code;
    creditLine.transactionAmount = -amount;
    creditLine.transactionCurrencyCode = currencyCode;
    creditLine.memo = creditMemo;
    if (classId) creditLine.classId = classId;
    if (projectId) creditLine.projectId = projectId;
    if (customerId) creditLine.customerId = customerId;
    if (locationID) creditLine.locationId = locationID;
    if (vendorId) creditLine.vendorId = vendorId;
    if (employee) creditLine.employeeId = employee.ID;
    if (costCenterExternalID) creditLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(creditLine);

    const debitLine = IntacctRequests.createJournalEntryLine();
    debitLine.glAccountNumber = expenseAccount.code;
    debitLine.transactionAmount = amount;
    debitLine.transactionCurrencyCode = currencyCode;
    debitLine.memo = debitMemo;
    if (classId) debitLine.classId = classId;
    if (projectId) debitLine.projectId = projectId;
    if (customerId) debitLine.customerId = customerId;
    if (locationID) debitLine.locationId = locationID;
    if (vendorId) debitLine.vendorId = vendorId;
    if (employee) debitLine.employeeId = employee.ID;
    if (costCenterExternalID) debitLine.departmentId = costCenterExternalID;
    journalEntry.lines.push(debitLine);

    return journalEntry;
  }

  /**
   * Creates or updates a journal entry for a business expense in the ERP system.
   * NOTE: This method is an IO function. Do not unit test.
   * @param change                The change from the changeset
   * @param ctx                   Center context
   */
  public async upsertJournalEntryForBusinessExpense(change: IChange, ctx: IContext) {
    ctx.logger.verbose("Start upsertJournalEntryForBusinessExpense()");

    assert(change, "Missing change.");
    assert(ctx, "Missing ctx.");

    const externalID = IntacctERPConnectorV2.createExternalID(change, "BE");

    const { senderID, senderPassword, companyID, userID, userPassword } =
      await this.getERPCredentials(ctx);
    const entityID = change.data.customFields?.entity || null;
    const client = await IntacctClient.getClient(ctx, {
      senderID,
      senderPassword,
      companyID,
      entityID,
      userID,
      userPassword,
    });

    await IntacctERPConnectorV2.injectAccountCodes(client, change, ctx);

    let journalEntry = await IntacctERPConnectorV2.getMeAJournalEntryToWorkWith(ctx, {
      client,
      externalID,
      postingDate: change.data.postingDate,
      approved: change.data.approved,
    });
    ctx.logger.verbose("ORIGINAL JOURNAL ENTRY: ", { journalEntry });
    const allEmployees = await client.getAllEmployees(ctx);
    journalEntry = IntacctERPConnectorV2.updateJournalEntryForBusinessExpense(
      journalEntry,
      change,
      allEmployees,
    );
    ctx.logger.verbose("UPDATED JOURNAL ENTRY: ", { journalEntry });

    const response = await client.updateJournalEntry(journalEntry, ctx);
    return IntacctDataConverters.convertCreateJournalEntryResponse(response);
  }

  /**
   * Creates or updates a journal entry for a personal expense in the ERP system.
   * NOTE: This method is an IO function. Do not unit test.
   * @param change                The change from the changeset
   * @param ctx                   Center context
   */
  public async upsertJournalEntryForPersonalExpense(change: IChange, ctx: IContext) {
    ctx.logger.verbose("Start upsertJournalEntryForPersonalExpense()");

    assert(change, "Missing change.");
    assert(ctx, "Missing ctx.");

    const externalID = IntacctERPConnectorV2.createExternalID(change, "PE");

    const { senderID, senderPassword, companyID, userID, userPassword } =
      await this.getERPCredentials(ctx);
    const entityID = change.data.customFields?.entity || null;
    const client = await IntacctClient.getClient(ctx, {
      senderID,
      senderPassword,
      companyID,
      entityID,
      userID,
      userPassword,
    });

    await IntacctERPConnectorV2.injectAccountCodes(client, change, ctx);

    let journalEntry = await IntacctERPConnectorV2.getMeAJournalEntryToWorkWith(ctx, {
      client,
      externalID,
      postingDate: change.data.postingDate,
      approved: change.data.approved,
    });
    ctx.logger.verbose("ORIGINAL JOURNAL ENTRY: ", { journalEntry });
    const allEmployees = await client.getAllEmployees(ctx);
    journalEntry = IntacctERPConnectorV2.updateJournalEntryForPersonalExpense(
      journalEntry,
      change,
      allEmployees,
    );
    ctx.logger.verbose("UPDATED JOURNAL ENTRY: ", { journalEntry });

    const response = await client.updateJournalEntry(journalEntry, ctx);
    return IntacctDataConverters.convertCreateJournalEntryResponse(response);
  }

  /**
   * Creates or updates a journal entry for a reimbursable expense in the ERP system.
   * NOTE: This method is an IO function. Do not unit test.
   * @param change                The change from the changeset
   * @param ctx                   Center context
   */
  public async upsertJournalEntryForReimbursibleExpense(change: IChange, ctx: IContext) {
    ctx.logger.verbose("Start upsertJournalEntryForReimbursibleExpense()");

    assert(change, "Missing change.");
    assert(ctx, "Missing ctx.");

    const externalID = IntacctERPConnectorV2.createExternalID(change, "RE");

    const { senderID, senderPassword, companyID, userID, userPassword } =
      await this.getERPCredentials(ctx);

    const entityID = change.data.customFields?.entity || null;

    const client = await IntacctClient.getClient(ctx, {
      senderID,
      senderPassword,
      companyID,
      entityID,
      userID,
      userPassword,
    });

    await IntacctERPConnectorV2.injectAccountCodes(client, change, ctx);

    let journalEntry = await IntacctERPConnectorV2.getMeAJournalEntryToWorkWith(ctx, {
      client,
      externalID,
      postingDate: change.data.postingDate,
      approved: change.data.approved,
    });
    ctx.logger.verbose("ORIGINAL JOURNAL ENTRY: ", { journalEntry });
    const allEmployees = await client.getAllEmployees(ctx);
    journalEntry = IntacctERPConnectorV2.updateJournalEntryForReimbursibleExpense(
      journalEntry,
      change,
      allEmployees,
    );
    ctx.logger.verbose("UPDATED JOURNAL ENTRY: ", { journalEntry });

    const response = await client.updateJournalEntry(journalEntry, ctx);
    const recordNo = IntacctDataConverters.convertCreateJournalEntryResponse(response);
    const cache =
      IntacctERPConnectorV2.journalEntryCache[ctx.user.orgID]?.[change?.data?.postingDate];
    if (cache) {
      // Now when journalEntry is created/updated in ERP we can place it into cache
      journalEntry.recordNo = Number(recordNo);
      cache[externalID] = journalEntry;
    }
    return recordNo;
  }

  /**
   * Adds GL account codes onto GL accounts specified on the change, which don't always have codes
   * @param client                An instance of IntacctClient
   * @param change                A change from a changeset
   * @param ctx                   Center context
   */
  public static async injectAccountCodes(client: IntacctClient, change: IChange, ctx: IContext) {
    ctx.logger.verbose("Start injectAccountCodes()");

    let allAccounts: IAccount[] | null = null;
    if (!change.data.paymentAccount.code || !change.data.expenseAccount.code) {
      ctx.logger.verbose("Getting all accounts from Intacct...");
      allAccounts = await client.getAllAccounts(ctx);
      ctx.logger.info("Returned Accounts:", { allAccounts });

      if (!change.data.paymentAccount.code) {
        const { name } = change.data.paymentAccount;
        const { externalID } = change.data.paymentAccount;

        ctx.logger.warn(
          `GL account code missing on payment account ${name} (${externalID}). Please fix export configuration to avoid expensive call to Intacct API`,
        );
        const account = allAccounts?.find((acc) => acc.ID === externalID);
        if (account) {
          ctx.logger.verbose(
            `Setting code on payment account ${name} (${externalID}) to ${account.code}.`,
          );
          change.data.paymentAccount.code = account.code;
        } else {
          ctx.logger.warn(`Payment account ${name} (${externalID}) was not returned from the ERP.`);
        }
      }

      if (!change.data.expenseAccount.code) {
        const { name } = change.data.expenseAccount;
        const { externalID } = change.data.expenseAccount;

        ctx.logger.warn(
          `GL account code missing on expense account ${name} (${externalID}).. Please fix export configuration to avoid expensive call to Intacct API`,
        );
        const account = allAccounts?.find((acc) => acc.ID === externalID);
        if (account) {
          ctx.logger.verbose(
            `Setting code on expense account ${name} (${externalID}) to ${account.code}.`,
          );
          change.data.expenseAccount.code = account.code;
        } else {
          ctx.logger.warn(`Expense account ${name} (${externalID}) was not returned from the ERP.`);
        }
      }
    } else {
      ctx.logger.verbose("No accounts need GL account code injected.");
    }

    ctx.logger.verbose("End injectAccountCodes()");
  }

  // Cached journalEntries by orgID, postingDate and externalID
  // Note that posting date is selected when export is initiated and does not depend on expenses.
  // All changes for same export will have same posting date
  // Otherwise we would have to query journal entries during job creation and store them in the job record
  private static journalEntryCache: Record<
    string,
    Record<string, Record<string, JournalEntryUpdate>>
  > = {};

  /**
   * Gets an existing journal entry, or starts a new one
   * @param client                An instance of IntacctClient
   * @param externalID            The external ID for the journal entry
   * @param postingDate           The posting date from the change
   * @param approved              The approved from the change
   * @param ctx                   Center context
   * @returns a journal entry to modify
   */
  public static async getMeAJournalEntryToWorkWith(
    ctx: IContext,
    { client, externalID, postingDate, approved }: GetMeAJournalEntryToWorkWithInput,
  ): Promise<AbstractJournalEntry> {
    IntacctERPConnectorV2.journalEntryCache[ctx.user.orgID] ??= {};

    let cacheWasUpdated = false;
    if (!IntacctERPConnectorV2.journalEntryCache[ctx.user.orgID]?.[postingDate]) {
      const externalIDs = ["BE", "PE", "RE"].map((source) =>
        IntacctERPConnectorV2.createExternalIDByPostingDate(postingDate, source),
      );
      const cache = await client.queryJournalEntriesByExternalIDs(externalIDs, ctx);

      // @ts-expect-error TS2532
      IntacctERPConnectorV2.journalEntryCache[ctx.user.orgID][postingDate] = cache;
      cacheWasUpdated = true;
    }

    const cache = IntacctERPConnectorV2.journalEntryCache[ctx.user.orgID]?.[postingDate];

    // If journalEntry was already cached, use it from cache, because JE header does not change
    let journalEntry = cache?.[externalID];

    // If item is not in the cache and cache was not updated since previous call,
    // there is a chance that JE got created between the calls.
    if (!journalEntry && !cacheWasUpdated) {
      journalEntry = await client.getJournalEntryByExternalID(externalID, ctx);
      if (journalEntry) {
        // @ts-expect-error TS18048
        cache[externalID] = journalEntry;
      }
    }

    if (journalEntry) {
      ctx.logger.info(`Updating journal entry with external ID ${externalID}.`, journalEntry);

      // We have to load journal entry first because otherwise only last entry is visible in Sage Intacct UI.
      // Weirdly enough lines exist and reference JE in BATCHNO (until JE is updated again), but are not visible on JE. See CV3-21240
      journalEntry = await client.getJournalEntryByID(journalEntry.recordNo, ctx);

      // IMPORTANT! journalEntry in the cache is not an instance of JournalEntryUpdate class, so it can not be used in update call
      // Line above makes sure we create instance of JournalEntryUpdate class and not JournalEntryCreate or something else.
    } else {
      ctx.logger.info(`Creating a new journal entry with external ID ${externalID}.`);
      journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate,
        approved,
      });
    }

    return journalEntry;
  }
}
