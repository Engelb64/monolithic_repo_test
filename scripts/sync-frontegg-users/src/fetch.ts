import { z } from "zod";

import { Organizations } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { Cognito, type CognitoConfig } from "@core/service/src/classes/Cognito";

import { centerDynamoUserSchema, centerOrganizationSchema } from "./schemas";
import type { CenterDynamoUser, CenterOrganization, CognitoUser, ScriptInput } from "./types";

const organizations = async function* (
  ctx: IContext,
  scriptInput: ScriptInput,
): AsyncGenerator<CenterOrganization, void> {
  if (scriptInput.orgIDs === "all") {
    const limit = 100;
    let skip = 0;

    do {
      try {
        const organizationsPage = await Organizations.getOrganizationsPrivate(ctx, {
          limit,
          skip,
        });

        for (const organization of organizationsPage) {
          const parseResult = centerOrganizationSchema.safeParse(organization);
          if (!parseResult.success) {
            ctx.logger.error("Failed to parse organization", {
              organization,
              errors: parseResult.error,
            });

            continue;
          }

          yield parseResult.data;
        }

        skip += limit;
      } catch (error) {
        // @ts-expect-error error is unknown
        if (error.statusCode === 404) {
          break;
        }

        throw error;
      }
    } while (true);
  } else {
    for (const orgID of scriptInput.orgIDs) {
      const organization = await Organizations.getOrganization(orgID, ctx);
      const parseResult = centerOrganizationSchema.safeParse(organization);
      if (!parseResult.success) {
        ctx.logger.error("Failed to parse organization", {
          organization,
          errors: parseResult.error,
        });

        continue;
      }

      yield parseResult.data;
    }
  }
};

const dynamoUsersByOrgID = async (ctx: IContext, orgID: string): Promise<CenterDynamoUser[]> => {
  const dynamoClient = new DynamoDBClient(undefined, ctx);
  const users = await dynamoClient.read("UsersMapping", {
    indexName: "orgID-index",
    key: { orgID },
    attributes: ["ID", "loginID", "archived", "orgID", "firstName", "lastName"],
  });

  const parseResult = z.array(centerDynamoUserSchema).safeParse(users);
  if (!parseResult.success) {
    ctx.logger.error("Failed to parse users", {
      users,
      errors: parseResult.error,
    });

    throw new Error("Failed to parse users");
  }

  return parseResult.data;
};

const dynamoUsersByEmail = async (ctx: IContext, email: string): Promise<CenterDynamoUser[]> => {
  const dynamoClient = new DynamoDBClient(undefined, ctx);
  const users = await dynamoClient.read("UsersMapping", {
    indexName: "loginID-index",
    key: { loginID: email },
    attributes: ["ID", "loginID", "archived", "orgID", "firstName", "lastName"],
  });

  const parseResult = z.array(centerDynamoUserSchema).safeParse(users);
  if (!parseResult.success) {
    ctx.logger.error("Failed to parse users", {
      users,
      errors: parseResult.error,
    });

    throw new Error("Failed to parse users");
  }

  return parseResult.data;
};

const cognitoUserByEmail = async (ctx: IContext, email: string): Promise<CognitoUser> => {
  const cognitoConfig = await ctx.queryConfig<CognitoConfig>("cognito.json");
  const user = await Cognito.getUser(email, cognitoConfig.userPoolID, ctx);

  const emailAttribute = user.UserAttributes?.find((attribute) => attribute.Name === "email");
  if (!emailAttribute?.Value) {
    throw new Error("Email attribute not found");
  }

  return {
    email: emailAttribute.Value,
    enabled: user.Enabled ?? true,
  };
};

export default {
  organizations,
  dynamoUsersByOrgID,
  dynamoUsersByEmail,
  cognitoUserByEmail,
};
