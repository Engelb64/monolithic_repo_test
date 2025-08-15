import type { IContext } from "@core/common";

import { ReceiptRecordStatus, Receipts, type IReceiptRecord } from "../data-access/Receipts";
import ReceiptParsingServices from "../ocr-clients/ReceiptParsingServices";
import Job from "./Job";

export default class ReceiptDataReceiver extends Job {
  async getRecords(ctx: IContext): Promise<IReceiptRecord[]> {
    ctx.logger.info("Looking for records waiting for spend data.");
    const records = await Receipts.getAwaitingData(ctx);
    ctx.logger.info(`${records.length} records found.`);
    return records;
  }

  async processRecord(record: IReceiptRecord, ctx: IContext) {
    try {
      ctx.logger.info(`Retrieving receipt metadata from ${record.serviceName} service...`);
      const service = await ReceiptParsingServices.getService(record.serviceName, ctx);
      if (!record.getResultsParams) return;
      const results = await service.getResults(record.getResultsParams, ctx);

      record.status = ReceiptRecordStatus.Processed;
      record.parsedReceiptData = results;
    } catch (error) {
      ctx.logger.error("Failed to get parsed receipt image data from OCR service.", {
        environment: ctx.env,
        fileName: record.imageURI,
        reason: error,
        recordID: record.ID,
        service: record.serviceName,
        user: `${ctx.user.loginID} (${ctx.user.firstName} ${ctx.user.lastName})`,
      });

      record.status = ReceiptRecordStatus.Error;
      record.error = error;
    } finally {
      ctx.logger.info("Persisting record to DB.", record);
      await Receipts.update(record, ctx);
    }
  }
}
