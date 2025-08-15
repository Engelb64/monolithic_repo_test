import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { glLambda } from "./lambda";

export const GeneralLedgerStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "general-ledgers" });
  const lambda = glLambda(ctx);

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "GET /v3.0/private": { function: lambda },
    "GET /v3.0/{glAccountID}": { function: lambda },
    "POST /v3.0": { function: lambda },
    "POST /v3.0/bulkcreate": { function: lambda },
    "PUT /v3.0/{glAccountID}": { function: lambda },
    "DELETE /v3.0/{glAccountID}": { function: lambda },
  });

  return {
    api,
  };
};
