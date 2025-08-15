import { Organizations, Users } from "@core/center-sdk";
import type { IContext } from "@core/common";

import { organizationSchema, userSchema } from "./schemas";
import type { Organization, ScriptInput, User } from "./types";

const organizations = async function* (
  ctx: IContext,
  scriptInput: ScriptInput,
): AsyncGenerator<Organization, void> {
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
          const parseResult = organizationSchema.safeParse(organization);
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
      const parseResult = organizationSchema.safeParse(organization);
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

const travelArrangers = async (ctx: IContext, orgID: string): Promise<User[]> => {
  const orgiginalOrgID = ctx.user.orgID;
  ctx.user.orgID = orgID;

  const users = await Users.getAllInOrgPrivate(ctx, {
    archived: false,
    properties: ["ID", "roles", "integrationInfo", "travelArrangerOfInfo", "travelArrangerOf"],
    roles: "travelArranger",
  });

  const parsedUsers = users.map((user) => userSchema.parse(user));

  ctx.user.orgID = orgiginalOrgID;

  return parsedUsers;
};

export default {
  organizations,
  travelArrangers,
};
