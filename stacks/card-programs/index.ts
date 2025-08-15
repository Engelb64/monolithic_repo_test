import { type StackContext } from "sst/constructs";

import { APIMacro } from "../packages/macros/api";
import { cpLambda } from "./lambda";

export const CardProgramsStack = (ctx: StackContext) => {
  const { api } = APIMacro({ ctx, apiName: "card-programs" });
  const lambda = cpLambda(ctx);

  api.addRoutes(ctx.stack, {
    "GET /v3.0": { function: lambda },
    "GET /v3.0/{cardProgramInstanceID}/defaultcardlimit": { function: lambda },
  });

  return {
    api,
  };
};
