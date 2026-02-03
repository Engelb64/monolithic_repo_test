import { ContentType, CORS_PROXY, createAxios, Utils, type IContext } from "@core/common";

export * from "./types";

export class Receipts {
  static getReceipts(ctx: IContext, expenseID: string) {
    const request = Utils.getLambdaServiceRequest("receipts", 3, 0, "GET", "/v3.0/imageuris", ctx);
    request.queryParams = {
      expenseid: expenseID,
    };
    return request.send();
  }

  static async getUploadUrl(
    ctx: IContext,
    expenseID?: string,
    isTmcReceipt?: boolean,
  ): Promise<string> {
    const request = Utils.getLambdaServiceRequest("receipts", 3, 0, "GET", "/v3.0/uploaduri", ctx);
    request.queryParams = {
      contenttype: ContentType.pdf,
    };
    if (expenseID) {
      request.queryParams.expenseid = expenseID;
    }
    if (isTmcReceipt) {
      request.queryParams.istmcreceipt = isTmcReceipt;
    }
    const response = await request.send();
    return response?.URI;
  }

  static async deleteReceipts(ctx: IContext, expenseID: string): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "receipts",
      3,
      0,
      "DELETE",
      "/v3.0/deletereceipts",
      ctx,
    );
    request.queryParams = {
      expenseid: expenseID,
    };
    return request.send();
  }

  static uploadReceipt(url: string, file: Buffer): Promise<void> {
    return createAxios().put(`${CORS_PROXY}/${url}`, file, {
      headers: {
        "Content-Type": ContentType.pdf,
        origin: CORS_PROXY,
      },
    });
  }
}
