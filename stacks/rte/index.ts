import path from "path";
import {
  AllowedMethods,
  CachedMethods,
  experimental,
  HeadersFrameOption,
  LambdaEdgeEventType,
  ResponseHeadersPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { Code, Runtime } from "aws-cdk-lib/aws-lambda";
import esbuild from "esbuild";
import { StaticSite, type StackContext } from "sst/constructs";

import { isProd } from "../packages/environments";
import { getDomainName } from "../packages/environments/getDomain";
import { getEnvironment } from "./environment";

export const RTEStack = (ctx: StackContext) => {
  const environment = getEnvironment(ctx);

  esbuild.buildSync({
    absWorkingDir: path.join(path.resolve(), "apps/cloudfront-lambda-edge"),
    entryPoints: ["src/index.js"],
    bundle: true,
    minify: true,
    platform: "node",
    outfile: "dist/index.js",
  });

  // Lambda@Edge function for SSO
  const edgeFunc = new experimental.EdgeFunction(ctx.stack, "SSOCloudFrontLambdaEdge", {
    runtime: Runtime.NODEJS_20_X,
    handler: isProd(ctx.stack) ? "index.prodHandler" : "index.stageHandler",
    code: Code.fromAsset("apps/cloudfront-lambda-edge/dist"),
    stackId: String(ctx.app.logicalPrefixedName("sso-edge-lambda")),
  });

  const responseHeaders = new ResponseHeadersPolicy(ctx.stack, "ResponseHeadersPolicy", {
    securityHeadersBehavior: {
      frameOptions: {
        frameOption: HeadersFrameOption.DENY,
        override: true,
      },
    },
  });

  const ui = new StaticSite(ctx.stack, "rte", {
    path: "apps/rte",
    purgeFiles: false,
    buildOutput: "build",
    buildCommand: "pnpm build",
    customDomain: {
      domainName: `${isProd(ctx.stack) ? "my" : ctx.stack.stage}.${getDomainName(ctx.stack)}`,
      hostedZone: getDomainName(ctx.stack),
    },
    environment,
    cdk: {
      distribution: {
        defaultBehavior: {
          allowedMethods: AllowedMethods.ALLOW_ALL,
          cachedMethods: CachedMethods.CACHE_GET_HEAD_OPTIONS,
          responseHeadersPolicy: responseHeaders,
          edgeLambdas: [
            {
              functionVersion: edgeFunc.currentVersion,
              eventType: LambdaEdgeEventType.ORIGIN_REQUEST,
              includeBody: true,
            },
          ],
        },
      },
    },
  });

  ctx.stack.addOutputs({
    RTEUrl: ui.customDomainUrl,
  });
};
