import assert from "assert";
import querystring from "querystring";
import type { AxiosResponse } from "axios";
import _ from "lodash";

import { Time } from "@core/common";

import type { IChange } from "../changelist/ChangeList";
import type { ISourceType } from "../connectors/base/ISourceType";
import type { IHTTPRequest } from "./IHTTPRequest";
import type { NetSuiteVendorBill } from "./NetSuiteVendorBill";

type CreateVendorInput = {
  account: string;
  emailAddress: string;
  externalID: string;
  fullName: string;
  subsidiaryExternalID?: string;
};

export const NETSUITE_BASE_REST_URL = "suitetalk.api.netsuite.com/services/rest";
export const NETSUITE_QUERY_URL = "suitetalk.api.netsuite.com/services/rest/query/v1/suiteql";
export const NETSUITE_RECORD_URL = "suitetalk.api.netsuite.com/services/rest/record/v1";

export default class NetSuiteRequests {
  /**
   * upsertJournalEntry returns the request to upsert a journal entry record. NetSuite will add a
   * new record if one with the given external ID does not already exist. If it does exist, it
   * will edit the record, adding the given changes as new lines.
   *
   * See: https://system.netsuite.com/help/helpcenter/en_US/APIs/REST_API_Browser/record/v1/2022.1/index.html#tag-journalEntry
   *
   * @param change
   * @param sourceTypes
   * @returns an IHTTPRequest object that can be used to create a new Journal Entry
   */
  static upsertJournalEntry(
    change: IChange,
    sourceTypes: ISourceType[],
    accountID: string,
  ): IHTTPRequest {
    assert(change, "missing change");
    assert(sourceTypes, "missing sourceTypes");
    assert(accountID, "missing accountID");

    const subsidiaryID = NetSuiteRequests.getCustomFieldValue(change, "subsidiaries");
    const externalID = NetSuiteRequests.createExternalID(change, "JE", subsidiaryID);

    return {
      method: "PUT",
      url: NetSuiteRequests.getJournalEntryByExternalIDURL(accountID, externalID),
      body: NetSuiteRequests.buildJournalEntryRequestObject(change, sourceTypes),
    };
  }

  /**
   * buildJournalEntryRequestObject converts an IChange object into a NetSuite `journalEntry` request object with
   * two lines representing the accounts to be credited and debited.
   *
   * See: https://system.netsuite.com/help/helpcenter/en_US/APIs/REST_API_Browser/record/v1/2022.1/index.html#/definitions/journalEntry
   *
   * @param change IChange element to be made in NetSuite
   * @param sourceType source type records for the org
   * @returns a journalEntry request object
   */
  static buildJournalEntryRequestObject(change: IChange, sourceTypes: ISourceType[]) {
    const subsidiaryID = NetSuiteRequests.getSubsidiaryValue(change, sourceTypes);
    const customForm = change?.data?.formID;
    const approved = change?.data?.approved ?? null;
    const postingDate = change?.data?.postingDate;
    const tranDate = postingDate ? new Date(postingDate).toISOString() : Time.now();
    const lines = NetSuiteRequests.buildDebitCreditLinesForJournalEntry(change, sourceTypes);

    // lineCollection is a `journalEntry-lineCollection` object, which is the object NetSuite expects to contain
    // line items.
    //
    // See: https://system.netsuite.com/help/helpcenter/en_US/APIs/REST_API_Browser/record/v1/2022.1/index.html#/definitions/journalEntry-lineCollection
    const lineCollection = {
      items: lines,
    };

    return {
      customForm,
      line: lineCollection,
      tranDate,
      ...(typeof approved === "boolean" && { approved }),
      ...(subsidiaryID && { subsidiary: subsidiaryID }),
    };
  }

