import { use, type StackContext } from "sst/constructs";

import { SNSSQSLambdaMacro } from "../packages/macros";
import { APIMacro } from "../packages/macros/api";
import { SharedStack } from "../shared";
import { costcentersLambda } from "./lambda";

export const CostCentersStack = (ctx: StackContext) => {
  const { topics } = use(SharedStack);
  const { api } = APIMacro({ ctx, apiName: "cost-centers" });
  const lambda = costcentersLambda(ctx);

  SNSSQSLambdaMacro({
    ctx,
    topics: [
      topics.costcenterCreate,
      topics.costcenterUpdate,
      topics.costcenterUpsert,
      topics.costcenterDelete,
      topics.costcenterAdduser,
      topics.costcenterRename,
      topics.costcenterRemoveuser,
      topics.costcenterUpdateIntegrationInfo,
      topics.costcenterUpdateSpenders,
      // external subscriptions
      topics.userCreate,
      topics.userUpdate,
      topics.userUpdateIntegrationInfo,
    ],
    name: "costcenter-topics-queue",
    lambda,
  });

  api.addRoutes(ctx.stack, {
    "POST /v3.0": { function: lambda },
    "GET /v3.0": { function: lambda },
    "POST /v3.0/batch/get": { function: lambda },
    "GET /v3.0/private": { function: lambda },
    "GET /v3.0/me": { function: lambda },
    "GET /v3.0/{costCenterID}": { function: lambda },
    "PUT /v3.0/{costCenterID}": { function: lambda },
    "PATCH /v3.0/{costCenterID}": { function: lambda },
    "DELETE /v3.0/{costCenterID}": { function: lambda },
    "POST /v3.0/{costCenterID}/spenders": { function: lambda },
    "POST /v3.0/tmc/private": { function: lambda },
    "PUT /v3.0/{costCenterID}/spenders": { function: lambda },
    "PUT /v3.0/spenders/{userID}": { function: lambda },
    "DELETE /v3.0/{costCenterID}/spenders/{userID}": { function: lambda },
    "GET /v3.0/uploaduri": { function: lambda },
    "GET /v3.0/verifyfile/{filename}": { function: lambda },
    "PUT /v3.0/import": { function: lambda },
    "GET /v3.0/export": { function: lambda },
    "PUT /v3.0/bulk": { function: lambda },
    "DELETE /v3.0/cleanUp/{orgID}/private": { function: lambda },
  });

  return {
    api,
  };
};
