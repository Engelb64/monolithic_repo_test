import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { cpLambda } from "./lambda";

export const CommunicationPreferencesStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "communication-preferences" });
  const lambda = cpLambda(ctx);

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "GET /v3.0/{userID}": { function: lambda },
    "POST /v3.0": { function: lambda },
    "PUT /v3.0/{userID}": { function: lambda },
    "DELETE /v3.0/{userID}": { function: lambda },
  });

  return {
    api,
  };
};
