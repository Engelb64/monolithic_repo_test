import { getCtx, loadConfig, Services, type IContext } from "@core/common";
import { CenterLogger } from "@core/logger";

import PackageJSON from "../package.json";
import type { ScriptInput } from "./types";

export const setupCtx = (input: ScriptInput): IContext => {
  process.env.TSID_ENVIRONMENT = input.env;

  const logger = new CenterLogger(PackageJSON.name, PackageJSON.version);

  const ctx = getCtx(undefined, logger, loadConfig(input.env), {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  });

  ctx.env = input.env;
  process.env.DB_ENV = input.env;

  return ctx;
};
