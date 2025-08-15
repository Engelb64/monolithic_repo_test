import { getCtx, loadConfig, Services } from "@core/common";
import { CenterLogger } from "@core/logger";

import PackageJSON from "../package.json";
import type { ScriptInput } from "./types";

export const createContext = (input: ScriptInput, silent?: boolean) => {
  process.env.DB_ENV = input.env;
  process.env.TSID_ENVIRONMENT = input.env;

  const logger = new CenterLogger(PackageJSON.name, PackageJSON.version);
  const ctx = getCtx(undefined, logger, loadConfig(input.env), {
    LambdaApiRequest: Services.LambdaApiRequest,
  });

  if (silent) {
    Object.values(logger.transports).forEach((transport) => {
      transport.silent = true;
    });
  }

  ctx.env = input.env;

  return ctx;
};
