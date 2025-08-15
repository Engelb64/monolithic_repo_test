import type { IContext } from "@core/common";

type IUploadReceiptParams = {
  apiKey: string;
  baseURL: string;
  buffer: Buffer;
  ctx: IContext;
};

export default IUploadReceiptParams;
