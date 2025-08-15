import type { IContext } from "@core/common";

import type { IResultParams } from "../data-access/Receipts";
import type IParsedReceipt from "./IParsedReceipt";

export type IUploadResponse = {
  getResultsParams?: IResultParams;
  receiptData?: IParsedReceipt;
};

abstract class ReceiptParsingService {
  abstract getResults(params: any, ctx: IContext): Promise<IParsedReceipt>;

  abstract upload(buffer: Buffer, ctx: IContext): Promise<IUploadResponse>;
}

export default ReceiptParsingService;
