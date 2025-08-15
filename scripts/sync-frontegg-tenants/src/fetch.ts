import { Oauth, Organizations } from "@core/center-sdk";
import type { IContext } from "@core/common";

import { centerOrganizationSchema } from "./schemas";
import type { CenterOrganization, Input } from "./types";

const centerOrganizations = async function* (
  ctx: IContext,
  input: Input,
): AsyncGenerator<CenterOrganization, void> {
  if (input.orgIDs === "all") {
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
    for (const orgID of input.orgIDs) {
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

export const centerOrganizationSSOConfig = async (
  ctx: IContext,
  organization: CenterOrganization,
) => {
  try {
    const ssoConfig = await Oauth.getOrganizationSAMLConfig(organization.ID, ctx);
    if (!ssoConfig || Object.keys(ssoConfig).length === 0) {
      ctx.logger.warn("No SSO config found for organization", { organization });
      return;
    }
    return ssoConfig;
  } catch (error) {
    // @ts-expect-error error is unknown
    if (error.statusCode === 404) {
      return;
    }
    throw error;
  }
};

export default { centerOrganizations, centerOrganizationSSOConfig };
