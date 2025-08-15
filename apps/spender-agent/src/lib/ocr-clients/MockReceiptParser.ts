import { Utils, type IContext } from "@core/common";

import type IParsedReceipt from "./IParsedReceipt";
import ReceiptParsingService, { type IUploadResponse } from "./ReceiptParsingService";

const parsedData: IParsedReceipt = {
  date: "12-23-19",
  merchantName: "Taco King of Seattle",
  rawData: "Some raw data string",
  time: "09:23:27",
  total: "123.45",
};

export default class MockReceiptParser extends ReceiptParsingService {
  constructor(config?) {
    super();
  }

  async getResults(params: any, ctx: IContext): Promise<IParsedReceipt> {
    return parsedData;
  }

  async upload(buffer: Buffer): Promise<IUploadResponse> {
    return {
      getResultsParams: {
        token: Utils.newID(),
      },
    };
  }
}
