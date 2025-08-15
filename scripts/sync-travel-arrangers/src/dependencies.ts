import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, type IContext } from "@core/common";

import type { ScriptInput } from "./types";

export const setupContext = (input: ScriptInput): IContext => {
  process.env.TSID_ENVIRONMENT = input.env;

  const ctx = getCtxMock(true);

  ctx.user.roles = [RoleCode.CR];
  ctx.env = input.env;
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  return ctx;
};
