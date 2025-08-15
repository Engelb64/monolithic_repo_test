import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { flagsLambda } from "./lambda";

export const FlagsStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "flags" });
  const lambda = flagsLambda(ctx);

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "GET /v3.0/{flagID}": { function: lambda },
    "POST /v3.0": { function: lambda },
    "PATCH /v3.0/{flagID}": { function: lambda },
    "DELETE /v3.0/{flagID}": { function: lambda },
  });

  return {
    api,
  };
};
