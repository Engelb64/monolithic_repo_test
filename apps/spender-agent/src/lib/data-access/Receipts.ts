import { Utils, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import type IParsedReceipt from "../ocr-clients/IParsedReceipt";

const TABLE_SHORT_NAME = "SpendData";

export type IReceiptRecord = {
  ID: string;
  imageURI: string;
  orgID: string;
  serviceName: string;
  status: ReceiptRecordStatus;
  userID: string;
  error?: any;
  expenseID?: string;
  getResultsParams?: IResultParams;
  imageHash?: string;
  parsedReceiptData?: IParsedReceipt;
  receiptMeta?: any;
  receivedDateTime?: string;
  transmittedDateTime?: string;
};

export type IResultParams = {
  token: string;
};

export enum ReceiptRecordStatus {
  Created = "created",
  Sending = "sending",
  Sent = "sent",
  Processing = "processing",
  Processed = "processed",
  Matching = "matching",
  Matched = "matched",
  NoMatch = "unmatched",
  Error = "error",
}

export class Receipts {
  public static async createRecord(input: {
    ctx: IContext;
    imageHash: string;
    imageURI: string;
    metadata: any;
  }): Promise<string> {
    const { ctx, imageHash, imageURI, metadata } = input;

    const record: IReceiptRecord = {
      ID: Utils.newID(),
      imageHash,
      receiptMeta: metadata,
      imageURI,
      orgID: ctx.user.orgID,
      serviceName: ctx.params?.ServiceName,
      status: ReceiptRecordStatus.Created,
      userID: ctx.user.ID,
    };

    if (imageURI.toLowerCase().includes(".pdf")) record.serviceName = "pdf2text";

    await Receipts.update(record, ctx);
    return record.ID;
  }

  // get receipts with Processed status to try to match
  public static async getToMatch(ctx: IContext): Promise<IReceiptRecord[]> {
    return await this.getByStatus(ReceiptRecordStatus.Processed, ctx);
  }

  // get receipts with Sent status to add metadata to
  public static async getAwaitingData(ctx: IContext): Promise<IReceiptRecord[]> {
    return await this.getByStatus(ReceiptRecordStatus.Sent, ctx);
  }

  // get receipts with Created status to send to OCR service
  public static async getToTransmit(ctx: IContext): Promise<IReceiptRecord[]> {
    return await this.getByStatus(ReceiptRecordStatus.Created, ctx);
  }

  public static async getByStatus(status, ctx: IContext): Promise<IReceiptRecord[]> {
    return await getDBClient(ctx).read(TABLE_SHORT_NAME, {
      indexName: "status-index",
      key: { status },
    });
  }

  public static async update(record: IReceiptRecord, ctx: IContext) {
    // 400KB = 400,000 bytes
    const MAX_DYNAMO_RECORD_SIZE = 400 * 1000;
    const recordSize = JSON.stringify(record).length;
    const sizeDifference = recordSize - MAX_DYNAMO_RECORD_SIZE;

    // record is bigger than max size
    if (sizeDifference > 0) {
      ctx.logger.warn(`Receipt record is bigger than 400KB, size: ${recordSize} bytes`);
      ctx.logger.warn("Truncating rawData...");

      if (record.parsedReceiptData?.rawData) {
        const { rawData } = record.parsedReceiptData;
        const truncatedLength = rawData.length - sizeDifference;

        if (truncatedLength >= 0) {
          record.parsedReceiptData.rawData = rawData.slice(0, truncatedLength);
        }
      }
    }

    await getDBClient(ctx).write({
      tableName: TABLE_SHORT_NAME,
      itemToPut: record,
    });
  }
}
