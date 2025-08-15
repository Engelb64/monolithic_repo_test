import { FronteggClient, mapSSOConfigurationForFrontegg } from "@core/auth-provider";
import { getCtx, loadConfig, Services } from "@core/common";
import { CenterLogger } from "@core/logger";

import PackageJSON from "../package.json";
import type { Input } from "./types";

export const setupDependencies = (input: Input) => {
  process.env.TSID_ENVIRONMENT = input.env;

  const logger = new CenterLogger(PackageJSON.name, PackageJSON.version);

  const fronteggClient = new FronteggClient({
    clientID: input.frontegg.clientID,
    secret: input.frontegg.secret,
    logger,
  });

  const ctx = getCtx(undefined, logger, loadConfig(input.env), {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  });

  ctx.env = input.env;
  process.env.DB_ENV = input.env;

  const baseURL =
    ctx.env.toLowerCase() === "prod" ? "https://my.app-center.com" : "https://auth.center.sh";
  return {
    ctx,
    fronteggClient,
    mapSSOConfigurationForFrontegg,
    baseURL,
  };
};
