import assert from "assert";
import Tokens from "csrf";
import _ from "lodash";

import {
  Utils as CIDUtils,
  Time,
  type Api,
  type IAddress,
  type IContext,
  type IUser,
} from "@core/common";
import { getDBClient } from "@core/dynamodb";

import type { IChange } from "../../changelist/ChangeList";
import { Organizations } from "../../clients/Organizations";
import { QuickBooksOnlineClient } from "../../clients/QuickBooksOnlineClient";
import QuicksBooksOnlineDataConverters from "../../clients/QuickBooksOnlineDataConverters";
import QuickBooksOnlineRequests from "../../clients/QuickBooksOnlineRequests";
import Secrets from "../../clients/Secrets";
import { Users } from "../../clients/Users";
import type { IHTTPRequest } from "../../clients/IHTTPRequest";
import Utils from "../../Utils";
import type { IDimensionValues } from "../base/CenterDataFormat";
import { Connector } from "../base/Connector";
import type { IAccessToken, IAccessTokenQBO } from "../base/IAccessToken";
import type {
  IConnectorConfig,
  IConnectorInfo,
  IConnectorInstanceConfig,
} from "../base/IConnectorInfo";
import type { IAllExportSettings, IInstanceExportSettings } from "../base/IImportExportSettings";
import type { ISourceType } from "../base/ISourceType";
import { OAuthConnector } from "../base/OAuthConnector";
import { State } from "../base/State";

const csrf = new Tokens();

