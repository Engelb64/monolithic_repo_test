import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { sbLambda } from "./lambda";

export const SandboxesStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "sandboxes" });
  const lambda = sbLambda(ctx);

  api.addRoutes(ctx.stack, {
    "POST /v3.0/spenddata": { function: lambda },
  });

  return {
    api,
  };
};
