import assert from "assert";
import * as IA from "@intacct/intacct-sdk";

import type { IContext } from "@core/common";

import IntacctClient from "../../lib/clients/IntacctClient";
import IntacctRequests from "../../lib/clients/IntacctRequests";

const IntacctTestRequests = {
  ...IntacctRequests,
  createGetLastJournalEntryExpenseByMerchantName: (
    merchantName: string,
  ): IA.Functions.Common.NewQuery.Query => {
    const request = new IA.Functions.Common.NewQuery.Query();
    request.assignFromObject("GLENTRY");
    const filter = new IA.Functions.Common.NewQuery.QueryFilter.Filter("DESCRIPTION");
    const orderBy = new IA.Functions.Common.NewQuery.QueryOrderBy.OrderDescending("RECORDNO");
    filter.like(`%${merchantName}%`);
    request.assignOrderBy([orderBy]);
    request.assignFilter(filter);
    request.assignSelectFields([
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCH_NUMBER"),
    ]);
    request.assignPageSize(1);
    return request;
  },
  createGetJournalEntriesByBatchNumber: (
    batchNumber: string,
  ): IA.Functions.Common.NewQuery.Query => {
    const request = new IA.Functions.Common.NewQuery.Query();
    request.assignFromObject("GLENTRY");
    const filter = new IA.Functions.Common.NewQuery.QueryFilter.Filter("BATCH_NUMBER");
    const orderBy = new IA.Functions.Common.NewQuery.QueryOrderBy.OrderDescending("RECORDNO");
    filter.equalTo(batchNumber);
    request.assignOrderBy([orderBy]);
    request.assignFilter(filter);
    request.assignSelectFields([
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCHNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("USERNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LINE_NO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TR_TYPE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ENTRY_DATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("AMOUNT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TRX_AMOUNT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCH_NUMBER"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCH_DATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BATCHTITLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTTITLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("STATISTICAL"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATIONKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATION"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATIONNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DESCRIPTION"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BASECURR"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CURRENCY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CLEARED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("EXCH_RATE_DATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("EXCHANGE_RATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("WHENCREATED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("WHENMODIFIED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CREATEDBY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("MODIFIEDBY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("STATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BILLABLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORDIMKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DEPARTMENT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PROJECTNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CLASSID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CUSTOMERID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORD_URL"),
    ]);
    request.assignPageSize(2);
    return request;
  },

  createGetLastVendorBillExpenseByMerchantName: (
    merchantName: string,
  ): IA.Functions.Common.NewQuery.Query => {
    const request = new IA.Functions.Common.NewQuery.Query();
    request.assignFromObject("APBILLITEM");
    const filter = new IA.Functions.Common.NewQuery.QueryFilter.Filter("ENTRYDESCRIPTION");
    const orderBy = new IA.Functions.Common.NewQuery.QueryOrderBy.OrderDescending("RECORDNO");
    filter.like(`%${merchantName}%`);
    request.assignOrderBy([orderBy]);
    request.assignFilter(filter);
    request.assignSelectFields([
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("OFFSETACCOUNTKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("OFFSETGLACCOUNTNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("OFFSETGLACCOUNTTITLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ACCOUNTTITLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PRENTRYOFFSETACCOUNTNO"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ENTRY_DATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("AMOUNT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TRX_AMOUNT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATIONID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("LOCATIONNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("ENTRYDESCRIPTION"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("EXCHANGE_RATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CURRENCY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BASECURR"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TOTALPAID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TRX_TOTALPAID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TOTALSELECTED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("TRX_TOTALSELECTED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BILLABLE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BILLED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RELEASETOPAY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("BASELOCATION"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("STATE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDTYPE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("WHENCREATED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("WHENMODIFIED"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("CREATEDBY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("MODIFIEDBY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORDID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORDIMKEY"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("VENDORNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PARTIALEXEMPT"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PAYMENTTAXCAPTURE"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("RECORD_URL"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DEPARTMENTID"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("DEPARTMENTNAME"),
      new IA.Functions.Common.NewQuery.QuerySelect.Field("PROJECTNAME"),
    ]);
    request.assignPageSize(1);
    return request;
  },
};
export class IntacctTestClient extends IntacctClient {
  async getJournalEntryExpenseByMerchantName(merchantName: string, ctx: IContext): Promise<any> {
    assert(merchantName, "Missing merchantName.");
    assert("ctx", "Missing ctx.");
    const requestByMerchant =
      IntacctTestRequests.createGetLastJournalEntryExpenseByMerchantName(merchantName);
    const responseByMerchant = await this.callAPI(requestByMerchant, ctx);

    const batchNumber = responseByMerchant.data[0].BATCH_NUMBER;
    assert(batchNumber, "Missing batchNumber.");

    const requestByBatchNumber =
      IntacctTestRequests.createGetJournalEntriesByBatchNumber(batchNumber);
    const responseByBatchNumber = await this.callAPI(requestByBatchNumber, ctx);

    const [line1, line2] = responseByBatchNumber.data;

    let creditLine, debitLine;

    if (Number.parseInt(line1.TR_TYPE) === -1) {
      creditLine = line1;
      debitLine = line2;
    } else {
      creditLine = line2;
      debitLine = line1;
    }

    return {
      creditLine,
      debitLine,
    };
  }

  async getVendorBillExpenseByMerchantName(merchantName: string, ctx: IContext): Promise<any> {
    assert(merchantName, "Missing merchantName.");
    assert("ctx", "Missing ctx.");
    const request = IntacctTestRequests.createGetLastVendorBillExpenseByMerchantName(merchantName);
    const response = await this.callAPI(request, ctx);
    const [expense] = response.data;
    return expense;
  }
}
