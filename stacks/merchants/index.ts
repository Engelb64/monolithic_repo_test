import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { merchantsLambda } from "./lambda";

export const MerchantsStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "merchants" });
  const lambda = merchantsLambda(ctx);

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "POST /v3.0/search": { function: lambda },
    "POST /v3.0": { function: lambda },
    "GET /v3.0/{merchantID}": { function: lambda },
    "GET /v3.0/{merchantID}/private": { function: lambda },
  });

  return {
    api,
  };
};
