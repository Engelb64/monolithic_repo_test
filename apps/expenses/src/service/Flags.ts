import type { IFlag } from "@core/center-sdk";
import { Utils, type IPaginatedResponse } from "@core/common";

export class Flags {
  static async getAll(ctx, limit = -1): Promise<IPaginatedResponse<IFlag>> {
    const request = Utils.getLambdaServiceRequest("flags", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { limit };
    try {
      return await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode === 404) return null;
      ctx.logger.error("Error getting flags", { error: err });
      throw err;
    }
  }
}
