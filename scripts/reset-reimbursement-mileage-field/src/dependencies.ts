import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, type IContext } from "@core/common";

import type { ScriptInput } from "./types";

export const setupCtx = (input: ScriptInput): IContext => {
  process.env.TSID_ENVIRONMENT = input.env;
  const { env, dryRun } = input;
  const params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtxMock(true, params);
  ctx.dryRun = dryRun;
  ctx.env = env;
  ctx.user.roles = [RoleCode.FM];

  process.env.DB_ENV = env;
  return ctx;
};
