import { Time, type IContext } from "@core/common";

import { ReceiptRecordStatus, Receipts, type IReceiptRecord } from "../data-access/Receipts";
import ReceiptParsingServices from "../ocr-clients/ReceiptParsingServices";
import Utils from "../Utils";
import Job from "./Job";

export default class ReceiptImageTransmitter extends Job {
  async getRecords(ctx: IContext): Promise<IReceiptRecord[]> {
    ctx.logger.verbose("Looking for receipts images to send to the OCR service.");
    const records = await Receipts.getToTransmit(ctx);
    ctx.logger.info(`${records.length} records found to be sent to OCR service.`);
    return records;
  }

  async processRecord(record: IReceiptRecord, ctx: IContext) {
    try {
      const params = Utils.parseURI(record.imageURI);
      if (!params.Bucket) return;

      const imageBuffer = await Utils.getImageFromS3(params, ctx);
      if (!imageBuffer) return;

      record.transmittedDateTime = Time.now();

      //Send the receipt...
      ctx.logger.info(`Transmitting receipt image to ${record.serviceName} service...`);
      const service = await ReceiptParsingServices.getService(record.serviceName, ctx);
      const results = await service.upload(imageBuffer, ctx);

      //Add props to indicate of the receipt was parsed already, or if we need to queue it up
      //to get the data later.
      if (results.receiptData) {
        record.status = ReceiptRecordStatus.Processed;

        //TODO: Where is the proper place to save the parsed data?
        //Make sure the parsed data gets saved.
        record.parsedReceiptData = results.receiptData;
      } else {
        record.status = ReceiptRecordStatus.Sent;
        record.getResultsParams = results.getResultsParams;
      }
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.message.startsWith("The specified key does not exist.")) {
        record.status = ReceiptRecordStatus.Error;
        record.error =
          "The receipt was attached manually or deleted prior to sending to the OCR service.";
        ctx.logger.info(record.error);
      } else {
        ctx.logger.error("Failed to transmit receipt image to OCR service.", {
          environment: ctx.env,
          fileName: record.imageURI,
          reason: error,
          recordID: record.ID,
          service: record.serviceName,
          user: `${ctx.user.loginID} (${ctx.user.firstName} ${ctx.user.lastName})`,
        });

        record.status = ReceiptRecordStatus.Error;
        record.error = error;
      }
    } finally {
      ctx.logger.info("Persisting record to DB.", record);
      await Receipts.update(record, ctx);
    }
  }
}