const QBO_INVALID_CHARACTERS_REGEX = /[^a-z^A-Z^0-9[^\[\](),.?@&!#'~*_\-;+ ]+/gi;
const EMPTY_CHAR = "";

// QuickBooks Online specific interfaces
type IQBOCompanyInfo = {
  CompanyInfo: {
    NameValue: {
      Name: string;
      Value: string;
    }[];
  };
};

type IQBOBill = {
  CurrencyRef: { value: string };
  DocNumber: string;
  Line: {
    AccountBasedExpenseLineDetail: {
      AccountRef: { value: string };
      ClassRef?: { value: string };
    };
    Amount: number;
    Description: string;
    DetailType: string;
  }[];
  TxnDate: string;
  VendorRef: { name: string; value: string };
  DueDate?: string;
  Id?: string;
};

type IQBOJournalEntryLine = {
  Description: string;
  DetailType: string;
  JournalEntryLineDetail: {
    AccountRef: { value: string };
    PostingType: string;
    ClassRef?: { value: string };
    Entity?: { EntityRef: { value: string } };
  };
  Amount?: number;
};

type IQBOAccountBasedExpenseLine = {
  AccountBasedExpenseLineDetail: {
    AccountRef: { value: string };
    ClassRef?: { value: string };
  };
  Amount: number;
  Description: string;
  DetailType: "AccountBasedExpenseLineDetail";
};

type IQBOJournalEntry = {
  CurrencyRef: { value: string };
  DocNumber: string;
  Line: IQBOJournalEntryLine[];
  TxnDate: string;
  Id?: string;
};

type IQBOVendor = {
  Active: boolean;
  CompanyName: string;
  DisplayName: string;
  BillAddr?: { Line1: string };
  Id?: string;
  PrimaryEmailAddr?: { Address: string };
};

type IQBOPurchase = {
  AccountRef: { value: string };
  Credit: boolean;
  CurrencyRef: { value: string };
  DocNumber: string;
  EntityRef: { value: string };
  Line: IQBOAccountBasedExpenseLine[];
  PaymentType: string;
  TxnDate: string;
  Id?: string;
};

type IQBOEmployee = {
  Active: boolean;
  FamilyName: string;
  GivenName: string;
  PrimaryEmailAddr: { Address: string };
  Id?: string;
  PrimaryAddr?: {
    City: string;
    CountrySubDivisionCode: string;
    Line1: string;
    PostalCode: string;
    Line2?: string;
  };
};

type IQBOCustomer = {
  Active: boolean;
  CompanyName: string;
  DisplayName: string;
  PrimaryEmailAddr: { Address: string };
  Id?: string;
};

type IQBOAccount = {
  AccountType: string;
  AcctNum: string;
  Id: string;
  Name: string;
};

type IQBOClass = {
  Id: string;
  Name: string;
  ParentRef?: { value: string };
};

type IQBODepartment = {
  Active: boolean;
  Id: string;
  Name: string;
};

type IRefreshTokenRequest = {
  [key: string]: unknown;
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  token_type?: string;
};

type IQBOConnectorConfigComplete = IConnectorConfig & {
  exportSettings: IAllExportSettings<IInstanceExportSettings>;
  importSettings: {
    costCenters: {
      source: string;
    };
  };
  advancedSettings?: {
    exportReadyToPost: boolean;
    exportReviewed: boolean;
    exportSubmitted: boolean;
    exportUnsubmitted: boolean;
  };
};

type UpsertVendorInput = {
  companyID: string;
  displayName: string;
  emailAddress?: string;
};

export class QuickBooksOnlineConnector extends OAuthConnector {
  /**
   * Returns a value indicating if this specific connector version supports syncing dimensions.
   */
  isDimensionSyncSupported(): boolean {
    return false;
  }

  constructor(connectorInfo: IConnectorInfo) {
    super(connectorInfo);

    assert(connectorInfo.accessTokenURI, "accessTokenURI missing from connector info.");
    assert(connectorInfo.authorizationURI, "authorizationURI missing from connector info.");
    assert(connectorInfo.clientID, "clientID missing from connector info.");
    assert(connectorInfo.redirectURI, "redirectURI missing from connector info.");
    assert(connectorInfo.scopes, "scopes missing from connector info."); //Company ID is specific to QBO for now. If other ERPs require this from us,
    //then we can move this logic to the base class.
    const companyID = connectorInfo?.config?.companyID;
    if (companyID) _.set(this, "connectorInfo.config.companyID", companyID);
  }

  protected async callAPI(params: IHTTPRequest, ctx: IContext, suppressLogging = false) {
    let token = await this.getToken(ctx);

    const client = new QuickBooksOnlineClient(
      this.connectorInfo.apiBaseURI,
      this.connectorInfo.config?.companyID,
    );

    let response = await client.callAPI(ctx, { params, token, suppressLogging });
    if (response?.status === 401) {
      ctx.logger.verbose("Access token is expired."); //Get the current token from Secrets Manager before trying to refresh it, in case another process
      //already refreshed it for us. If it's the same as the token we started with, then it may not have been
      //refreshed. There's still a bit of a chance of a race condition, assuming another process is in the
      //middle of making an API call to refresh the token, however.
      const tokenFromSecretsManager = await this.getToken(ctx);
      if (tokenFromSecretsManager.access_token === token.access_token) {
        const result = await QuickBooksOnlineConnector.refreshToken(this.connectorInfo, token, ctx);
        if (result) token = result;
      }
      ctx.logger.verbose("Retrying API call...");
      _.set(params, "headers.authorization", `bearer ${token.access_token}`);
      response = await client.callAPI(ctx, { params, token, suppressLogging });
    }

    return response;
  }

  async executeChange(change: IChange, ctx: IContext) {
    const companyID = this.getCompanyID();

    switch (change.entityType) {
      case "expense": {
        await this.upsertPurchase(change, companyID, ctx);
        break;
      }
      case "journalEntry": {
        await this.upsertJournalEntry(change, companyID, ctx);
        break;
      }
      case "vendorBill": {
        await this.upsertBill(change, companyID, ctx);
        break;
      }
      default: {
        throw new Error("Invalid entityType.");
      }
    }
  }

  async getAccounts(ctx: IContext) {
    const allActiveAccounts = await this.queryAll<IQBOAccount>("Account", ctx);

    return (
      allActiveAccounts?.map((item) => ({
        ID: item.Id,
        code: item.AcctNum,
        name: item.Name,
        type: item.AccountType,
      })) ?? []
    );
  }

  async getBill(docNumber: string, vendorID: string, ctx: IContext) {
    assert(vendorID, "Missing vendorID");

    const response = await this.query(
      `SELECT * FROM bill WHERE VendorRef='${vendorID}' AND DocNumber = '${docNumber}' maxresults 1`,
      ctx,
    );
    if (response?.status !== 200) {
      ctx.logger.error("Error getting bills from QBO", { error: response?.data });
      throw new Error(response?.data.Fault.Error[0].Detail);
    }

    const bills = response?.data?.QueryResponse?.Bill ?? [];
    return bills.length === 0 ? null : bills[0];
  } // TODO: Implement this when we are ready to import custom dimensions from QBO.

  getDimensionValuesFromERP(): Promise<IDimensionValues> {
    throw new Error("Not implemented.");
  }

  getAuthorizationURL(landingPageURL: string, ctx: IContext): string {
    const config = structuredClone(this.connectorInfo);
    config.scopes = config.scopes.connect_to_quickbooks;

    const auth = super.getOAuthClient(config);

    const secret = csrf.secretSync();
    const antiForgeryToken = csrf.create(secret); //Set the state to the include QuickBooks and the anti-CSRF token.
    //QuickBooks will return it when issues an auth code.
    //We then need to verify the anti-CSRF token, and if valid,
    //use the type to get the proper connector.
    const state = State.create({
      orgID: ctx.user.orgID,
      erpType: this.getType(),
      antiForgeryToken,
      landingPageURL,
    }); //Build the full authorization URL, with all its components.

    return auth.code.getUri({ state });
  }

  async getClasses(ctx: IContext) {
    const allActiveClasses = await this.queryAll<IQBOClass>("Class", ctx); //Transform the data from QBO to Center format.
    //Refer to https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/class
    //for the structure of QBO Class entity.
    return allActiveClasses.map((item) => ({
      ID: item.Id,
      name: item.Name,
      parentID: item.ParentRef?.value,
    }));
  }

  getCompanyID() {
    return this.getConfig().companyID;
  }

  async getCompanyConfig(companyID: string, ctx: IContext): Promise<IQBOCompanyInfo> {
    const response = await this.callAPI(
      {
        method: "GET",
        url: `${companyID}/companyinfo/${this.getCompanyID()}`,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error("Error getting company information.", { error: response?.data });
      throw new Error("Error getting company information.");
    }

    return response.data as IQBOCompanyInfo;
  }

  async getCostCenters(ctx: IContext, queryParams?: Record<string, string>) {
    const validSources = ["class", "department", "location"];
    const costCenterSourceEntity: string = queryParams?.source ?? "class";
    if (!validSources.includes(costCenterSourceEntity))
      throw new Error("Invalid source. Value must be either class, department, or location.");

    ctx.logger.verbose(`Using QBO ${costCenterSourceEntity} entity to get cost centers.`);
    switch (costCenterSourceEntity) {
      case "class": {
        return await this.getClasses(ctx);
      }
      case "department": {
        return await this.getDepartments(ctx);
      }
      default: {
        return [];
      }
    }
  }

  async getCustomer(displayName: string, ctx: IContext) {
    //NOTE: QBO doesn't support query on the fields we would normally use (AcctNum and PrimaryEmailAddr)
    //to determine if an account exists. So we need to get all customers from QBO and then find the one with
    //the attributes that match.
    const response = await this.query(
      QuickBooksOnlineRequests.createGetCustomerQueryString(displayName),
      ctx,
    );
    const customers = QuicksBooksOnlineDataConverters.convertGetCustomerResponse(response);
    return customers.length === 0 ? null : customers[0];
  }

  async getDepartments(ctx: IContext) {
    const response = await this.query("select * from Department", ctx);
    if (response?.status !== 200) throw new Error("InvalidRequest");

    let items: IQBODepartment[] = response?.data?.QueryResponse?.Department ?? []; //Remove the inactive accounts.

    items = items.filter((item) => item.Active); //Transform the data from QBO to Center format.

    return items.map((item) => ({
      ID: item.Id,
      name: item.Name,
    }));
  }

  static getDocNumber(change: IChange): string {
    assert(change, "Missing change.");

    const baseDocNumber = change.data?.postingDate?.replace(/[-+:TZ.]/g, "");
    if (change.data?.splitID) {
      const splitSuffix = change.data.splitID.replace(/-/g, "").slice(0, 8);
      return `${baseDocNumber}_${splitSuffix}`;
    }
    return baseDocNumber;
  }

  static getExpenseID(change: IChange): string {
    // QBO only accepts DocNumbers up to 21 characters
    if (!change?.data?.expenseID) {
      throw new Error("Missing expenseID");
    }

    return change.data.expenseID.replace(/-|:|T|Z|\./g, "").slice(0, 21);
  }

  async getEmployee(user: IUser, ctx: IContext) {
    //NOTE: QBO doesn't support query on the fields we would normally use (AcctNum and PrimaryEmailAddr)
    //to determine if an account exists. So we need to get all customers from QBO and then find the one with
    //the attributes that match.
    const response = await this.query(
      QuickBooksOnlineRequests.createGetEmployeeQueryString(user.firstName, user.lastName),
      ctx,
    );
    const employees = QuicksBooksOnlineDataConverters.convertGetEmployeeResponse(response);
    return employees.length === 0 ? null : employees[0];
  }

  async getJournalEntry(docNumber: string, ctx: IContext) {
    const response = await this.query(
      `select * from JournalEntry where DocNumber = '${docNumber}'`,
      ctx,
    );
    if (response?.status !== 200) throw new Error("Error getting journal entry.");

    const count = response?.data?.QueryResponse?.JournalEntry?.length ?? 0;
    if (count === 0) return null;

    return response.data.QueryResponse.JournalEntry[0];
  }

  async getPurchase(docNumber: string, ctx: IContext) {
    const response = await this.query(
      `select * from Purchase where DocNumber = '${docNumber}'`,
      ctx,
    );
    if (response?.status !== 200) throw new Error("Error getting purchase.");

    const count = response?.data?.QueryResponse?.Purchase?.length ?? 0;
    if (count === 0) return null;

    return response.data.QueryResponse.Purchase[0];
  }

  getSourceTypes(): Promise<ISourceType[]> {
    enum SourceTypeLabel {
      costcenters = "Cost Centers",
      expensetypes = "Expense Types",
    }

    enum SourceTypeDescription {
      costcenters = "Import departments from Quickbooks.",
      expensetypes = "Import accounts from Quickbooks.",
    }

    const sourceTypes: ISourceType[] = [];
    const baseSourceTypes = this.connectorInfo.sourceTypes || [
      {
        dateTime: null,
        description: SourceTypeDescription.costcenters,
        label: SourceTypeLabel.costcenters,
        sourceType: "costcenters",
        synced: false,
      },
      {
        dateTime: null,
        description: SourceTypeDescription.expensetypes,
        label: SourceTypeLabel.expensetypes,
        sourceType: "expensetypes",
        synced: false,
      },
    ];

    baseSourceTypes.forEach((item) => {
      const sourceType = item;
      sourceType.label = SourceTypeLabel[item.sourceType];
      sourceType.description = SourceTypeDescription[item.sourceType];
      sourceTypes.push(sourceType);
    });

    return Promise.resolve(sourceTypes);
  }

  async getVendor(displayName: string, ctx: IContext): Promise<IQBOVendor | undefined> {
    //NOTE: QBO doesn't find vendors where display name contains a bunch of spaces,
    //such as "GETCENTER.COM+1".
    //We can work around it by getting all vendors, and finding it here, since the display name is an exact match.
    const allActiveVendors = await this.queryAll<IQBOVendor>("Vendor", ctx); //Canonicalize display name

    const cDisplayName = displayName.trim().toLowerCase();
    const cDisplayNameAlt = QuickBooksOnlineClient.getVendorName(displayName).trim().toLowerCase();

    ctx.logger.info(`Looking for vendor with display name '${displayName}'...`, {
      displayName,
      cDisplayName,
      cDisplayNameAlt,
    });

    return allActiveVendors?.find((vendor) => {
      //Search for 2 different variations of Vendor display name
      if (!vendor.DisplayName) return false;
      const cVendorDisplayName = vendor.DisplayName.trim().toLowerCase();
      return (
        (cVendorDisplayName === cDisplayName || cVendorDisplayName === cDisplayNameAlt) &&
        vendor.Active === true
      );
    });
  }

  async handleAuthCallback(request: Api.IRequest, ctx: IContext) {
    assert(request.queryParams?.code, "Missing code query parameter.");
    assert(request.queryParams.realmId, "Missing realmId query parameter.");
    assert(request.queryParams.state, "Missing state query parameter.");
    assert(request.requestURI, "Missing request URI."); //Exchange the auth code for an access token...

    const auth = this.getOAuthClient(this.connectorInfo);

    const token = await auth.code.getToken(request.requestURI); //Parse the "state" query param so we can get the org ID and anti-forgery token.

    const state = State.parse(request.queryParams.state); //TODO: Verify the anti-forgery token to prevent CSRF
    //return csrf.verify(secret, token);
    //
    //if(!tools.verifyAntiForgery(req.session, req.query.state)) {
    // return res.send("Error - invalid anti-forgery CSRF response!")
    //}
    //Save the access token to the database and mark the ERP system as connected.
    const key = OAuthConnector.getKeyForUserOAuthToken(ctx, this.getType(), state.orgID);
    await Secrets.saveAccessToken(ctx, {
      key,
      description: this.connectorInfo.name,
      newToken: token.data as IAccessToken,
    });

    await this.saveConnectorInstanceConfig(
      state.orgID,
      {
        companyID: request.queryParams.realmId,
        exportSettings: this.connectorInfo.exportSettings,
        importSettings: this.connectorInfo.importSettings,
      },
      ctx,
    );
    ctx.logger.verbose("Connector instance saved successfully.");
  }

  static isModuleEnabled(companyInfo: IQBOCompanyInfo | null, moduleName: string): boolean {
    if (!companyInfo) {
      throw new TypeError("companyInfo cannot be null");
    }
    const feature = _.find(companyInfo.CompanyInfo.NameValue, (o) => {
      return o.Name.trim().toLowerCase() === moduleName.trim().toLowerCase();
    });

    return feature?.Value === "true";
  }

  async query(query: string, ctx: IContext) {
    return await this.callAPI(
      {
        method: "GET",
        url: `${this.getCompanyID()}/query?query=${encodeURIComponent(query)}&minorversion=41`,
      },
      ctx,
      true,
    );
  }

  async queryAll<T>(entity: string, ctx: IContext): Promise<T[]> {
    const PAGE_SIZE = 1000;

    let allActiveItems: T[] = [];
    let startPosition = 1;
    let getNextPage = true;

    while (getNextPage) {
      const sql = `SELECT * FROM ${entity} STARTPOSITION ${startPosition} MAXRESULTS ${PAGE_SIZE}`;

      const response = await this.query(sql, ctx);
      if (response?.status !== 200) throw new Error("InvalidRequest");

      const returnedItems = _.get(response, `data.QueryResponse.${entity}`, []);
      if (returnedItems.length === 0) {
        getNextPage = false;
      } else {
        const activeItems = returnedItems.filter((item) => item.Active);
        allActiveItems = [...allActiveItems, ...activeItems];

        if (returnedItems.length < PAGE_SIZE) getNextPage = false;
        else startPosition += returnedItems.length;
      }
    }

    return allActiveItems;
  }

  static async refreshToken(
    connectorInfo: IConnectorInfo,
    token: IRefreshTokenRequest,
    ctx: IContext,
  ): Promise<IAccessTokenQBO> {
    //Mask the passed string array parameters
    const maskedToken = Utils.maskInput(token, [
      "headers.authorization",
      "headers.Authorization",
      "form.refresh_token",
      "form.access_token",
      "body.refresh_token",
      "body.access_token",
      "data.refresh_token",
      "data.access_token",
      "token.refresh_token",
      "token.refresh_token",
    ]);
    ctx.logger.verbose("Refreshing access token...", { token: maskedToken });

    const rawAuthString = `${connectorInfo.clientID}:${connectorInfo.clientSecret}`;
    const encodedAuthString = Buffer.from(rawAuthString).toString("base64");

    const params: IHTTPRequest = {
      method: "POST",
      url: connectorInfo.accessTokenURI!,
      headers: {
        Authorization: `Basic ${encodedAuthString}`,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: {
        grant_type: "refresh_token",
        refresh_token: token.refresh_token,
      },
    };

    const response = await Connector.callAPI(params, ctx);
    if (response?.status === 200) {
      const key = OAuthConnector.getKeyForUserOAuthToken(ctx, connectorInfo.type);
      await Secrets.saveAccessToken(ctx, {
        key,
        description: connectorInfo.name,
        newToken: response.data,
      });
      ctx.logger.verbose("Access token refreshed successfully.");
      return response.data;
    } else if (response?.status === 400 || response?.status === 401) {
      throw new Error("Unauthorized");
    } else {
      throw new Error("Unexpected error refreshing access token.");
    }
  } // TODO: QBO should be refactored to once again rely on the base connector's implementation of this function.

  async saveConnectorInstanceConfig(
    orgID: string,
    config: IQBOConnectorConfigComplete,
    ctx: IContext,
  ) {
    try {
      //Look for an existing instance before creating a new one.
      const records = await getDBClient(ctx).read<IConnectorInstanceConfig>("ConnectorInstances", {
        indexName: "orgID-index",
        key: {
          orgID,
        },
      });

      const record = records.find((rec: IConnectorInstanceConfig) => rec.ID === this.getID());

      if (record) {
        // if we are re-connecting, we don't want to mark as configured
        const configured = record.connected && !!config.exportSettings;
        record.config = config;
        record.configured = configured;
        record.connected = true;

        const params = {
          tableName: "ConnectorInstances",
          itemToPut: record,
        };

        await getDBClient(ctx).write(params);

        ctx.logger.verbose(`Existing ${this.getName()} connector instance updated successfully.`);
      } else {
        const itemToPut = {
          ID: CIDUtils.newID(),
          orgID,
          configured: false,
          connectorID: this.getID(),
          connected: true,
          config,
          sourceTypes: null,
          type: this.getType(),
        };

        const params = {
          tableName: "ConnectorInstances",
          itemToPut,
        };

        await getDBClient(ctx).write(params);

        ctx.logger.verbose(`${this.getName()} connector instance created successfully.`);
      }
    } catch (error) {
      ctx.logger.error("Failed to updated instance config", { error: error as Error });
    }
  }

  async upsertBill(change: IChange, companyID: string, ctx: IContext) {
    const docNumber = QuickBooksOnlineConnector.getDocNumber(change);
    const postingDate = Time.normalizeDate(change?.data?.postingDate);
    const userID = change?.data?.spender?.ID;
    const user = await Users.get(userID, ctx);
    if (!user) {
      throw new Error("User not found");
    }
    const vendor = await this.upsertVendorForUser(user, companyID, ctx);
    if (!vendor) {
      throw new Error("Failed to create or retrieve vendor for user");
    }
    if (!vendor.DisplayName) {
      throw new Error("Vendor DisplayName is missing");
    }
    if (!vendor.Id) {
      throw new Error("Vendor Id is missing");
    }
    const vendorDisplayName = (vendor.DisplayName as string).replace(
      QBO_INVALID_CHARACTERS_REGEX,
      EMPTY_CHAR,
    );

    ctx.logger.info(
      `Looking for existing bill for vendor ${vendorDisplayName} in ${this.getName()}...`,
    );
    let bill: IQBOBill = await this.getBill(docNumber, vendor.Id as string, ctx);
    if (bill) {
      ctx.logger.verbose("Found.");
    } else {
      ctx.logger.info(`Not found. Creating a new bill for vendor ${vendorDisplayName}...`);
      bill = {
        CurrencyRef: {
          value: "USD",
        },
        DocNumber: docNumber,
        TxnDate: postingDate,
        DueDate: change?.data?.dueDate,
        Line: [],
        VendorRef: {
          value: vendor.Id as string,
          name: vendorDisplayName,
        },
      } as IQBOBill;
    }

    const line: IQBOAccountBasedExpenseLine = {
      DetailType: "AccountBasedExpenseLineDetail",
      Amount: change?.data?.amount / 100,
      AccountBasedExpenseLineDetail: {
        AccountRef: {
          value: change?.data?.expenseAccount?.externalID,
        },
      },
      Description: change?.data?.merchantName,
    };

    const costCenterExternalID = change?.data?.costCenter?.externalID;
    if (costCenterExternalID)
      _.set(line, "AccountBasedExpenseLineDetail.ClassRef.value", costCenterExternalID);

    bill.Line.push(line);

    ctx.logger.verbose("Saving vendor bill...");
    const response = await this.callAPI(
      {
        method: "POST",
        url: `${companyID}/bill`,
        body: bill,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error("Error upserting vendor bill.", { error: response?.data });
      throw new Error(response?.data.Fault.Error[0].Detail);
    }
  }

  async upsertCustomer(user: IUser, companyID: string, ctx: IContext): Promise<{ Id: string }> {
    //Check if a customer with the specified account number (or email address) exists.
    //If it does, then we're done. We could update the customer in QBO, but won't for now.
    //If it doesn't exist, then we'll create one.
    const displayName = `${user.lastName}, ${user.firstName} (Customer)`.replace(
      QBO_INVALID_CHARACTERS_REGEX,
      EMPTY_CHAR,
    );
    let customer: IQBOCustomer = await this.getCustomer(displayName, ctx);
    if (customer) {
      ctx.logger.verbose(`${user.firstName} ${user.lastName} is already set up as a customer.`);
      return { Id: customer.Id! };
    }

    ctx.logger.verbose(`Creating customer ${displayName} in ${this.getName()}...`);
    customer = {
      Active: true,
      DisplayName: displayName,
      PrimaryEmailAddr: {
        Address: user.emailAddress,
      },
      CompanyName: displayName,
    } as IQBOCustomer;

    const response = await this.callAPI(
      {
        method: "POST",
        url: `${companyID}/customer`,
        body: customer,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error(`Error creating customer ${displayName}.`, { error: response?.data });
      throw new Error(`Error creating customer ${displayName}.`);
    }

    return { Id: response.data.Customer.Id };
  }

  async upsertEmployee(user: IUser, companyID: string, ctx: IContext): Promise<{ Id: string }> {
    //Check if an employee with the specified info exists.
    //If it does, then we're done. We could update the customer in QBO, but won't for now.
    //If it doesn't exist, then we'll create one.
    //
    //NOTE: The API request body is different if the Payroll module is enabled or not.

    const createEmployee = async (): Promise<{ Id: string }> => {
      let employee: IQBOEmployee = await this.getEmployee(user, ctx);
      if (employee) {
        ctx.logger.info(`${user.firstName} ${user.lastName} is already set up as an employee.`);
        return { Id: employee.Id! };
      }

      const companyConfig = await this.getCompanyConfig(companyID, ctx);
      if (QuickBooksOnlineConnector.isModuleEnabled(companyConfig, "PayrollFeature")) {
        ctx.logger.info("Payroll feature is enabled in this company.");

        let address: IAddress | undefined = user.billingAddress;
        if (!address) {
          ctx.logger.info(
            `User does not have an address. Getting the address for organization ${ctx.user.orgID}...`,
          );
          const org = await Organizations.get(ctx.user.orgID, ctx);
          ctx.logger.info("Organization info:", org);
          address = org.shippingAddress;
          ctx.logger.info("Address for organization:", address);
        }

        if (!address) {
          throw new Error("Address is required but not available");
        }

        employee = {
          Active: true,
          FamilyName: user.lastName.trim(),
          GivenName: user.firstName.trim(),
          PrimaryEmailAddr: { Address: user.emailAddress },
          PrimaryAddr: {
            City: address.city,
            CountrySubDivisionCode: address.state,
            PostalCode: address.postalCode,
            Line1: address.address || address.address1 || "",
            Line2: address.address2 || "",
          },
        } as IQBOEmployee; //If PayrollFeature is enabled, a Vendor, Customer, or Employee can not have the same DisplayName as the
        // Employee we are about to create/update. Make sure there are no Vendors or Customers with the same
        // DisplayName.
        const displayName = `${employee.GivenName} ${employee.FamilyName}`.replace(
          QBO_INVALID_CHARACTERS_REGEX,
          EMPTY_CHAR,
        );

        const vendor = await this.getVendor(displayName, ctx);
        if (vendor) {
          //Rename vendor so that the DisplayName is unique
          vendor.DisplayName = QuickBooksOnlineClient.getVendorName(displayName);
          const updateVendorResponse = await this.callAPI(
            {
              method: "POST",
              url: `${companyID}/vendor`,
              body: vendor,
            },
            ctx,
          );
          if (updateVendorResponse?.status !== 200) {
            ctx.logger.error(`Error updating vendor DisplayName ${vendor.DisplayName}.`, {
              error: updateVendorResponse?.data,
            });
            throw new Error(`Error updating vendor DisplayName ${vendor.DisplayName}.`);
          }
        }
        const customer = await this.getCustomer(displayName, ctx);
        if (customer) {
          //Rename customer so that the DisplayName is unique
          customer.DisplayName = `${displayName} (Customer)`;
          const updateCustomerResponse = await this.callAPI(
            {
              method: "POST",
              url: `${companyID}/customer`,
              body: customer,
            },
            ctx,
          );
          if (updateCustomerResponse?.status !== 200) {
            ctx.logger.error(`Error updating customer DisplayName ${customer.DisplayName}.`, {
              error: updateCustomerResponse?.data,
            });
            throw new Error(`Error updating customer DisplayName ${customer.DisplayName}.`);
          }
        }
      } else {
        employee = {
          Active: true,
          FamilyName: user.lastName.trim(),
          GivenName: user.firstName.trim(),
          PrimaryEmailAddr: { Address: user.emailAddress },
        } as IQBOEmployee;
      }

      ctx.logger.info(
        `Creating employee ${user.firstName} ${user.lastName} in ${this.getName()}...`,
        employee,
      );
      const response = await this.callAPI(
        {
          method: "POST",
          url: `${companyID}/employee`,
          body: employee,
        },
        ctx,
      );

      if (response?.status !== 200) {
        if (response?.data?.Fault?.Error?.[0]?.Detail?.includes("already exists")) {
          ctx.logger.warn(
            `User ${user.firstName} ${user.lastName} already exists, retrying to get...`,
          ); // Retry the entire operation when employee already exists
          throw new Error("Employee already exists, retrying...");
        }
        throw new Error(response?.data.Fault.Error[0].Detail);
      }

      return { Id: response.data.Id };
    };

    try {
      return await CIDUtils.retry(
        createEmployee,
        (error) => error.message === "Employee already exists, retrying...",
        3,
      );
    } catch (error) {
      throw new Error(`Failed to upsert employee after 3 retries: ${(error as Error).message}`);
    }
  }

  async upsertPurchase(change: IChange, companyID: string, ctx: IContext) {
    const amount = change?.data?.amount / 100;
    const docNumber = QuickBooksOnlineConnector.getExpenseID(change);
    const expenseAccount = change?.data?.expenseAccount;
    const merchantName = (change?.data?.merchantName || "").replace(
      QBO_INVALID_CHARACTERS_REGEX,
      EMPTY_CHAR,
    );
    const paymentAccount = change?.data?.paymentAccount;
    const userID = change?.data?.spender?.ID;
    const user = await Users.get(userID, ctx);
    if (!user) {
      throw new Error("User not found");
    }
    const displayName = QuickBooksOnlineClient.getVendorName(merchantName);
    const payee = await this.upsertVendor(ctx, {
      displayName,
      companyID,
    });
    if (!payee) {
      throw new Error("Failed to create or retrieve vendor");
    }

    const postingDate = Time.normalizeDate(change?.data?.postingDate);

    let purchase: IQBOPurchase = await this.getPurchase(docNumber, ctx);
    if (purchase) {
      ctx.logger.verbose("Updating existing purchase...");
    } else {
      ctx.logger.info(`Creating purchase in ${this.getName()}...`);
      purchase = {
        PaymentType: "CreditCard",
        AccountRef: {
          value: paymentAccount?.externalID,
        },
        CurrencyRef: {
          value: "USD",
        },
        DocNumber: docNumber,
        EntityRef: {
          value: payee.Id,
        },
        Line: [],
        TxnDate: postingDate,
        Credit: amount < 0 ? true : false,
      } as IQBOPurchase;
    }

    const line: IQBOAccountBasedExpenseLine = {
      DetailType: "AccountBasedExpenseLineDetail",
      Amount: amount < 0 ? amount * -1 : amount,
      AccountBasedExpenseLineDetail: {
        AccountRef: {
          value: expenseAccount?.externalID,
        },
      },
      Description: `${user.lastName}, ${user.firstName} | ${merchantName}`,
    };

    const costCenterExternalID = change?.data?.costCenter?.externalID;
    if (costCenterExternalID)
      _.set(line, "AccountBasedExpenseLineDetail.ClassRef.value", costCenterExternalID);

    purchase.Line.push(line);

    const response = await this.callAPI(
      {
        method: "POST",
        url: `${companyID}/purchase`,
        body: purchase,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error("Error upserting purchase.", { error: response?.data });
      throw new Error(response?.data.Fault.Error[0].Detail);
    }
  }

  async upsertJournalEntry(change: IChange, companyID: string, ctx: IContext) {
    //We use DocNumber to uniquely identify a journal entry entity.
    //Date seems to work, except the query doesn't like hyphens in the query value.
    //Removing them makes the query work. It's stupid, and a hack, but it works.
    const amount = change?.data?.amount / 100;
    const costCenterExternalID = change?.data?.costCenter?.externalID;
    let creditDescription = "CenterCard Expenses Total";
    const docNumber = QuickBooksOnlineConnector.getDocNumber(change);
    const expenseAccount = change?.data?.expenseAccount;
    const merchantName = (change?.data?.merchantName || "").replace(
      QBO_INVALID_CHARACTERS_REGEX,
      EMPTY_CHAR,
    );
    const paymentAccount = change?.data?.paymentAccount;
    const userID = change?.data?.spender?.ID;
    const postingDate = Time.normalizeDate(change?.data?.postingDate);
    const centerCard = await this.upsertVendorForCenterCard(companyID, ctx);
    if (!centerCard) {
      throw new Error("Failed to create or retrieve CenterCard vendor");
    }
    const user = await Users.get(userID, ctx);
    if (!user) {
      throw new Error("User not found");
    } //Depending on the nature of the expense, the spender's role in the transaction will be one of the following:
    //
    //* an employee when the spender uses CenterCard for a normal business expense
    //* a customer when the spender owes money to the company
    //* a vendor when the company owes the spender money
    //
    //This is then set on the Entity field of the journal entry debit line.
    let entity: { Id: string } | null = null;
    if (change?.data?.isOOP) {
      const vendor = await this.upsertVendorForUser(user, companyID, ctx);
      entity = { Id: vendor.Id! };
    } else if (change?.data?.isPersonal) {
      const customer = await this.upsertCustomer(user, companyID, ctx);
      entity = { Id: customer.Id! };
    } else {
      entity = await this.upsertEmployee(user, companyID, ctx);
    }

    ctx.logger.info("Looking for existing journal entry...");
    let journalEntry: IQBOJournalEntry = await this.getJournalEntry(docNumber, ctx);
    if (journalEntry) {
      ctx.logger.verbose("Updating existing journal entry...");
    } else {
      ctx.logger.info("Creating new journal entry...");
      journalEntry = {
        CurrencyRef: {
          value: "USD",
        },
        DocNumber: docNumber,
        Line: [], //NOTE: The QBO docs say to use an object with a property named "date" of type string.
        //It doesn't work, and will return a meaningless error message that won't tell you what's
        //actually wrong. So I'm telling you here. Use the property below as a string and the API
        //call will succeed. Follow the docs, and you'll feel the pain I did.
        //And with COVID-19 and the George Floyd riots, I've had enough pain for 2020.
        TxnDate: postingDate,
      } as IQBOJournalEntry;
    } //For reimbursable (out of pocket) expenses, we want one credit line per spender.
    //For business and personal expenses, there is one combined credit line
    ctx.logger.info("Looking for existing credit line on journal entry...");
    let creditLine: IQBOJournalEntryLine | undefined;
    if (change?.data?.isOOP) {
      creditDescription = "Total Reimburseable Expenses";
      creditLine = journalEntry.Line?.find((line) => {
        const postingType = line?.JournalEntryLineDetail?.PostingType;
        const paymentAccountID = line?.JournalEntryLineDetail?.AccountRef?.value;
        const entityID = line?.JournalEntryLineDetail?.Entity?.EntityRef?.value;
        return (
          postingType === "Credit" &&
          paymentAccountID === paymentAccount.externalID &&
          entityID === entity?.Id
        );
      });
    } else {
      creditLine = journalEntry.Line?.find((line) => {
        const postingType = line?.JournalEntryLineDetail?.PostingType;
        const paymentAccountID = line?.JournalEntryLineDetail?.AccountRef?.value;
        return postingType === "Credit" && paymentAccountID === paymentAccount.externalID;
      });
    }

    if (creditLine) {
      ctx.logger.verbose("Credit line found. Adjusting amount...");
      _.set(creditLine, "Amount", (creditLine?.Amount ?? 0) + amount);
      _.set(creditLine, "Description", creditDescription);
    } else {
      ctx.logger.verbose("Credit line not found. Adding a new credit line to the journal entry...");
      creditLine = {
        DetailType: "JournalEntryLineDetail",
        Amount: amount,
        Description: creditDescription,
        JournalEntryLineDetail: {
          PostingType: "Credit",
          AccountRef: {
            value: paymentAccount?.externalID,
          },
          Entity: {
            EntityRef: {
              value: change?.data?.isOOP ? entity?.Id : centerCard.Id,
            },
          },
        },
      } as IQBOJournalEntryLine;

      journalEntry.Line.push(creditLine);
    } // Validate that the amount is correct for split expenses

    if (change.data?.splitID) {
      // Check that the total amount is not being duplicated
      const existingDebitLines =
        journalEntry.Line?.filter(
          (line) =>
            line.JournalEntryLineDetail?.PostingType === "Debit" &&
            line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
        ) || [];
      const totalDebitAmount = existingDebitLines.reduce(
        (sum, line) => sum + (line.Amount || 0),
        0,
      );
      const newAmount = amount < 0 ? amount * -1 : amount; // Consolidate split information in a single log entry for easier correlation
      const splitInfo = {
        splitID: change.data.splitID,
        splitAmount: change.data.amount / 100,
        totalExistingDebitAmount: totalDebitAmount,
        newAmount,
        hasPotentialDuplicate: existingDebitLines.some(
          (line) => Math.abs((line.Amount || 0) - newAmount) < 0.01,
        ),
      };
      ctx.logger.info("Processing split expense:", splitInfo); // If a line with the same amount already exists, it could be a duplicate
      if (splitInfo.hasPotentialDuplicate) {
        ctx.logger.warn(`Potential duplicate amount detected for split ${change.data.splitID}`);
      }
    }

    const debitLine: IQBOJournalEntryLine = {
      DetailType: "JournalEntryLineDetail",
      Amount: amount,
      Description: merchantName,
      JournalEntryLineDetail: {
        PostingType: "Debit",
        AccountRef: {
          value: expenseAccount?.externalID,
        },
        Entity: {
          EntityRef: {
            value: entity?.Id,
          },
        },
      },
    }; //Cost centers are optional, depending on if the company uses cost center accounting in their ERP.
    //So if we have a cost center ID, we know it came from the ERP, and we can set the reference
    //on the debit line.
    if (costCenterExternalID)
      _.set(debitLine, "JournalEntryLineDetail.ClassRef.value", costCenterExternalID); //Finally, add the debit line to the journal entry. We're ready to send it to QuickBooks.

    journalEntry.Line.push(debitLine);

    ctx.logger.verbose("Saving journal entry...");
    const response = await this.callAPI(
      {
        method: "POST",
        url: `${companyID}/journalentry`,
        body: journalEntry,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error("Error upserting journal entry.", { error: response?.data });
      throw new Error(response?.data.Fault.Error[0].Detail);
    }
  }

  async upsertVendor(
    ctx: IContext,
    { displayName, emailAddress, companyID }: UpsertVendorInput,
  ): Promise<IQBOVendor> {
    //Check if a vendor with the specified name already exists.
    //If it does, then we're done. We could update the vendor in QBO, but won't for now.
    //If it doesn't exist, then we'll create one.
    let vendor: IQBOVendor | undefined = await this.getVendor(displayName, ctx);
    if (vendor) {
      ctx.logger.info(`${displayName} is already set up as a vendor.`, { vendor });
      return vendor;
    }

    ctx.logger.verbose(`Creating vendor ${displayName} in ${this.getName()}...`);
    vendor = {
      Active: true,
      DisplayName: displayName,
      CompanyName: displayName,
    } as IQBOVendor;

    if (emailAddress) {
      _.set(vendor, "BillAddr.Line1", emailAddress);
      _.set(vendor, "PrimaryEmailAddr.Address", emailAddress);
    }

    const response = await this.callAPI(
      {
        method: "POST",
        url: `${companyID}/vendor`,
        body: vendor,
      },
      ctx,
    );

    if (response?.status !== 200) {
      ctx.logger.error(`Error creating vendor for ${displayName}.`, { error: response?.data });
      throw new Error(`Error creating vendor for ${displayName}.`);
    }

    const vendorResponse = response.data.Vendor as IQBOVendor; // Ensure DisplayName is always present
    if (!vendorResponse.DisplayName) {
      vendorResponse.DisplayName = displayName;
    }
    return vendorResponse;
  }

  async upsertVendorForCenterCard(companyID: string, ctx: IContext): Promise<IQBOVendor> {
    const displayName = "CenterCard";
    return await this.upsertVendor(ctx, {
      displayName,
      companyID,
    });
  }

  async upsertVendorForUser(user: IUser, companyID: string, ctx: IContext): Promise<IQBOVendor> {
    const displayName = QuickBooksOnlineClient.getVendorName(`${user.lastName}, ${user.firstName}`);
    return await this.upsertVendor(ctx, {
      displayName,
      emailAddress: user.emailAddress,
      companyID,
    });
  }

  async disconnect(ctx: IContext) {
    await super.revokeAccessToken(ctx.user.orgID, ctx);
    await super.disconnect(ctx);
  }
}
