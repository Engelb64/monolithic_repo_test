import assert from "assert";
import * as IA from "@intacct/intacct-sdk";
import _ from "lodash";

import { isValidDateTime } from "@core/common";

import type { IAccount } from "../connectors/base/IAccount";
import type { ICostCenter } from "../connectors/base/ICostCenter";
import type { IVendor } from "../connectors/intacct/IDimensionResponseFromIntacct";
import { JournalEntryUpdate } from "./IntacctJournalEntryUpdate";

export default class IntacctDataConverters {
  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns Record number of the newly created contact
   */
  static convertCreateContactResponse(response): string | undefined {
    assert(response, "Missing response.");

    //
    //Entity docs: https://developer.intacct.com/api/company-console/contacts/#create-contact
    //
    return response?.data?.RECORDNO;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns Record number of the newly created journal entry
   */
  static convertCreateJournalEntryResponse(response): string | undefined {
    //
    //Entity docs: https://developer.intacct.com/api/general-ledger/journal-entries/#create-journal-entry
    //
    return response.data?.[0]?.RECORDNO;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns Record number of the newly created vendor
   */
  static convertCreateVendorResponse(response): string | undefined {
    assert(response, "Missing response.");

    //
    //Entity docs: https://developer.intacct.com/api/accounts-payable/vendors/#create-vendor
    //
    return Number.parseInt(response?.count) > 0 ? response.data?.[0]?.VENDORID : undefined;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns An array of general ledger accounts
   */
  static convertGetAllAccountsResponse(response): IAccount[] {
    assert(response, "Missing response.");

    //Legacy Intacct connector used GL account code as the account ID, which is incorrect.
    //However, using the actual ID caused regressons when switching customers from the
    //V1 Cloudsnap connector to the V2 native connector.
    return _.map(response.data, (item) => {
      return {
        //ID: item.RECORDNO,
        ID: item.ACCOUNTNO,
        code: item.ACCOUNTNO,
        name: item.TITLE,
        type: item.ACCOUNTTYPE,
      };
    });
  }

  static convertGetAllEmployeesResponse(response) {
    assert(response, "Missing response.");

    return _.map(response.data, (item) => {
      //Intacct is rejecting the value of RECORDNO as the ID of the employee
      //during export, so we're going to try EMPLOYEEID instead.
      return {
        ID: item.EMPLOYEEID,
        name: item.TITLE,
      };
    });
  }

  /**
   * Converts an Intacct API response for a list of dimensions
   * @param response The response from the API call
   * @returns An object with jsut data, resultId, and numRemaining
   */
  static convertGetAllDimensionsResponse(response) {
    assert(response, "Missing response.");
    assert(response.data, "Missing response.data");

    const { data, numRemaining, resultId } = response;

    return { data, numRemaining, resultId };
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns An array of accounts
   */
  static convertGetAllContactsResponse(response) {
    assert(response, "Missing response.");

    return _.map(response.data, (item) => {
      return {
        recordNumber: item.RECORDNO,
        contactName: item.CONTACTNAME,
        companyName: item.COMPANYNAME,
        firstName: item.FIRSTNAME,
        initial: item.INITIAL,
        lastName: item.LASTNAME,
        status: item.STATUS,
        visible: item.VISIBLE,
      };
    });
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns An array of general ledger accounts
   */
  static convertGetAllDepartmentsResponse(response): ICostCenter[] {
    assert(response, "Missing response.");

    return _.map(response.data, (item) => {
      //Intacct is rejecting the value of RECORDNO as the ID of the department
      //during export, so we're going to try DEPARTMENTID instead.
      return {
        ID: item.DEPARTMENTID,
        name: item.TITLE,
        parentID: item.PARENTID && item.PARENTID.length !== 0 ? item.PARENTID : null,
      };
    });
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns An array of locations
   */
  static convertGetAllLocationsResponse(response) {
    assert(response, "Missing response.");

    return _.map(response.data, (item) => {
      return {
        ID: item.LOCATIONID,
        name: item.NAME,
        parentID: item.PARENTID && item.PARENTID.length !== 0 ? item.PARENTID : null,
      };
    });
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns the requested AP bill
   */
  static convertGetAPBillByIDResponse(response) {
    assert(response, "Missing response.");
    if (response.count > 0) {
      const vendorBill = {
        recordNumber: response.data[0].RECORDNO,
        currency: response.data[0].CURRENCY,
        description: response.data[0].DESCRIPTION,
        description2: response.data[0].DESCRIPTION2,
        docNumber: response.data[0].DOCNUMBER,
        lines: response.data[0].APBILLITEMS,
        payToContactName: response.data[0].PAYTOCONTACTNAME,
        recordID: response.data[0].RECORDID,
        returnToContactName: response.data[0].RETURNTOCONTACTNAME,
        state: response.data[0].STATE,
        vendor: response.data[0].VENDOR,
      };
      return vendorBill;
    }
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns the requested AP bill
   */
  static convertGetAPBillByBillNumberResponse(response) {
    assert(response, "Missing response.");
    if (response.count > 0) {
      const vendorBill = {
        recordNumber: response.data[0].RECORDNO,
        currency: response.data[0].CURRENCY,
        description: response.data[0].DESCRIPTION,
        description2: response.data[0].DESCRIPTION2,
        docNumber: response.data[0].DOCNUMBER,
        lines: response.data[0].APBILLITEMS,
        payToContactName: response.data[0].PAYTOCONTACTNAME,
        recordID: response.data[0].RECORDID,
        returnToContactName: response.data[0].RETURNTOCONTACTNAME,
        state: response.data[0].STATE,
        vendor: response.data[0].VENDOR,
      };
      return vendorBill;
    }
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns the requested AP VendorID
   */
  static convertGetAPVendorByVendorName(response): IVendor | undefined {
    assert(response, "Missing response.");
    return Number.parseInt(response?.count) > 0 ? response.data[0] : undefined;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns the requested GL account number
   */
  static convertGetGLAccountByAccountName(response) {
    assert(response, "Missing response.");
    return Number.parseInt(response?.count) > 0 ? response.data[0] : undefined;
  }

  /**
   * Converts the API response
   * @param response
   * @returns
   */
  static convertGetDepartmentByDepartmentName(response) {
    assert(response, "Missing response.");

    return Number.parseInt(response?.count) > 0 ? response.data[0] : undefined;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns A customer object
   */
  static convertGetCustomerResponse(response) {
    assert(response, "Missing response.");

    return {
      recordNumber: response.data[0].RECORDNO,
      customerID: response.data[0].CUSTOMERID,
      name: response.data[0].NAME,
    };
  }

  /**
   * Converts the API response
   * @param response
   * @returns
   */
  static convertCreateAPBillResponse(response) {
    assert(response, "Missing response.");

    return response.key;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns A journal entry object
   */
  static convertGetJournalEntryByIDResponse(response, expectEntities = true): JournalEntryUpdate {
    assert(response, "Missing response.");

    const [data] = response.data;

    const je = new JournalEntryUpdate();
    je.recordNo = data.RECORDNO;
    je.description = data.BATCH_TITLE;
    je.postingDate = data.BATCH_DATE;
    je.journalSymbol = data.JOURNAL;
    je.lines = [];

    if (expectEntities) {
      // If we expect to receive entities in response, but have not received them,
      // It is better to fail, then to risk wiping out previous data
      data.ENTRIES.glentry.forEach((line) => {
        const intacctJournalEntryLine =
          IntacctDataConverters.convertLineResponseToJournalEntryLine(line);

        je.lines.push(intacctJournalEntryLine);
      });
    }

    return je;
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns A dictionary of journal entry objects by their external IDs
   */
  static convertQueryJournalEntriesByExternalIDsResponse(
    response,
  ): Record<string, JournalEntryUpdate> {
    assert(response, "Missing response.");

    return response.data.reduce((result, data) => {
      const je = new JournalEntryUpdate();
      je.recordNo = data.RECORDNO;
      je.description = data.BATCH_TITLE;
      je.postingDate = data.BATCH_DATE;
      je.journalSymbol = data.JOURNAL;
      je.lines = [];
      result[data.REFERENCENO] = je;
      return result;
    }, {});
  }

  /**
   * Converts the API response
   * @param response The response from the API call
   * @returns A dictionary of journal entry objects by their parent's IDs
   */
  static convertQueryJournalEntryLinesByJournalEntryIDsResponse(
    response,
  ): Record<string, IA.Functions.GeneralLedger.AbstractGlEntry[]> {
    assert(response, "Missing response.");

    return response.data.reduce((result, data) => {
      const intacctJournalEntryLine = new IA.Functions.GeneralLedger.JournalEntryLineCreate();

      intacctJournalEntryLine.locationId = data.LOCATION;
      intacctJournalEntryLine.departmentId = data.DEPARTMENT;
      intacctJournalEntryLine.glAccountNumber = data.ACCOUNTNO;
      intacctJournalEntryLine.transactionCurrencyCode = data.CURRENCY;
      intacctJournalEntryLine.classId = data.CLASSID;
      intacctJournalEntryLine.projectId = data.PROJECTID;
      intacctJournalEntryLine.customerId = data.CUSTOMERID;
      intacctJournalEntryLine.employeeId = data.EMPLOYEEID;
      intacctJournalEntryLine.transactionAmount =
        data.TR_TYPE === "-1" ? -1 * data.TRX_AMOUNT : data.TRX_AMOUNT;

      intacctJournalEntryLine.memo = data.DESCRIPTION;

      result[data.BATCHNO] ??= [];
      result[data.BATCHNO].push(intacctJournalEntryLine);
      return result;
    }, {});
  }

  /**
   * Converts the API response
   * @param response
   * @returns
   */
  static convertUpdateAPBillByIDResponse(response) {
    assert(response, "Missing response.");

    return response.status;
  }

  /**
   * fromDateForIntacct converts dates to the formate that Intacct likes: MM/DD/YYYY.
   * @param isoDate - a date in the ISO 8601 format
   * @param dateWithTime - toggle to return date with time or without time
   * @returns a date in MM/DD/YYYY format
   */
  public static convertISODateToIntacctDate(isoDate: string, dateWithTime: boolean): string {
    // @ts-expect-error TS2322
    if (isoDate == null) return null;

    assert(isValidDateTime(isoDate), `received unacecptable date: ${isoDate}`);

    const date = new Date(isoDate);

    const month = _.padStart(String(date.getUTCMonth() + 1), 2, "0");
    const day = _.padStart(String(date.getUTCDate()), 2, "0");
    const year = String(date.getUTCFullYear());
    const hour = _.padStart(String(date.getUTCHours()), 2, "0");
    const minutes = _.padStart(String(date.getUTCMinutes()), 2, "0");
    const seconds = _.padStart(String(date.getUTCSeconds()), 2, "0");

    let dateFormat = `${month}/${day}/${year}`;

    //toggle to return date with time or without time
    if (dateWithTime) {
      dateFormat = `${month}/${day}/${year} ${hour}:${minutes}:${seconds}`;
    }
    return dateFormat;
  }

  /**
   * Converts the API response
   * @param line
   * @returns A journal entry line object
   */
  public static convertLineResponseToJournalEntryLine(
    line,
  ): IA.Functions.GeneralLedger.AbstractGlEntry {
    const intacctJournalEntryLine = new IA.Functions.GeneralLedger.JournalEntryLineCreate();

    intacctJournalEntryLine.locationId = line.LOCATION;
    intacctJournalEntryLine.departmentId = line.DEPARTMENT;
    intacctJournalEntryLine.glAccountNumber = line.ACCOUNTNO;
    intacctJournalEntryLine.transactionCurrencyCode = line.CURRENCY;
    intacctJournalEntryLine.classId = line.CLASSID;
    intacctJournalEntryLine.projectId = line.PROJECTID;
    intacctJournalEntryLine.customerId = line.CUSTOMERID;
    intacctJournalEntryLine.employeeId = line.EMPLOYEEID;
    intacctJournalEntryLine.transactionAmount =
      line.TR_TYPE === "-1" ? -1 * line.TRX_AMOUNT : line.TRX_AMOUNT;

    intacctJournalEntryLine.memo = line.DESCRIPTION;
    intacctJournalEntryLine.vendorId = line.VENDORID;

    return intacctJournalEntryLine;
  }

  /**
   * Removes the timezone information from a date string in the format 'YYYY-MM-DDTHH:mm:ss-TZ',
   * where TZ is the timezone offset in the format ±HH:mm. The modified date string is returned
   * without the timezone information.
   * @param {string} dateString - The input date string with timezone information.
   * @returns {string} - The modified date string without timezone information.
   */
  public static removeTimeZone(dateString: string): string {
    const dateWithoutTimeZone = dateString.replace(/[-+]\d{2}:\d{2}$/, "");
    return dateWithoutTimeZone;
  }
}