  /**
   * buildDebitCreditLinesForJournalEntry converts an IChange object into two NetSuite `journalEntry-lineElement`
   * request objects: one a credit, the other a debit.
   *
   * See: https://system.netsuite.com/help/helpcenter/en_US/APIs/REST_API_Browser/record/v1/2022.1/index.html#/definitions/journalEntry-lineElement
   *
   * @param change IChange element to be made in NetSuite
   * @param sourceTypes source type records for the org
   * @returns a journalEntry-lineElement object
   */
  static buildDebitCreditLinesForJournalEntry(change: IChange, sourceTypes: ISourceType[]) {
    const amount = Math.abs(change?.data?.amount) / 100;
    const departmentID = change?.data?.costCenter?.externalID;

    const debitAccount = NetSuiteRequests.getDebitAccount(change);
    const debitMemo = NetSuiteRequests.getDebitMemo(change);

    const creditAccount = NetSuiteRequests.getCreditAccount(change);
    const creditMemo = NetSuiteRequests.getCreditMemo(change);

    //OOTB custom field values
    const ootbFields = change?.data?.customFields ?? {};
    const classID = NetSuiteRequests.getClassValue(change, sourceTypes);
    const entityID = ootbFields.entities ?? null;
    const locationID = NetSuiteRequests.getLocationValue(change, sourceTypes);

    //Custom fields
    const customFields = NetSuiteRequests.getCustomFieldsByScriptID(change, sourceTypes);

    const creditLine = {
      account: creditAccount.externalID,
      class: classID,
      credit: amount,
      department: departmentID,
      entity: entityID,
      location: locationID,
      memo: change.data.isNegative ? debitMemo : creditMemo,
      ...change.data.customRecordFieldList,
    };
    _.merge(creditLine, customFields);

    const debitLine = {
      account: debitAccount.externalID,
      class: classID,
      debit: amount,
      department: departmentID,
      entity: entityID,
      location: locationID,
      memo: change.data.isNegative ? creditMemo : debitMemo,
      ...change.data.customRecordFieldList,
    };
    _.merge(debitLine, customFields);

    return [creditLine, debitLine];
  }

  /**
   * Returns a URL that we can use to do CRUD on a single journal entry by its Center-created external ID.
   *
   * See: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_156334828635.html
   *
   * @param accountID The customer's account ID
   * @param externalID The external ID Center generates to track objects we've created in NetSuite
   * @returns The URL for a journal entry by an external ID
   */
  static getJournalEntryByExternalIDURL(accountID: string, externalID: string) {
    return `https://${accountID}.${NETSUITE_BASE_REST_URL}/record/v1/journalEntry/eid:${externalID}`;
  }

  static getVendorBillByExternalIDURL(accountID: string, externalID: string) {
    return `https://${accountID}.${NETSUITE_BASE_REST_URL}/record/v1/vendorbill/eid:${externalID}`;
  }

  /**
   * Creates an external ID based on the object being exported (source) the posting date, and the subsidiary if provided. The
   * ID is used to find transaction objects that we have created for a particular day so that we can add expenses as line items
   * to it.
   *
   * @param change An IChange object
   * @param source The type of entity that was exported
   * @param subsidiaryID Optional – the ID of the subsidiary that the spender/employee belongs to. Is needed for
   * companies that have the subsidiary feature enabled.
   * @returns An external ID unique to the subsidiary and posting date/time
   */
  static createExternalID(
    change: IChange,
    source: "VB" | "JE",
    subsidiaryID?: string | null,
  ): string {
    const dateTime = change?.data?.postingDate?.replace(/-|:|T|Z|\./g, "");
    return `${subsidiaryID || ""}${dateTime}${source}`;
  }

  /**
   * Get a list of departments
   * @param account The account number for the customer
   * @returns an HTTP request object
   */
  static getDepartments(account: string): IHTTPRequest {
    return NetSuiteRequests.createQueryRequest(
      account,
      "SELECT id, name, parent FROM department WHERE isinactive = 'F'",
    );
  }

  /**
   * buildQueryURL takes a customer's NetSuite account code and an offset and returns a URL for querying NetSuite
   * @param account the customer's NetSuite account
   * @param offset the offset number for paginating
   * @returns a customer specific URL for querying NetSuite
   */
  public static buildQueryURL(account: string, offset?: number) {
    assert(account, "Missing account.");

    const convertedAccount = account.replace("_", "-").toLowerCase();
    let params: string | undefined;

    if (offset) {
      params = querystring.stringify({ offset });
    }

    return `https://${convertedAccount}.${NETSUITE_QUERY_URL}${params ? "?" + params : ""}`;
  }

