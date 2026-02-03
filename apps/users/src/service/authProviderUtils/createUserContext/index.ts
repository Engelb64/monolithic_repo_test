import type { IContext } from "@core/common";

import { UserUtilities } from "../../utils";
import CognitoCreateUserContext from "./cognitoCreateUserContext";
import CombinedCreateUserContext from "./combinedCreateUserContext";
import FronteggCreateUserContext from "./fronteggCreateUserContext";
import type { CreateUserContext, InitializeCreateUserContextInput } from "./types";

export default class AuthProviderCreateUserContextFactory {
  public static async create(
    ctx: IContext,
    input: InitializeCreateUserContextInput,
  ): Promise<CreateUserContext> {
    const migrationStatus = await UserUtilities.getMigrationStatus(ctx, {
      orgID: input.orgID,
    });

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
          context: await FronteggCreateUserContext.initialize(ctx, input),
          ignoreErrors: false,
        },
        {
          context: await CognitoCreateUserContext.initialize(ctx, input),
          ignoreErrors: true,
        },
      ]);
    }

    if (migrationStatus === "complete") {
      return await FronteggCreateUserContext.initialize(ctx, input);
    }

    throw new Error(`Unexpected migration status: ${JSON.stringify(migrationStatus)}`);
  }
}
