import pdf from "pdf-parse/lib/pdf-parse";

import type { IContext } from "@core/common";

import type IParsedReceipt from "./IParsedReceipt";
//https://www.npmjs.com/package/pdf-parse
import ReceiptParsingService, { type IUploadResponse } from "./ReceiptParsingService";

export default class PDFtoText extends ReceiptParsingService {
  constructor() {
    super();
  }

  async getResults(params: any, ctx: IContext): Promise<IParsedReceipt> {
    //NOTE: PDF text extract does the processing in one call.
    throw new Error("Not implemented.");
  }

  async upload(buffer: Buffer, ctx: IContext): Promise<IUploadResponse> {
    ctx.logger.info("Parsing text from PDF...");

    //https://www.npmjs.com/package/pdf-parse
    const data = await pdf(buffer);

    ctx.logger.info("Receipt image parsed successfully.", data);

    return {
      receiptData: {
        date: null,
        rawData: data.text,
        time: null,
        total: null,
      },
    };
  }
}
