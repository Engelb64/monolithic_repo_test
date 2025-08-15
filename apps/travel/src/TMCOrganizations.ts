import { TMCName, UtilsService, type IOrganization } from "@core/center-sdk";
import { ApiResponse, Utils, type IContext } from "@core/common";
import { BaseTMC } from "@core/tmcs";

const TRAVEL_PREFERENCES_TOGGLES = [
  "web.ui.users.travel.prefs",
  "web.ui.travel.travelerProfiles",
  "ios.travel.profileExtension",
  "android.travel.profileExtension",
];

const COST_CENTER_TOGGLES = ["tmc.costcenters.spotnana", "web.ui.users.office"];

export const TMC_TOGGLES = [...TRAVEL_PREFERENCES_TOGGLES, ...COST_CENTER_TOGGLES];

export class TMCOrganizations {
  static getTMCNameFromOrg(orgObject: IOrganization): TMCName | null {
    const values = Object.values(orgObject.partnerFields || {});
    for (const value of values) {
      // select first TMC partner, as defined by having valid TMC name
      const name = value?.name;
      if (!!name && Object.values(TMCName).includes(name as TMCName)) {
        return name as TMCName;
      }
    }
    return null;
  }

  static async getOrg(org, tmc, ctx: IContext) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(org);
    ctx.logger.verbose("Getting TMC org", tmc);
    if (orgTMCName) {
      const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, org);
      const orgID = org.partnerFields?.[tmc]?.orgID;

      if (!orgID) {
        const errMessage = "orgID doesn`t exist in Center";
        ctx.logger.error(errMessage);
        throw ApiResponse.notFound(errMessage);
      }
      const result = await tmcClient.getOrganizationByID(orgID).catch((err) => {
        const errMessage = `Error reading org from TMC: ${orgID}`;
        ctx.logger.error(errMessage, err);
        throw ApiResponse.serverError(errMessage);
      });

      return result;
    }
  }

  static async createOrg(
    org,
    isSpotnanaDefaultApproverEnabled: boolean,
    ctx: IContext,
  ): Promise<{ shouldTryMatchingUsers: boolean; tmcOrgId: string } | undefined> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(org);
    const orgID = org.ID;
    if (orgTMCName) {
      const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, org);
      try {
        const { data, tmcOrgId, employeeCount } = await tmcClient.processOrg(
          isSpotnanaDefaultApproverEnabled,
        );
        let shouldTryMatchingUsers = false;
        if (employeeCount !== 0) {
          shouldTryMatchingUsers = true;
        }

        await TMCOrganizations.updateOrganization({
          orgID,
          orgTMCName,
          data,
          spotnanaOrgID: tmcOrgId,
          ctx,
          skipevent: true,
        });

        return { shouldTryMatchingUsers, tmcOrgId };
      } catch (err) {
        const errMessage = `Error creating org for TMC: ${orgTMCName}`;
        ctx.logger.error(errMessage, err);
        const { partnerFields, ID } = org;
        partnerFields[orgTMCName] = null;
        // Pseudo-transactional; undoes the update on the org document if TMC was failed to be created
        await TMCOrganizations.updateOrganization({
          orgID,
          orgTMCName,
          data: {
            partnerFields,
          },
          spotnanaOrgID: ID,
          ctx,
          skipevent: true,
        });
        throw new Error(errMessage);
      }
    }
  }

  static async updateTmcOrg(org, ctx: IContext) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(org);
    const orgID = org.ID;

    if (orgTMCName) {
      const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, org);

      try {
        const { data, tmcOrgId } = await tmcClient.updateOrganization(org);
        await TMCOrganizations.updateOrganization({
          orgID,
          orgTMCName,
          data,
          spotnanaOrgID: tmcOrgId,
          ctx,
          skipevent: true,
        });
      } catch (err) {
        const errMessage = `Error updating TMC org: ${err}`;
        ctx.logger.error(errMessage, err);
        throw new Error(errMessage);
      }
    }
  }

  static async updateOrganization({
    orgID,
    orgTMCName,
    data,
    spotnanaOrgID,
    ctx,
    skipevent,
  }: {
    ctx: IContext;
    data;
    orgID: string;
    orgTMCName: string;
    skipevent: boolean;
    spotnanaOrgID: string;
  }) {
    try {
      ctx.user.orgID = orgID;
      const request = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "PUT",
        "/v3.0/{organizationID}",
        ctx,
      );
      request.pathParams = { organizationID: orgID };
      request.queryParams = { skipevent };
      request.body = data;

      return await request.send();
    } catch (err) {
      ctx.logger.error(
        `Error writing ${orgTMCName} specific organization event for org: ${orgID}, spotnana orgId: ${spotnanaOrgID}`,
        { err },
      );
      throw err;
    }
  }

  static async toggleTmcToggles(ctx: IContext, orgID: string, enabled: boolean) {
    for (const toggleName of TMC_TOGGLES) {
      await UtilsService.toggleOrgToggle(ctx, {
        orgID,
        toggleID: toggleName,
        enabled,
      });
    }
  }

  static async getOrgsByTmc(ctx: IContext, tmcName: TMCName): Promise<{ items: IOrganization[] }> {
    const request = Utils.getLambdaServiceRequest("organizations", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { tmc: tmcName };
    const orgs = await request.send();
    return orgs;
  }
}
