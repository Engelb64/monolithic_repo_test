import type { AuthProviderClient } from "@core/auth-provider";
import { type IContext } from "@core/common";
import type { FeatureFlags } from "@core/feature-flags/src/server";

export default class AuthProviderHelper {
  public static async createOrganization(ctx: IContext, orgID: string, name: string) {
    const migrationStatus = await AuthProviderHelper.getMigrationStatus(ctx, orgID);
    if (migrationStatus === "off") {
      return;
    }

    await AuthProviderHelper.getClient(ctx).createOrganization(orgID, name);
  }

  public static async updateOrganization(
    ctx: IContext,
    orgID: string,
    name: string,
  ): Promise<void> {
    const migrationStatus = await AuthProviderHelper.getMigrationStatus(ctx, orgID);
    if (migrationStatus === "off") {
      return;
    }

    await AuthProviderHelper.getClient(ctx).updateOrganization(orgID, name);
  }

  public static async deleteOrganization(ctx: IContext, orgID: string): Promise<void> {
    const migrationStatus = await AuthProviderHelper.getMigrationStatus(ctx, orgID);
    if (migrationStatus === "off") {
      return;
    }

    await AuthProviderHelper.getClient(ctx).deleteOrganization(orgID);
  }

  private static getClient(ctx: IContext): AuthProviderClient {
    const authProvider = ctx.params?.authProvider;
    if (!authProvider) {
      ctx.logger.error("Auth provider not found");

      throw new Error("Auth provider not found");
    }

    return authProvider;
  }

  private static async getMigrationStatus(
    ctx: IContext,
    orgID: string,
  ): Promise<FeatureFlags["migration-cognito-to-frontegg"]> {
    const featureFlagsClient = ctx.params?.featureFlags;
    if (!featureFlagsClient) {
      ctx.logger.error("Feature flags client not found");

      throw new Error("Feature flags client not found");
    }

    return await featureFlagsClient.getFlagValue(
      {
        organization: { key: orgID },
      },
      "migration-cognito-to-frontegg",
    );
  }
}
