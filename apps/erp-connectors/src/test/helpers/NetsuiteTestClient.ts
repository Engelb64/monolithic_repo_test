import assert from "assert";
import _ from "lodash";

import type { IContext } from "@core/common";

import { NetsuiteClient } from "../../lib/clients/NetsuiteClient";
import NetSuiteRequests from "../../lib/clients/NetsuiteRequests";

type CenterExpenseData = {
  /** Center Expense type */
  accountRefName?: string;
  // Amount from Center expense
  amount?: number;
  balance?: number;
  createdDate?: string;
  department?: string;
  dueDate?: string;
  // Center Employee Name
  entityRefName?: string;
  lineNumber?: number;
  location?: {
    name?: string;
  };
  memo?: string;
  netsuiteTransactionId?: string;
  selectedCustomList?: string;
  selectedCustomSegment?: string;
  subsidiary?: {
    mainAddress?: any;
    name?: string;
    returnAddress?: any;
    shippingAddress?: any;
  };
  // date from Center
  tranDate?: string;
  type?: "VendBill" | "Journal";
};

type GetVendorBillExpensesInput = {
  account: string;
  uniqueMerchant: string;
  isNegative?: boolean;
};

export class NetsuiteTestClient extends NetsuiteClient {
  async getSyncedExpenseData(ctx: IContext, account: string, uniqueMerchant: string) {
    assert(ctx, "Missing ctx.");

    const transactionLineQuery = `SELECT * FROM transactionline WHERE memo like '%${uniqueMerchant}%' ORDER BY uniquekey DESC FETCH FIRST 1 ROWS ONLY`;
    const transactionLineRequest = NetSuiteRequests.createQueryRequest(
      account,
      transactionLineQuery,
    );
    const transactionLineResponse = await this.callAPI(ctx, {
      method: transactionLineRequest.method,
      url: transactionLineRequest.url,
      body: transactionLineRequest.body,
    });

    const netsuiteTransactionId = transactionLineResponse?.data?.items?.[0]?.transaction;
    assert(netsuiteTransactionId, "Missing netsuiteTransactionId.");

    const transactionQuery = `SELECT * FROM transaction WHERE id = '${netsuiteTransactionId}'`;
    const transactionRequest = NetSuiteRequests.createQueryRequest(account, transactionQuery);
    const transactionResponse = await this.callAPI(ctx, {
      method: transactionRequest.method,
      url: transactionRequest.url,
      body: transactionRequest.body,
    });
    const externalID = transactionResponse?.data?.items?.[0]?.externalid;
    assert(externalID, "Missing externalID.");

    const externalIDURL = NetSuiteRequests.getJournalEntryByExternalIDURL(
      account.replace("_", "-").toLowerCase(),
      externalID,
    );
    const journalEntryResponse = await this.callAPI(ctx, {
      method: "GET",
      url: externalIDURL,
    });
    const journalEntry = journalEntryResponse?.data;
    assert(journalEntry, "Missing journalEntry.");

    const linksResponse = await this.callAPI(ctx, {
      method: "GET",
      // @ts-expect-error TS18048
      url: _.nth(journalEntry.line.links, -1).href,
    });
    const line1 = await this.callAPI(ctx, {
      method: "GET",
      // @ts-expect-error TS18048
      url: _.nth(linksResponse.data.items, -1).links[0].href,
    });
    const line2 = await this.callAPI(ctx, {
      method: "GET",
      // @ts-expect-error TS18048
      url: _.nth(linksResponse.data.items, -2).links[0].href,
    });
    let creditLine, debitLine;
    if (_.has(line1, "credit")) {
      creditLine = line1.data;
      debitLine = line2.data;
    } else {
      creditLine = line2.data;
      debitLine = line1.data;
    }

    return {
      creditLine,
      debitLine,
      subsidiary: journalEntry?.subsidiary?.refName,
    };
  }

