import fs from "fs";
import { afterAll, describe, expect } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Utils as CIDUtils } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import packageJSON from "../../package.json";
import * as Lambda from "../lambda";
import { ReceiptRecordStatus, type IReceiptRecord } from "../lib/data-access/Receipts";
import Utils from "../lib/Utils";
import { MockExpensesList } from "./MockData";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { CloudWatchEvents, ReceiptHelper, S3 } from "./utils";

describe("Receipt Parsing Tests", () => {
  beforeEach((context) => setup(context, { withDynamo: true }));
  afterAll(teardown);

  it("should queue up a receipt image to be parsed", async ({ ctx, callApi }) => {
    const receiptID = await ReceiptHelper.queueUpReceiptImage(ctx, callApi);

    //Make sure the record is in the table with the right status.
    const record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receiptID,
    });
    expect(record).to.exist;
    expect(record.status).to.equal("created");
  });

  it("should queue up a PDF document and synchronously parse it", async ({ ctx, callApi }) => {
    //Load the image from the file system.
    const fileName = "testReceipt.pdf";
    const buffer = fs.readFileSync(`${__dirname}/${fileName}`);

    //Get the upload URI...
    const bucket = Utils.getBucketName(ctx);
    const key = `${ctx.user.orgID}/${ctx.user.ID}/unexpensed/${fileName}`;
    const imageURI = S3.getSignedURI({ Bucket: bucket, Key: key });

    //Upload the image...
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    //Now call the spender agent service.
    const request = {
      httpMethod: "POST",
      url: "/v3.0/spend-data",
      body: {
        isSplit: false,
        metadata: "test metadata",
        URIs: [imageURI],
      },
    };

    const response = await callApi<{ ID: string }>(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body?.ID).to.exist;
    const pdfReceiptID = response.body?.ID;

    //Make sure the record is in the table with the right status.
    let record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: pdfReceiptID,
    });
    expect(record).to.exist;
    expect(record.status).to.equal("created");

    //Parse the PDF.
    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" });

    //Make sure the record is in the table with the right status.
    record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: pdfReceiptID,
    });
    console.log(record);
    expect(record).to.exist;
    expect(record.status).to.equal("processed");
    expect(record.parsedReceiptData?.rawData).to.exist;
    expect(record.parsedReceiptData?.rawData).to.include("no_reply@example.com");
  });

  it("should invoke the receipt image transmission job", async ({ ctx, callApi }) => {
    const receiptID = await ReceiptHelper.queueUpReceiptImage(ctx, callApi);

    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" });

    //Make sure the record is in the table with the right status.
    const record = await getDBClient(ctx).get<{ ID: string; status: string }>("SpendData", {
      ID: receiptID,
    });

    expect(record).to.exist;
    expect(record.status).to.equal("sent");
  });

  it("should invoke the receipt data receiver job", async ({ ctx, callApi }) => {
    const receiptID = await ReceiptHelper.queueUpReceiptImage(ctx, callApi);

    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" });
    await CloudWatchEvents.invokeLambda(Lambda, { action: "receiveReceiptData" });

    //Make sure the record is in the table with the right status.
    const record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receiptID,
    });

    expect(record).to.exist;
    expect(record.status).to.equal("processed");
    expect(record.parsedReceiptData).to.exist;
    expect(record.parsedReceiptData!.date).to.exist;
    expect(record.parsedReceiptData!.merchantName).to.exist;
    expect(record.parsedReceiptData!.rawData).to.exist;
    expect(record.parsedReceiptData!.time).to.exist;
    expect(record.parsedReceiptData!.total).to.exist;
  });

  it("should not match an expense when amount and minute are not the same", async ({
    ctx,
    callApi,
  }) => {
    const receiptID = await ReceiptHelper.queueUpReceiptImage(ctx, callApi);

    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" });
    await CloudWatchEvents.invokeLambda(Lambda, { action: "receiveReceiptData" });
    await CloudWatchEvents.invokeLambda(Lambda, { action: "matchReceipts" });

    //Make sure the record is in the table with the right status.
    const record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receiptID,
    });
    expect(record).to.exist;
    expect(record.status).to.equal("unmatched");
  });

  it("should match an expense when amount and minute are the same", async ({ ctx, callApi }) => {
    const receiptID = await ReceiptHelper.queueUpReceiptImage(ctx, callApi);

    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" });
    await CloudWatchEvents.invokeLambda(Lambda, { action: "receiveReceiptData" });
    await CloudWatchEvents.invokeLambda(Lambda, { action: "matchReceipts" });

    //Reset the record so we can try to match again.
    let record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receiptID,
    });
    expect(record).to.exist;
    expect(record.status).to.equal("unmatched");
    record.status = ReceiptRecordStatus.Processed;
    await getDBClient(ctx).write({
      tableName: "SpendData",
      itemToPut: record,
    });

    const expense: IExpense = {
      ID: CIDUtils.newID(),
      amount: 12345,
      dateTime: "2019-12-23T09:23:27",
      merchant: {
        name: "UBER*BELLEVUE",
        categoryCode: "4142",
        rawName: "UBER*BELLEVUE",
      },
      approvals: [],
      costCenterID: "",
      currencyCode: "",
      expenseTypeID: "",
      flags: [],
      hasSplits: false,
      isASplit: false,
      isMileage: false,
      isPersonal: false,
      isTransactionSettled: false,
      requiresAttention: false,
      splits: [],
      status: "unsubmitted",
      transactionID: "",
      userFullName: "",
      userID: "",
    };
    MockExpensesList.items.push(expense);

    //Run the matching job.
    await CloudWatchEvents.invokeLambda(Lambda, { action: "matchReceipts" });

    //Make sure the record is in the table with the right status.
    record = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receiptID,
    });

    expect(record).to.exist;
    expect(record.status).to.equal("matched");
    expect(record.expenseID).to.equal(expense.ID);
  });

  it("should shut down before running out of time", async ({ ctx }) => {
    //Add a record to the mock table so the check will run.
    let receipt = {
      ID: CIDUtils.newID(),
      status: "created",
    };
    await getDBClient(ctx).write({
      tableName: "SpendData",
      itemToPut: receipt,
    });

    //Inject the function that says how much time we have left before Lambda gets shut down.
    const context = {
      awsRequestId: CIDUtils.newID(),
      functionName: packageJSON.name,
      invokedFunctionArn: "x:y:z:bruce:563373298995",
      getRemainingTimeInMillis: () => {
        return 1000;
      },
    };

    await CloudWatchEvents.invokeLambda(Lambda, { action: "transmitReceiptImages" }, context);

    //Make sure the status on the record hasn't changed, since the job aborted.
    receipt = await getDBClient(ctx).get<IReceiptRecord>("SpendData", {
      ID: receipt.ID,
    });

    expect(receipt).to.exist;
    expect(receipt.status).to.equal("created");
  });
});
