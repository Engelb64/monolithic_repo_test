import { type IContext } from "@core/common";
import type { FeatureFlags } from "@core/feature-flags/src/server";

export default class AuthProviderHelper {
  public static async getOrgFronteggStatus(
    ctx: IContext,
    orgID: string,
  ): Promise<{
    configPriority: "cognito" | "frontegg";
    fronteggMigrationStatus: FeatureFlags["migration-cognito-to-frontegg"];
    isFronteggEnabledOrg: FeatureFlags["release-frontegg-integration"];
    readFromFrontegg: boolean;
    writeToFrontegg: boolean;
  }> {
    const fronteggMigrationStatus = await this.getMigrationStatus(ctx, orgID);
    const isFronteggEnabledOrg = await this.getFronteggStatus(ctx, orgID);
    const readStatuses: FeatureFlags["migration-cognito-to-frontegg"][] = ["live", "complete"];
    const writeStatuses: FeatureFlags["migration-cognito-to-frontegg"][] = [
      "shadow",
      "live",
      "complete",
    ];
    const readFromFrontegg = isFronteggEnabledOrg && readStatuses.includes(fronteggMigrationStatus);
    const writeToFrontegg = isFronteggEnabledOrg && writeStatuses.includes(fronteggMigrationStatus);
    const configPriority = readFromFrontegg ? "frontegg" : "cognito";

    return {
      fronteggMigrationStatus,
      isFronteggEnabledOrg,
      readFromFrontegg,
      writeToFrontegg,
      configPriority,
    };
  }

  private static async getFronteggStatus(
    ctx: IContext,
    orgID: string,
  ): Promise<FeatureFlags["release-frontegg-integration"]> {
    const featureFlagsClient = ctx.params?.featureFlags;
    if (!featureFlagsClient) {
      ctx.logger.error("Feature flags client not found");

      throw new Error("Feature flags client not found");
    }

    return await featureFlagsClient.getFlagValue(
      {
        organization: { key: orgID },
      },
      "release-frontegg-integration",
    );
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
