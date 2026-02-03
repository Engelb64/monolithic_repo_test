import { getHttpClient, type IContext } from "@core/common";

import type { IResultParams } from "../data-access/Receipts";
import type IParsedReceipt from "./IParsedReceipt";
import type IUploadReceiptParams from "./IUploadReceiptParams";
import ReceiptParsingService, { type IUploadResponse } from "./ReceiptParsingService";

type IUploadReceiptResponse = {
  code: number;
  duplicate: boolean;
  duplicateToken: string;
  message: string;
  status: string;
  status_code: string;
  success: boolean;
  token: string;
};

export default class Tabscanner extends ReceiptParsingService {
  apiKey: string;
  baseURL: string;

  constructor(config) {
    super();

    if (!config) throw new Error("Missing OCR config.");

    this.apiKey = config.services?.tabscanner?.apiKey;
    if (!this.apiKey) throw new Error("Missing services.tabscanner.apiKey");

    this.baseURL = config.services?.tabscanner?.baseURL;
    if (!this.baseURL) throw new Error("Missing services.tabscanner.baseURL");
  }

  async getResults(params: IResultParams, ctx: IContext): Promise<IParsedReceipt> {
    const results = await downloadReceiptData({
      url: this.baseURL,
      apiKey: this.apiKey,
      token: params.token,
      ctx,
    });

    if (results.code === 202) {
      ctx.logger.info("Download results", results);

      const dataToMatch: IParsedReceipt = {
        date: "",
        merchantName: "",
        rawData: "",
        time: "",
        total: "",
      };

      // todo: we need to prep data for matching
      const tsTimestamp = results.result.date.split(" ");
      const [tsDate, tsTime] = tsTimestamp;

      dataToMatch.date = tsDate;
      dataToMatch.merchantName = results.result.establishment;
      dataToMatch.rawData = JSON.stringify(results.result);
      dataToMatch.time = tsTime;
      dataToMatch.total = results.result.total;

      ctx.logger.info("Data to Match", dataToMatch);

      return dataToMatch;
    } else if (results.code === 301) {
      //not available
      ctx.logger.info("Data not available yet.", results);

      // @ts-expect-error TS2322
      return null;
    } else {
      // @ts-expect-error TS2322
      return null;
    }
  }

  async upload(buffer: Buffer, ctx: IContext): Promise<IUploadResponse> {
    ctx.logger.info("Sending receipt image to Tabscanner...");
    const uploadResponse: any = await uploadReceipt({
      ctx,
      buffer,
      baseURL: this.baseURL,
      apiKey: this.apiKey,
    } as unknown as IUploadReceiptParams);

    if (uploadResponse.code !== 200 && uploadResponse.code !== 300) {
      throw new Error(uploadResponse.message);
    } else {
      ctx.logger.info("Image uploaded successfully.", uploadResponse);
    }

    return {
      getResultsParams: {
        token:
          uploadResponse.duplicate === true ? uploadResponse.duplicateToken : uploadResponse.token,
      },
    };
  }
}

async function downloadReceiptData(input: {
  apiKey: string;
  ctx: IContext;
  token: string;
  url: string;
}): Promise<any> {
  const { url, apiKey, token, ctx } = input;
  const URL = `${url}/${apiKey}/result/${token}`;
  ctx.logger.info(`GET ${URL}...`);

  try {
    const response = await getHttpClient(ctx).get(URL);

    return response.data;
  } catch (error) {
    ctx.logger.error("Unexpected error while trying to get OCR results.", { error });
    throw error;
  }
}

async function uploadReceipt({
  ctx,
  baseURL,
  apiKey,
  buffer,
}: IUploadReceiptParams): Promise<IUploadReceiptResponse> {
  try {
    const formData = new FormData();

    // using buffer to upload the image to TabScanner (s3 limitation)
    formData.append("file", new Blob([buffer]), "test.jpg");
    formData.append("documentType", "receipt"); // receipt (default), invoice, auto

    const response = await getHttpClient(ctx).post(`${baseURL}/${apiKey}/process`, formData);

    return response.data;
  } catch (error) {
    ctx.logger.error("ERROR: on sending image buffer to TabScanner", { error });
    throw error;
  }
}
