import type { IOrganization } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

export class Organization {
  static async getOrganizationByAccountCode(
    accountCode: string,
    ctx: IContext,
  ): Promise<IOrganization> {
    if (!accountCode) {
      ctx.logger.error("Account Code required for getOrganizationByAccountCode but not provided");
      throw ApiResponse.invalidRequest("Account Code required but not provided");
    }
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "POST",
      "/v3.0/search/{accountCode}/private",
      ctx,
    );
    request.pathParams = { accountCode };

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const org: IOrganization = await request.send().catch((err: unknown) => {
      ctx.logger.warn(`Could not get org by accountCode ${accountCode}.`, {
        error: err,
      });
      return null;
    });
    return org;
  }
}
