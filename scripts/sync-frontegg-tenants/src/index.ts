import { readFileSync } from "fs";
import path from "path";
import { backOff } from "exponential-backoff";

import { setupDependencies } from "./dependencies";
import Fetch from "./fetch";
import { inputSchema } from "./schemas";

const main = async () => {
  let inputJSON: Record<string, any>;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
  const input = inputSchema.parse(inputJSON);
  const { ctx, fronteggClient, mapSSOConfigurationForFrontegg, baseURL } = setupDependencies(input);

  for await (const organization of Fetch.centerOrganizations(ctx, input)) {
    try {
      ctx.logger.info(`Processing organization '${organization.name}' (${organization.ID})`);

      let orgMode = "update";
      await backOff(() =>
        fronteggClient.updateOrganization(organization.ID, organization.name).catch(() => {
          orgMode = "create";

          return fronteggClient.createOrganization(organization.ID, organization.name);
        }),
      );

      ctx.logger.info(
        `Organization '${organization.name}' (${organization.ID}) ${
          orgMode === "create" ? "created" : "updated"
        }`,
      );

      const ssoConfig = await Fetch.centerOrganizationSSOConfig(ctx, organization);
      if (ssoConfig) {
        try {
          const currentFronteggConfig = await fronteggClient.getOrganizationSAMLConfigs(
            organization.ID,
          );
          const mappedSsoConfig = mapSSOConfigurationForFrontegg(ssoConfig);

          const fronteggSsoConfig = {
            ...currentFronteggConfig?.[0],
            ...mappedSsoConfig,
            ...(ctx.env === "prod"
              ? { spEntityId: `${baseURL}/sso/metadata/${organization.ID}` }
              : {}),
          };

          const orgSSOMode = currentFronteggConfig.length > 0 ? "update" : "create";

          await (orgSSOMode === "update"
            ? fronteggClient.updateOrganizationSAMLConfig(organization.ID, fronteggSsoConfig)
            : fronteggClient.createOrganizationSAMLConfig(organization.ID, fronteggSsoConfig));

          ctx.logger.info(
            `SSO configuration for organization '${organization.name}' (${organization.ID}) ${
              orgSSOMode === "create" ? "created" : "updated"
            }`,
          );
        } catch (error) {
          ctx.logger.error(
            `Failed to map SSO configuration for Frontegg,'${organization.name}' (${organization.ID})`,
            {
              error,
            },
          );
          continue;
        }
      }

      ctx.logger.info(
        `Organization '${organization.name}' (${organization.ID}) successfully processed`,
      );
    } catch (error) {
      ctx.logger.error(
        `Error processing organization '${organization.name}' (${organization.ID})`,
        { error },
      );
    }
  }
};

void main();
