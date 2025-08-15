import * as IA from "@intacct/intacct-sdk";

import type { IAPBill } from "../connectors/intacct/IAPBill";
import type { IAPBillLine } from "../connectors/intacct/IAPBillLine";
import type { IDimension } from "../connectors/intacct/IDimension";

const DEFAULT_PAGE_SIZE = 1000;

export default {
  /**
   * Creates an API request to create a contact
   * @param contact
   * @returns a ContactCreate object
   */
  createCreateContactRequest: (contact: {
    name: string;
    companyName?: string;
    firstName?: string;
    lastName?: string;
    printAs?: string;
  }): IA.Functions.Company.ContactCreate => {
    //
    //Entity docs: https://developer.intacct.com/api/company-console/contacts/#create-contact
    //
    const request = new IA.Functions.Company.ContactCreate();
    // @ts-expect-error TS2322
    request.companyName = contact.companyName;
    request.contactName = contact.name;
    // @ts-expect-error TS2322
    request.firstName = contact.firstName;
    // @ts-expect-error TS2322
    request.lastName = contact.lastName;
    request.printAs = contact.printAs || contact.name;

    return request;
  },

  /**
   * Creates an instance of a journal entry line
   */
  createJournalEntryLine: (): IA.Functions.GeneralLedger.JournalEntryLineCreate => {
    return new IA.Functions.GeneralLedger.JournalEntryLineCreate();
  },

  /**
   * Creates an API request to create a journal entry
   */
  createCreateJournalEntryRequest: (): IA.Functions.GeneralLedger.JournalEntryCreate => {
    //
    //Entity docs: https://developer.intacct.com/api/general-ledger/journal-entries/#create-journal-entry
    //
    const request = new IA.Functions.GeneralLedger.JournalEntryCreate();
    request.journalSymbol = "GJ"; //Need to know the valid values, where they come from, and where to store.
    request.lines = [];
    return request;
  },

  /**
   * Creates an API request to create a vendor
   * @param vendor
   * @returns a VendorCreate object
   */
  createCreateVendorRequest: (vendor: {
    vendorName: string;
    printAs?: string;
  }): IA.Functions.AccountsPayable.VendorCreate => {
    //
    //Entity docs: https://developer.intacct.com/api/accounts-payable/vendors/#create-vendor
    //
    const request = new IA.Functions.AccountsPayable.VendorCreate();
    request.vendorName = vendor.vendorName;
    request.printAs = vendor.printAs || vendor.vendorName;

    return request;
  },

  /**
   * Creates an API request to get all active accounts
   * @returns a ReadByQuery object
   */
  createGetAllAccountsRequest: (): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "GLACCOUNT";
    request.pageSize = DEFAULT_PAGE_SIZE;
    request.fields = ["RECORDNO", "ACCOUNTNO", "ACCOUNTTYPE", "TITLE"];
    request.query = "STATUS = 'T'";
    return request;
  },

  createGetAllEmployeesRequest: (): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "EMPLOYEE";
    request.pageSize = DEFAULT_PAGE_SIZE;
    request.fields = ["EMPLOYEEID", "TITLE"];
    request.query = "STATUS = 'T'";
    return request;
  },

  /**
   * Creates an API request to get all active cost centers/departments
   * @returns a ReadByQuery object
   */
  createGetAllDepartmentsRequest: (): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "DEPARTMENT";
    request.pageSize = DEFAULT_PAGE_SIZE;
    request.fields = ["DEPARTMENTID", "TITLE", "PARENTID", "STATUS"];
    request.query = "STATUS = 'T'";
    return request;
  },

  /**
   * Creates an API request to create an AP bill
   * @param billNumber The billNumber of the AP bill to return
   * @returns a ReadByQuery object
   */
  createGetAPBillByBillNumber: (billNumber: string): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "APBILL";
    request.query = `RECORDID='${billNumber}'`;
    return request;
  },

  /**
   * Creates an API request to create an AP bill
   * @param billID The ID of the AP bill to return
   * @returns a Read object
   */
  createGetAPBillByIDRequest: (billID: number): IA.Functions.Common.Read => {
    const request = new IA.Functions.Common.Read();
    request.objectName = "APBILL";
    request.keys = [billID];
    return request;
  },

  /**
   * Creates an API request to get a vendor
   *
   * @param vendorName The name of the vendor to return
   * @returns a ReadByQuery object
   */
  createGetAPVendorByName: (vendorName: string): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    // Escape apostrophes with backslash not html encoding.
    // See https://developer.intacct.com/web-services/queries/#illegal-characters-in-xml
    const rewrittenVendorName = vendorName.replace(/'/g, "\\'");
    request.objectName = "VENDOR";
    request.query = `NAME = '${rewrittenVendorName}'`;
    return request;
  },

  /**
   * Creates an API request to get a customer by its record number
   * @param customerID The Intacct record number for a customer
   * @returns a Read object
   */
  createGetCustomerByIDRequest: (customerID: number): IA.Functions.Common.Read => {
    const request = new IA.Functions.Common.Read();
    request.objectName = "CUSTOMER";
    request.fields = ["RECORDNO", "CUSTOMERID", "NAME"];
    request.keys = [customerID];
    return request;
  },

  /**
   * Get a journal entry by its ID
   * @param journalEntryID        The ID/record number of the journal entry to read
   * @returns a Read object
   */
  createGetJournalEntryByIDRequest: (journalEntryID: number): IA.Functions.Common.Read => {
    const request = new IA.Functions.Common.Read();
    request.objectName = "GLBATCH";
    request.keys = [journalEntryID];
    return request;
  },

  /**
   * Creates an API request to query a list of journal entry lines by parent journal entry IDs
   * @param journalEntryIDs        The ID/record numbers of the journal entries to query lines for
   * @returns a Query object
   */
  createQueryJournalEntryLinesByJournalEntryIDsRequest: (
    journalEntryIDs: string[],
  ): IA.Functions.Common.NewQuery.Query => {
    const request = new IA.Functions.Common.NewQuery.Query();
    request.assignFromObject("GLENTRY");
    const filter = new IA.Functions.Common.NewQuery.QueryFilter.Filter("BATCHNO");
    filter.in(journalEntryIDs);
    request.assignFilter(filter);
    request.assignSelectFields([
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCHNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATION"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DEPARTMENT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CURRENCY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CLASSID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PROJECTID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CUSTOMERID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("AMOUNT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DESCRIPTION"),
    ]);
    request.assignPageSize(2000);
    return request;
  },

  /**
   * Creates an API request to get all locations
   * @returns a Read object
   */
  createGetLocationsRequest: (): IA.Functions.Common.Read => {
    const request = new IA.Functions.Common.Read();
    request.objectName = "LOCATION";
    return request;
  },

  /**
   * Creates an API request to query a list of journal entries
   * @param externalIDs            The external ID/doc numbers of the journal entries to query
   * @returns a Query object
   */
  createQueryJournalEntriesByExternalIDsRequest: (
    externalIDs: string[],
  ): IA.Functions.Common.NewQuery.Query => {
    const request = new IA.Functions.Common.NewQuery.Query();
    request.assignFromObject("GLBATCH");
    const filter = new IA.Functions.Common.NewQuery.QueryFilter.Filter("REFERENCENO");
    filter.in(externalIDs);
    request.assignFilter(filter);
    request.assignSelectFields([
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("REFERENCENO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCH_TITLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCH_DATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("JOURNAL"),
    ]);
    request.assignPageSize(2000);
    return request;
  },

  /**
   * Get a journal entry by its ID
   * @param externalID            The external ID/doc number of the journal entry to read
   * @returns a ReadByQuery object
   */
  createGetJournalEntryByExternalIDRequest: (
    externalID: string,
  ): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "GLBATCH";
    request.query = `REFERENCENO = '${externalID}'`;
    return request;
  },

  /**
   * getDimensionValues retuns a request that will fetch dimension values from Intacct
   * @param dimension 	the dimension to fetch
   * @param pageSize 		the number of items to include per page
   * @param sinceDate 	the earliest modified date for fetched dimension values (MM/DD/YYYY)
   * @returns 			a ReadByQuery with the specified options
   */
  getDimensionValues: (
    dimension: IDimension,
    pageSize?: number,
    sinceDate?: string,
  ): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();

    request.objectName = dimension.name;
    request.fields = [dimension.id, "STATUS", "NAME"];

    if (pageSize) request.pageSize = pageSize; // 0 is treated as unset, so this is safe.
    if (sinceDate) request.query = `WHENMODIFIED>=${sinceDate}`;

    return request;
  },

  /**
   * readMore returns a read more query for Intacct using the given result ID
   * @param resultId	the result ID to read more from
   * @returns 		a ReadMore query with the specified result ID
   */
  readMore: (resultId: string) => {
    const request = new IA.Functions.Common.ReadMore();
    request.resultId = resultId;

    return request;
  },

  /**
   * Creates AP bill body
   * @param APBill
   * @returns
   */
  createAPBill: (APBill: IAPBill): IA.Functions.AccountsPayable.BillCreate => {
    const bill = new IA.Functions.AccountsPayable.BillCreate();
    bill.lines = [];

    //populate the billLine
    for (const line of APBill.lines) {
      const billLine = new IA.Functions.AccountsPayable.BillLineCreate();
      //populate the billLine
      billLine.vendorId = APBill?.vendorId;
      billLine.transactionAmount = line.transactionAmount;
      billLine.glAccountNumber = line.glAccountNumber;
      if (line.locationId) billLine.locationId = line.locationId;
      if (line.projectId) billLine.projectId = line.projectId;
      if (line.departmentNumber) billLine.departmentId = line.departmentNumber;
      billLine.memo = line.memo;
      if (line.classId) billLine.classId = line.classId;
      if (line.customerId) billLine.customerId = line.customerId;
      if (line.employeeId) billLine.employeeId = line.employeeId;
      bill.lines.push(billLine);
    }
    //populate the bill
    bill.dueDate = APBill.dueDate;
    bill.transactionDate = APBill.dueDate;
    bill.glPostingDate = APBill.dueDate;
    bill.vendorId = APBill.vendorId;
    bill.baseCurrency = APBill.baseCurrency;
    bill.transactionCurrency = APBill.transactionCurrency;
    bill.billNumber = APBill.billNumber;
    bill.exchangeRateValue = APBill.exchangeRateValue;
    if (APBill.approved !== undefined && APBill.approved !== null) {
      bill.action = APBill.approved ? "Submit" : "Draft";
    }

    return bill;
  },

  /**
   * Creates update AP bill body
   * @param recordNumber
   * @param APbillLines
   * @returns
   */
  createPostAPBillUpdateRequest: (
    recordNumber: number,
    APbillLines: IAPBillLine[],
    approved?: boolean,
  ): IA.Functions.AccountsPayable.BillCreate => {
    const bill = new IA.Functions.AccountsPayable.BillUpdate();
    bill.lines = [];

    //populate the billLine
    for (const line of APbillLines) {
      const billLine = new IA.Functions.AccountsPayable.BillLineCreate();
      billLine.transactionAmount = line.transactionAmount;
      billLine.glAccountNumber = line.glAccountNumber;
      if (line.locationId) billLine.locationId = line.locationId;
      if (line.projectId) billLine.projectId = line.projectId;
      if (line.departmentNumber) billLine.departmentId = line.departmentNumber;
      billLine.vendorId = line.vendorId;
      billLine.memo = line.memo;
      if (line.classId) billLine.classId = line.classId;
      if (line.customerId) billLine.customerId = line.customerId;
      bill.lines.push(billLine);
    }

    if (approved !== undefined && approved !== null) {
      bill.action = approved ? "Submit" : "Draft";
    }

    //populate bill
    bill.recordNo = recordNumber;

    return bill;
  },

  /**
   * Creates an API request to get a journal entry lines
   * @param recordNumber The record number of the journal entry to return
   * @param selectedFields The fields to return
   * @returns a ReadByQuery object
   */
  createGetJournalEntryLinesRequest: (
    recordNumber: number,
    selectedFields: string[] = [],
  ): IA.Functions.Common.ReadByQuery => {
    const request = new IA.Functions.Common.ReadByQuery();
    request.objectName = "GLENTRY";
    request.pageSize = DEFAULT_PAGE_SIZE;
    if (selectedFields.length > 0) {
      request.fields = selectedFields;
    }
    request.query = `BATCHNO = '${recordNumber}'`;
    return request;
  },
};
