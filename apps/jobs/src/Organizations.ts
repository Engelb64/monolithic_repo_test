import _ from "lodash";

import { type IOrganization } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

export class Organizations {
  static async getOrganizationIDs(
    ctx: IContext,
    limit?: number | null,
    skip?: number | null,
  ): Promise<string[]> {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "POST",
      "/v3.0/search/orgs/private",
      ctx,
    );

    request.queryParams = { limit: limit ?? -1, skip: skip ?? 0, orgidsonly: true };
    let orgIDs: string[] = [];
    try {
      orgIDs = await request.send();
      ctx.logger.verbose("Get all OrganizationIDs response received: ", `${orgIDs?.length} orgs`);
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.statusCode != 404) {
        ctx.logger.error("error requesting orgIDs", { error });
        throw error;
      }
    }

    return orgIDs ?? [];
  }

  static async getAllCreditOrgsIDs(
    ctx: IContext,
    limit?: number | null,
    skip?: number | null,
  ): Promise<string[]> {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "POST",
      "/v3.0/search/orgs/private",
      ctx,
    );

    request.queryParams = { limit: limit ?? -1, skip: skip ?? 0 };
    let creditOrgIDs: string[] = [];
    try {
      const orgs = await request.send();
      if (orgs.length > 0) {
        ctx.logger.verbose("Get all Organizations response received: ", `${orgs.length} orgs`);
        const creditOrgs = orgs.filter(
          (org) => !_.isNil(_.find(org.cardPrograms, (p) => p.active && !!p.comdataID)),
        );
        creditOrgIDs = creditOrgs.map((org) => org.ID);
      }
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.statusCode != 404) {
        ctx.logger.error("error requesting creditOrgIDs", { error });
        throw error;
      }
    }
    ctx.logger.verbose("Returning all credit orgIDs ", `${creditOrgIDs.length} orgs`);

    return creditOrgIDs ?? [];
  }

  static async getOrgByID(orgID: string, ctx: IContext): Promise<IOrganization> {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "GET",
      "/v3.0/{organizationID}/private",
      ctx,
    );

    request.pathParams = { organizationID: orgID };
    return await request.send();
  }
}
