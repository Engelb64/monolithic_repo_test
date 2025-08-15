import { ApiResponse, CIDError, type IContext } from "@core/common";
import type { FeatureFlags } from "@core/feature-flags/src/server";

import { Mongo } from "./mongo";

export default class CardPrograms {
  public static async updateExpiry({
    ctx,
    instanceID,
    orgID,
    expirationYYMM,
  }: {
    ctx: IContext;
    expirationYYMM: string;
    instanceID: string;
    orgID: string;
  }): Promise<ApiResponse> {
    try {
      const isAllowed = await CardPrograms.canOrgReissueCardsAutomatically(ctx, orgID);
      if (!isAllowed) {
        ctx.logger.info(
          "Org is now allowed to reissue cards automatically, and can't update expiry",
        );
        ApiResponse.noContent();
      }
      CardPrograms.validateYYMM(expirationYYMM);
      let org;
      try {
        org = await Mongo.getOrgByID(ctx, orgID);
      } catch (err) {
        ctx.logger.error("getOrgByID error - updateOrg", { error: err });
        throw ApiResponse.serverError();
      }

      if (!org) {
        throw ApiResponse.notFound(orgID);
      }
      ctx.logger.info("CardPrograms", { org, instanceID });
      const instance = org.cardPrograms.find((e) => e.ID === instanceID);

      if (!instance) {
        throw ApiResponse.invalidRequest("Invalid card program instance ID.");
      }

      const data = { expirationYYMM };

      try {
        await Mongo.updateCardProgram(ctx, {
          orgID,
          cardProgramID: instanceID,
          updates: data,
        });
      } catch (err) {
        ctx.logger.error("", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError();
      }

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Error updating card expiry", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static validateYYMM(expiry: string) {
    if (expiry.length !== 4) {
      throw new Error("Invalid expiration date");
    }
    const month = Number.parseInt(expiry.slice(2, 4));

    if (month < 1 || month > 12) {
      throw new Error("Invalid expiration month date");
    }
  }

  private static async canOrgReissueCardsAutomatically(
    ctx: IContext,
    orgID: string,
  ): Promise<FeatureFlags["release-card-reissuance-backend"]> {
    const featureFlagsClient = ctx.params?.featureFlags;
    if (!featureFlagsClient) {
      ctx.logger.error("Feature flags client not found");

      throw new Error("Feature flags client not found");
    }

    return await featureFlagsClient.getFlagValue(
      {
        organization: { key: orgID },
      },
      "release-card-reissuance-backend",
    );
  }
}