  async getVendorBillExpenses(
    ctx: IContext,
    { account, uniqueMerchant, isNegative }: GetVendorBillExpensesInput,
  ) {
    assert(ctx, "Missing ctx.");
    const centerExpenseData: CenterExpenseData = {};

    const query =
      `SELECT * FROM transactionline WHERE memo like '%${uniqueMerchant}%'` +
      " ORDER BY uniquekey DESC FETCH FIRST 1 ROWS ONLY";

    const request = NetSuiteRequests.createQueryRequest(account, query);
    const response = await this.callAPI(ctx, {
      method: request.method,
      url: request.url,
      body: request.body,
    });

    centerExpenseData.netsuiteTransactionId = response?.data?.items?.[0]?.transaction;
    assert(centerExpenseData.netsuiteTransactionId, "Missing netsuiteTransactionId.");
    const transactionQuery = `SELECT * FROM transaction WHERE id = '${centerExpenseData.netsuiteTransactionId}'`;
    const transactionRequest = NetSuiteRequests.createQueryRequest(account, transactionQuery);
    const transactionResponse = await this.callAPI(ctx, {
      method: transactionRequest.method,
      url: transactionRequest.url,
      body: transactionRequest.body,
    });
    const externalIdUrl = NetSuiteRequests.getVendorBillByExternalIDURL(
      account.replace("_", "-").toLowerCase(),
      transactionResponse.data.items[0].externalid,
    );
    const responseVendorBill = await this.callAPI(ctx, {
      method: "GET",
      url: externalIdUrl,
    });
    assert(responseVendorBill.data.expense, "Failed VendorBill request.");

    const expenseLinks = responseVendorBill.data.expense.links;
    const expenseHref = expenseLinks.at(-1).href;
    const expense = await this.callAPI(ctx, {
      method: "GET",
      url: expenseHref,
    });

    // taking the last one as in vendor bill, expenses stack in one Bill
    centerExpenseData.lineNumber = expense.data.items.length - 1;
    if (isNegative) {
      // negative transactions create two lines
      centerExpenseData.lineNumber = expense.data.items.length - 2;
    }
    const lastExpenseItem = expense.data.items[centerExpenseData.lineNumber];
    const expenseItems = await this.callAPI(ctx, {
      method: "GET",
      url: lastExpenseItem.links[0].href,
    });

    // Get transaction type
    centerExpenseData.type = transactionResponse.data.items[0].type;
    assert(centerExpenseData.type, "Missing type.");

    // Get createdDate
    centerExpenseData.createdDate = responseVendorBill.data.createdDate;
    assert(centerExpenseData.createdDate, "Missing createdDate.");

    // Get dueDate
    centerExpenseData.dueDate = responseVendorBill.data.dueDate;
    assert(centerExpenseData.dueDate, "Missing dueDate.");

    // Get tranDate
    centerExpenseData.tranDate = responseVendorBill.data.tranDate;
    assert(centerExpenseData.tranDate, "Missing tranDate.");

    // Get balance
    centerExpenseData.balance = responseVendorBill.data.balance;
    assert(centerExpenseData.balance, "Missing balance.");

    // Get amount
    centerExpenseData.amount = expenseItems.data.amount;
    assert(centerExpenseData.amount, "Missing amount.");

    // Get accountRefName
    centerExpenseData.accountRefName = expenseItems.data.account.refName;
    assert(centerExpenseData.accountRefName, "Missing accountRefName.");

    // Get memo
    centerExpenseData.memo = expenseItems.data.memo;
    assert(centerExpenseData.memo, "Missing memo.");

    // Get entityRefName - Center Employee Name
    centerExpenseData.entityRefName = responseVendorBill.data.entity.refName;
    assert(centerExpenseData.entityRefName, "Missing entityRefName.");

    // Get subsidiary
    const subsidiaryLinks = responseVendorBill.data.subsidiary.links;
    const subsidiary = await this.callAPI(ctx, {
      method: "GET",
      url: subsidiaryLinks[0].href,
    });

    centerExpenseData.subsidiary = subsidiary.data;
    assert(centerExpenseData.subsidiary, "Missing subsidiary.");

    // Get department
    centerExpenseData.department = expenseItems.data.department.refName;
    assert(centerExpenseData.department, "Missing department.");

    // Get location
    const locationDetails = await this.callAPI(ctx, {
      method: "GET",
      url: expenseItems.data.location.links[0].href,
    });
    centerExpenseData.location = locationDetails.data;
    assert(centerExpenseData.location, "Missing location.");

    // Get customSegment
    centerExpenseData.selectedCustomSegment = expenseItems.data.cseg4.refName;
    assert(centerExpenseData.selectedCustomSegment, "Missing csseg4.");

    // Get customList
    centerExpenseData.selectedCustomList = expenseItems.data.custcol2.refName;
    assert(centerExpenseData.selectedCustomList, "Missing custcol2.");

    NetsuiteClient.checkResponseForErrors(response);

    return centerExpenseData;
  }
}
