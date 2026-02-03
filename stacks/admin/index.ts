import { StaticSite, type StackContext } from "sst/constructs";

import { isProd } from "../packages/environments";
import { getDomainName } from "../packages/environments/getDomain";
import { baseResponseHeaders } from "../shared/policies";
import { getEnvironment } from "./environment";

export const AdminStack = (ctx: StackContext) => {
  const environment = getEnvironment(ctx);

  const domainName = getDomainName(ctx.stack);

  const ui = new StaticSite(ctx.stack, "admin", {
    path: "apps/admin",
    buildOutput: "build",
    buildCommand: "pnpm build",
    customDomain: {
      domainName: isProd(ctx.stack)
        ? `admin.${domainName}`
        : `${ctx.stack.stage}-admin.${domainName}`,
      hostedZone: domainName,
    },
    environment,
    cdk: {
      distribution: {
        defaultBehavior: {
          responseHeadersPolicy: baseResponseHeaders(ctx),
        },
      },
    },
  });

  ctx.stack.addOutputs({
    RTEUrl: ui.customDomainUrl,
  });
};
