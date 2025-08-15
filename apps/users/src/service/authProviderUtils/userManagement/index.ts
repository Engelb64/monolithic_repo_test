import type { IContext } from "@core/common";

import Auth0UserManagement from "./auth0UserManagement";
import CognitoUserManagement from "./cognitoUserManagement";
import CombinedUserManagement from "./combinedUserManagement";
import FronteggUserManagement from "./fronteggUserManagement";
import type { UserManagementService } from "./types";

export default class AuthProviderUserManagementServiceFactory {
  public static async create(ctx: IContext): Promise<UserManagementService> {
    const featureFlagsClient = ctx.params?.featureFlags;
    if (!featureFlagsClient) {
      throw new Error("Feature flags client is missing");
    }

    const migrationStatus = await featureFlagsClient.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "migration-cognito-to-frontegg",
    );

    if (migrationStatus === "off") {
      return new CombinedUserManagement(ctx, [
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
        },
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: false,
        },
      ]);
    }

    if (migrationStatus === "shadow") {
      return new CombinedUserManagement(ctx, [
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
        },
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: false,
        },
        {
          service: new FronteggUserManagement(ctx),
          ignoreErrors: true,
        },
      ]);
    }

    if (migrationStatus === "live") {
      return new CombinedUserManagement(ctx, [
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
        },
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: true,
        },
        {
          service: new FronteggUserManagement(ctx),
          ignoreErrors: false,
        },
      ]);
    }

    if (migrationStatus === "complete") {
      return new FronteggUserManagement(ctx);
    }

    throw new Error(`Unknown migration status: ${JSON.stringify(migrationStatus)}`);
  }
}