  public static buildResourceURL(account: string, endpoint: string) {
    assert(account, "Missing account.");
    assert(endpoint, "Missing endpoint.");

    const convertedAccount = account.replace("_", "-").toLowerCase();
    return `https://${convertedAccount}.${NETSUITE_RECORD_URL}/${endpoint}`;
  }

  static createQueryRequest(account: string, query: string, offset?: number): IHTTPRequest {
    assert("query", "Missing query.");

    return {
      method: "POST",
      url: NetSuiteRequests.buildQueryURL(account, offset),
      body: {
        q: query,
      },
    } as IHTTPRequest;
  }

  /**
   * getNextOffset takes the last response received from NetSuite and returns what the next offset should be
   * to continue paging. Returns null if there is not another page to get.
   * @param response the last response received from NetSuite
   * @returns the appropriate offset to get the next page of items from NetSuite
   */
  static getNextOffset(response: AxiosResponse) {
    assert(!_.isNil(response.data?.count), "missing data.count");
    assert(!_.isNil(response.data?.offset), "missing data.offset");
    assert(!_.isNil(response.data?.totalResults), "missing data.totalResults");

    const { count, offset, totalResults } = response.data;
    const nextOffest = count + offset;

    if (nextOffest >= totalResults) {
      return null;
    }

    return nextOffest;
  }

  /**
   * getCustomDimensions builds the IHTTPRequest needed to query NetSuite for available custom dimensions
   * of a given type. The query will filter out any dimensions that are inactive.
   * @param account the NetSuite account number for the customer
   * @param dimensionType the type of dimension to query (e.g. customSegment, customList)
   * @returns the IHTTPRequest needed to execute the query
   */
  static getCustomDimensions(
    account: string,
    dimensionType: string,
    offset?: number,
  ): IHTTPRequest {
    assert(account, "missing account");
    assert(dimensionType, "missing dimensionType");

    const query = `SELECT internalid, isinactive, name, scriptid FROM ${dimensionType} where isinactive = 'F'`;

    return NetSuiteRequests.createQueryRequest(account, query, offset);
  }

  /**
   * getCustomDimensions builds the IHTTPRequest needed to query NetSuite for available custom dimensions
   * of a given type. The query will filter out any dimensions that are inactive.
   * @param account the NetSuite account number for the customer
   * @param internalID the ID of dimension to map
   * @returns the IHTTPRequest needed to execute the query
   */
  static getCustomMappingFields(account: string, internalID?: string): IHTTPRequest {
    assert(account, "missing account");

    const query = `SELECT internalid, name, scriptid, fieldvaluetyperecord FROM CustomField WHERE fieldtype='COLUMN'${
      internalID ? ` AND fieldvaluetyperecord=${internalID}` : ""
    }`;

    return NetSuiteRequests.createQueryRequest(account, query);
  }

  /**
   * Get a list of vendor bills
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get vendor bills
   */
  static getGLAccounts(account: string): IHTTPRequest {
    return NetSuiteRequests.createQueryRequest(
      account,
      "SELECT * FROM account WHERE isinactive = 'F'",
    );
  }

