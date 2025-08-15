import type { IContext } from "@core/common";

import CognitoCreateUserContext from "./cognitoCreateUserContext";
import CombinedCreateUserContext from "./combinedCreateUserContext";
import FronteggCreateUserContext from "./fronteggCreateUserContext";
import type { CreateUserContext, InitializeCreateUserContextInput } from "./types";

export default class AuthProviderCreateUserContextFactory {
  public static async create(
    ctx: IContext,
    input: InitializeCreateUserContextInput,
  ): Promise<CreateUserContext> {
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
      return await CognitoCreateUserContext.initialize(ctx, input);
    }

    if (migrationStatus === "shadow") {
      return new CombinedCreateUserContext(ctx, [
        {
          context: await CognitoCreateUserContext.initialize(ctx, input),
          ignoreErrors: false,
        },
        {
          context: await FronteggCreateUserContext.initialize(ctx, input),
          ignoreErrors: true,
        },
      ]);
    }

    if (migrationStatus === "live") {
      return new CombinedCreateUserContext(ctx, [
        {
          context: await CognitoCreateUserContext.initialize(ctx, input),
          ignoreErrors: true,
        },
        {
          context: await FronteggCreateUserContext.initialize(ctx, input),
          ignoreErrors: false,
        },
      ]);
    }

    if (migrationStatus === "complete") {
      return await FronteggCreateUserContext.initialize(ctx, input);
    }

    throw new Error(`Unexpected migration status: ${JSON.stringify(migrationStatus)}`);
  }
}
