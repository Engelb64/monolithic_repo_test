import type { IContext, IUser } from "@core/common";

import { UserUtilities } from "../../utils";
import Auth0UserManagement from "./auth0UserManagement";
import CognitoUserManagement from "./cognitoUserManagement";
import CombinedUserManagement from "./combinedUserManagement";
import FronteggUserManagement from "./fronteggUserManagement";
import type { UserManagementService } from "./types";

export default class AuthProviderUserManagementServiceFactory {
  public static async create(
    ctx: IContext,
    user?: Pick<IUser, "ID" | "orgID" | "emailAddress">,
  ): Promise<UserManagementService> {
    const migrationStatus = await UserUtilities.getMigrationStatus(ctx, { user: user ?? ctx.user });

    if (migrationStatus === "off") {
      return new CombinedUserManagement(ctx, [
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: false,
        },
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
        },
      ]);
    }

    if (migrationStatus === "shadow") {
      return new CombinedUserManagement(ctx, [
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: false,
        },
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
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
          service: new FronteggUserManagement(ctx),
          ignoreErrors: false,
        },
        {
          service: new Auth0UserManagement(ctx),
          ignoreErrors: true,
        },
        {
          service: new CognitoUserManagement(ctx),
          ignoreErrors: true,
        },
      ]);
    }

    if (migrationStatus === "complete") {
      return new FronteggUserManagement(ctx);
    }

    throw new Error(`Unknown migration status: ${JSON.stringify(migrationStatus)}`);
  }
}
