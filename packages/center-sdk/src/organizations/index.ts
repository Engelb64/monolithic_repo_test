import { Utils, type IContext } from "@core/common";

import { type IOrganization, type OrgQueryParams } from "./IOrganization";

export * from "./IOrgPartners";

export * from "./IOrganization";

const organizationsCache: Record<string, IOrganization> = {};

export class Organizations {
  // CV3-22735 default to non-cached to prevent possible side-effects with logic that is not designed for this
  static async getOrganization(
    orgID: string,
    ctx: IContext,
    useCache = false,
  ): Promise<IOrganization> {
    const organization = organizationsCache[orgID];
    if (useCache && organization) {
      ctx.logger.info(`Getting org ${orgID} from cache...`);
      return organization;
    }

    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "GET",
      "/v3.0/{organizationID}",
      ctx,
    );
    request.pathParams = { organizationID: orgID };
    const result = await request.send();

    if (useCache) {
      organizationsCache[orgID] = result;
    }

    return result;
  }

  static async getOrganizationPrivate(
    orgID: string,
    ctx: IContext,
    useCache = false,
  ): Promise<IOrganization> {
    const organization = organizationsCache[orgID];
    if (useCache && organization) {
      ctx.logger.info(`Getting org ${orgID} from cache...`);
      return organization;
    }

    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "GET",
      "/v3.0/{organizationID}/private",
      ctx,
    );
    request.pathParams = { organizationID: orgID };
    const result = await request.send();

    if (useCache) {
      organizationsCache[orgID] = result;
    }

    return result;
  }

  static async getOrganizationsPrivate(
    ctx: IContext,
    params: OrgQueryParams = {},
  ): Promise<IOrganization[] | string[]> {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "POST",
      "/v3.0/search/orgs/private",
      ctx,
    );
    request.queryParams = {
      limit: params.limit ?? -1,
      skip: params.skip ?? 0,
      orgidsonly: params.returnOnlyIDs ?? false,
      status: params.status,
    };
    return request.send();
  }
}

export { type IChatbotConfig, type IOrganization } from "./IOrganization";
