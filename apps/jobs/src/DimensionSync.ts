import { Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { ERPConnectors } from "./ERPConnectors";
import { BulkOperation } from "./jobTypes/genericBulkOperation";

export class DimensionSync extends MicroService {
  async invoke(event, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
    } as IUser;

    ctx.logger.verbose("Event trigger for dimension sync:", { event });

    try {
      return await DimensionSync.processEvent(ctx);
    } catch (error) {
      ctx.logger.warn("An error occured while processing dimensionSync event.", { error });
      throw ApiResponse.serverError(error);
    }
  }

  static async processEvent(ctx: IContext): Promise<any> {
    try {
      // Get all the orgIDs that are integrated with an ERP system(excluding quickbooks for now)
      const orgIDs = await ERPConnectors.getERPConnectedOrganizationIDs(ctx);
      if (orgIDs) {
        for (const orgID of orgIDs) {
          ctx.user.orgID = orgID;

          // FeatureTogglesV2 wants the cloud-libs version of IContext. The local libs version
          // works fine, but we need to coerce it here until jobs uses the cloud-libs version of
          // LambdaAPI.
          const toggles = await ctx.params?.FeatureTogglesV2?.getForOrg(orgID, ctx);

          // If we can't get feature togges for this org, we don't want to proceed.
          if (!toggles) {
            ctx.logger.error(`unable to get feature toggles for this org, ${orgID}`);
            continue;
          }

          ctx.user.toggles = toggles;

          // Get dimensions from erpconnectors service
          const dimensions = await ERPConnectors.getDimensions(ctx);
          if (dimensions) {
            const operations = dimensions.map((dimension) => ({ orgID, dimensionType: dimension }));
            ctx.logger.verbose(`Creating dimensionSync job for orgID: ${orgID}`, { operations });

            const requestBody = {
              operationType: "dimensionSync",
              operations,
            };
            const jobResponse = await BulkOperation.start_private(requestBody, ctx);
            if (jobResponse.statusCode === 200) {
              ctx.logger.verbose(`Successfully created dimensionSync job for orgID: ${orgID}`, {
                jobResponse: jobResponse.body,
              });
            } else {
              ctx.logger.warn(`Error creating dimensionSync job for orgID: ${orgID}`, {
                jobResponse,
              });
            }
          } else {
            ctx.logger.warn(`Failed to get dimensions for org ${orgID}`);
          }
        }
      }
    } catch (error) {
      ctx.logger.error("An error occured while processing dimensionSync event", { error });
      throw ApiResponse.serverError(error);
    }
    ctx.logger.verbose("dimensionSync event has been processed successfully.");
    return ApiResponse.noContent();
  }
}
