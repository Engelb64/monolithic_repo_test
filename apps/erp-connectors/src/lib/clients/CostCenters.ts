import type { ICostCenter } from "@core/center-sdk/src/costcenters";
import { getLambdaServiceRequest, type IContext } from "@core/common";

export const CostCenters = {
  async getAll(ctx: IContext): Promise<ICostCenter[]> {
    const request = getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0", ctx);

    return await request.send();
  },
};
