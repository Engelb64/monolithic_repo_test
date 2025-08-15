import type { StackContext } from "sst/constructs";

import { isProd } from "../packages/environments";

export type DataSources = keyof ReturnType<typeof dataSources>;

export const dataSources = (ctx: StackContext) => ({
  none: {
    type: "none",
  },
  gqlLambda: {
    type: "function",
    function: {
      handler: "apps/rte-gateway/handler.graphqlHandler",
      environment: {
        // this should be removed from here and source code once cloud response are gone
        // should just be replaced reading sst stage in handler
        ENV_ID: isProd(ctx.stack) ? "prod" : "stage",
      },
    },
  },
  restApi: {
    type: "http",
    endpoint: isProd(ctx.stack)
      ? "https://api.centercard.com"
      : "https://stage2-api.centercard.com",
  },
});
