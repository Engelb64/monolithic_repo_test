import type { IOrganization } from "@core/center-sdk";
import { getLambdaServiceRequest, type IContext } from "@core/common";

export const Organizations = {
  async get(orgID: string, ctx: IContext): Promise<IOrganization> {
    const request = getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "GET",
      "/v3.0/{organizationID}",
      ctx,
    );

    request.pathParams = { organizationID: orgID };

    return await request.send();
  },
};