  /**
   * Get a vendor by its ID
   * @param ID The ID of the vendor to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor
   */
  static getVendorByID(ID: string, account: string): IHTTPRequest {
    assert(ID, "Missing ID.");
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, `vendor/${ID}`),
    } as IHTTPRequest;
  }

  /**
   * Get a vendor by its external ID
   * @param ID The ID of the vendor to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor
   */
  static getVendorByExternalID(externalID: string, account: string): IHTTPRequest {
    assert(externalID, "Missing externalID.");
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, `vendor/eid:${externalID}`),
    } as IHTTPRequest;
  }

  /**
   * Get a vendor by its full name
   * @param emailAddress The email address of the vendor to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor
   */
  static getVendorByEmailAddress(emailAddress: string, account: string): IHTTPRequest {
    assert(emailAddress, "Missing emailAddress.");
    assert(account, "Missing account.");

    // In Netsuite companyName usually populated with the fullName, so look for the vendor by
    // searching the companyName.
    const canonicalizedEmailAddress = emailAddress.toLowerCase();
    return NetSuiteRequests.createQueryRequest(
      account,
      `SELECT * FROM vendor WHERE lower(email) = '${canonicalizedEmailAddress}' AND isinactive = 'F'`,
    );
  }

  /**
   * Get a vendor by its full name
   * @param fullName The full name of the vendor to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor
   */
  static getVendorByName(fullName: string, account: string): IHTTPRequest {
    assert(fullName, "Missing fullName.");
    assert(account, "Missing account.");

    // In Netsuite companyName usually populated with the fullName, so look for the vendor by
    // searching the companyName.
    const canonicalizedFullName = fullName.toLowerCase();
    return NetSuiteRequests.createQueryRequest(
      account,
      `SELECT * FROM vendor WHERE lower(entityid) = '${canonicalizedFullName}' AND isinactive = 'F'`,
    );
  }

  /**
   * Get a vendor bill by its ID
   * @param ID The ID of the vendor bill to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor bill
   */
  static getVendorBillByID(ID: string, account: string): IHTTPRequest {
    assert(ID, "Missing ID.");
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, `vendorbill/${ID}`),
    } as IHTTPRequest;
  }

  static createVendor({
    account,
    externalID,
    fullName,
    emailAddress,
    subsidiaryExternalID,
  }: CreateVendorInput): IHTTPRequest {
    assert(account, "Missing account.");
    assert(externalID, "Missing externalID.");
    assert(fullName, "Missing fullName.");
    assert(emailAddress, "Missing emailAddress.");

    return {
      method: "POST",
      url: NetSuiteRequests.buildResourceURL(account, "vendor"),
      body: {
        entityid: fullName,
        externalid: externalID,
        companyName: fullName,
        email: emailAddress,
        subsidiary: subsidiaryExternalID,
      },
    } as IHTTPRequest;
  }

  /**
   *
   * @param vendorBill    Populated VendorBill object
   * @param account       Customer's NetSuite account number
   */
  static createVendorBill(vendorBill: NetSuiteVendorBill, account: string): IHTTPRequest {
    assert(vendorBill, "Missing vendorBill.");
    assert(account, "Missing account.");

    const bill = {
      account: vendorBill.creditAccountID ? { id: vendorBill.creditAccountID } : undefined,
      class: vendorBill.classID ? { id: vendorBill.classID } : undefined, //Not required. Change custom form.
      customForm: vendorBill.customFormID ? { id: vendorBill.customFormID } : undefined,
      entity: vendorBill.vendorID ? { id: vendorBill.vendorID } : undefined,
      expense: {
        items: [],
      },
      externalId: vendorBill.externalID,
      location: vendorBill.locationID ? { id: vendorBill.locationID } : undefined,
      memo: vendorBill.memo ?? undefined,
      subsidiary: vendorBill.subsidiaryID ? { id: vendorBill.subsidiaryID } : undefined,
      tranDate: vendorBill.transactionDate,
    };

    vendorBill.expenses.forEach((expense) => {
      const billExpense = {
        account: undefined,
        amount: expense.amount,
        class: undefined,
        customFieldList: undefined,
        department: undefined,
        description: undefined,
        location: undefined,
        memo: expense.memo,
      };

      // @ts-expect-error TS2322
      if (expense.accountID) billExpense.account = { id: expense.accountID };
      // @ts-expect-error TS2322
      if (expense.classID) billExpense.class = { id: expense.classID };
      // @ts-expect-error TS2322
      if (expense.description) billExpense.description = expense.description;
      // @ts-expect-error TS2322
      if (expense.departmentID) billExpense.department = { id: expense.departmentID };
      // @ts-expect-error TS2322
      if (expense.locationID) billExpense.location = { id: expense.locationID };
      if (expense.customFields && Object.keys(expense.customFields).length > 0)
        _.merge(billExpense, expense.customFields);

      // @ts-expect-error TS2345
      bill.expense.items.push(billExpense);
    });

    return {
      method: "POST",
      url: NetSuiteRequests.buildResourceURL(account, "vendorBill"),
      body: bill,
    } as IHTTPRequest;
  }

  /**
   *
   * @param vendorBill    Populated VendorBill object
   * @param account       Customer's NetSuite account number
   */
  static updateVendorBill(vendorBill: NetSuiteVendorBill, account: string): IHTTPRequest {
    assert(vendorBill, "Missing vendorBill.");
    assert(account, "Missing account.");

    const bill = {
      account: {
        id: vendorBill.creditAccountID,
      },
      customForm: undefined,
      entity: {
        id: vendorBill.vendorID,
      },
      expense: {
        items: [],
      },
      externalId: vendorBill.externalID,
      id: vendorBill.ID,
      item: {
        items: [],
      },
      memo: vendorBill.memo,
      subsidiary: vendorBill.subsidiaryID,
      tranDate: vendorBill.transactionDate,
    };

    if (vendorBill.customFormID)
      // @ts-expect-error TS2322
      bill.customForm = {
        id: vendorBill.customFormID,
      };

    vendorBill.expenses.forEach((expense) => {
      const billExpense = {
        amount: expense.amount,
        account: {
          id: expense.accountID,
        },
        class: expense.classID,
        department: expense.departmentID,
        location: expense.locationID,
        memo: expense.memo,
      };

      if (expense.customFields && Object.keys(expense.customFields).length > 0)
        _.merge(billExpense, expense.customFields);

      // @ts-expect-error TS2345
      bill.expense.items.push(billExpense);
    });

    return {
      method: "PATCH",
      url: NetSuiteRequests.buildResourceURL(account, `vendorbill/${vendorBill.ID}`), // + "?replace=expense",
      body: bill,
    } as IHTTPRequest;
  }

  static getVendors(account: string): IHTTPRequest {
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, "vendor"),
    } as IHTTPRequest;
  }

  static getVendorBills(account: string): IHTTPRequest {
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, "vendorBill"),
    } as IHTTPRequest;
  }

  static getVendorBillExpenseLines(ID: string, lineNumber: string, account: string): IHTTPRequest {
    assert(ID, "Missing ID.");
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, `vendorbill/${ID}/expense/${lineNumber}`),
    } as IHTTPRequest;
  }

  static getLocations(account: string): IHTTPRequest {
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, "location"),
    } as IHTTPRequest;
  }

  /**
   * Get a vendor by its external ID
   * @param ID The ID of the vendor to get.
   * @param account The NetSuite account number for the customer
   * @returns an HTTP request to get the vendor
   */
  static getVendorBillByExternalID(externalID: string, account: string): IHTTPRequest {
    assert(externalID, "Missing externalID.");
    assert(account, "Missing account.");

    return {
      method: "GET",
      url: NetSuiteRequests.buildResourceURL(account, `vendorbill/?q=externalId IS ${externalID}`),
    } as IHTTPRequest;
  }

  /**
   * Given a change, returns a map of scriptID: value for a given sourceType and custom field value.
   * @param change
   * @param sourceTypes
   */
  public static getCustomFieldsByScriptID(
    change: IChange,
    sourceTypes: ISourceType[],
  ): Record<string, string> {
    const customFields = _.get(change, "data.customFields", []);
    const netsuiteCustomFields = {};

    for (const key in customFields) {
      const sourceType = sourceTypes.find(({ sourceType: type }) => type === key);
      const scriptID =
        (sourceType?.mappingField?.meta?.scriptID ?? null) ||
        (sourceType?.sourceField?.meta?.scriptID ?? null);
      if (sourceType && scriptID) {
        netsuiteCustomFields[scriptID] = customFields[key];
      }
    }

    return netsuiteCustomFields;
  }

  public static getCustomFieldValue(change: IChange, fieldName: string) {
    const customFields = _.get(change, "data.customFields", {});
    return customFields?.[fieldName] ?? null;
  }

  // Picking the debit and credit accounts should be simple: the change should have the accounts to credit
  // and debit clearly marked on it, but if the amount is negative, we need to flip the accounts. That should be done
  // when building the change list, but it's instead being done on the connector.
  //
  // TODO: We should move the negative amount logic to the ChangeList class. We then need to make these functions just return
  //       the accounts that were set there.

  // getCreditAccount returns the correct account to credit.
  public static getCreditAccount(change: IChange) {
    return (change?.data?.amount ?? 0) >= 0
      ? change?.data?.paymentAccount
      : change?.data?.expenseAccount;
  }

  // getDebitAccount returns the correct account to debit.
  public static getDebitAccount(change: IChange) {
    return (change?.data?.amount ?? 0) >= 0
      ? change?.data?.expenseAccount
      : change?.data?.paymentAccount;
  }

  public static getDebitMemo(change: IChange) {
    if (change.data.debitMemo) {
      return change.data.debitMemo;
    }

    const businessPurpose = change?.data?.businessPurpose;
    const merchantName = change?.data?.merchantName;
    const spender = change?.data?.spender;
    let memo = `${spender.firstName} ${spender.lastName} - ${merchantName}`;

    if (businessPurpose) {
      memo += ` - ${businessPurpose}`;
    }

    return memo;
  }

  public static getCreditMemo(change: IChange) {
    if (change.data.creditMemo) {
      return change.data.creditMemo;
    }

    return "CenterCard Expenses";
  }

  /**
   * getLocationKeyValue takes an IChange, and a list of source types and returns the value provided on the change for
   * location.
   * @param change the IChange object that is being processed
   * @param sourceTypes the org's source types
   * @returns the value provided on the change for Location, or null if a value is not provided.
   */
  public static getLocationValue(change: IChange, sourceTypes: ISourceType[]): string | undefined {
    // this is the internal ID which represents "location" in NetSuite. These IDs can be looked up here:
    // https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N3432681.html
    const locationInternalID = "-103";
    return NetSuiteRequests.standardListValue(change, sourceTypes, locationInternalID);
  }

  /**
   * getClassKeyValue takes an IChange, and a list of source types and returns the value provided on the change for
   * class.
   * @param change the IChange object that is being processed
   * @param sourceTypes the org's source types
   * @returns the value provided on the change for Class, or null if a value is not provided.
   */
  public static getClassValue(change: IChange, sourceTypes: ISourceType[]): string | undefined {
    // this is the internal ID which represents "class" in NetSuite. These IDs can be looked up here:
    // https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N3432681.html
    const classInternalID = "-101";
    return NetSuiteRequests.standardListValue(change, sourceTypes, classInternalID);
  }

  /**
   * getSubsidiaryKeyValue takes an IChange, and a list of source types and returns the value provided on the change for
   * subsidiary.
   * @param change the IChange object that is being processed
   * @param sourceTypes the org's source types
   * @returns the value provided on the change for Subsidiary, or null if a value is not provided.
   */
  public static getSubsidiaryValue(
    change: IChange,
    sourceTypes: ISourceType[],
  ): string | undefined {
    // this is the internal ID which represents "subsidiary" in NetSuite. These IDs can be looked up here:
    // https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N3432681.html
    const subsidiaryInternalID = "-117";
    return NetSuiteRequests.standardListValue(change, sourceTypes, subsidiaryInternalID);
  }

  /**
   * getCustomFieldNameValue compares the customFields present on an IChange with sourceTypes and figures out which
   * customField value represents the value for a given standard list based on its internal ID. It returns the value
   * provided for that standard list.
   *
   * The internal ID should be one of the "Record Type" (standard list) IDs provided by NetSuite. These IDs are common
   * accross all NetSuite customers.
   *
   * see: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N3432681.html
   * @param change the IChange object that is being processed
   * @param sourceTypes the org's source types
   * @param internalID the internal id for NetSuite "Record Types" (standard lists)
   * @returns the value provided on the change for the given Record Type or null, if no value was provided.
   */
  private static standardListValue(
    change: IChange,
    sourceTypes: ISourceType[],
    internalID: string,
  ): string | undefined {
    for (const { sourceType, sourceField } of sourceTypes) {
      if (sourceField && sourceField.meta?.internalID === internalID) {
        // when we build the change list, we make sure the custom field is named after the sourceType
        // the value of the custom field on the IChange
        return change.data.customFields?.[sourceType];
      }
    }
  }
}
