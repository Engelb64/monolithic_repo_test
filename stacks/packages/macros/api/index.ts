import { ApiGatewayV1Api, use, type StackContext } from "sst/constructs";

import { SharedStack } from "../../../shared";
import { getAPIDomainName } from "../../environments";
import { capitalize } from "../../strings";

type APIMacroProps = {
  apiName: string;
  ctx: StackContext;
  /**
   * URL pathname added to custom domain mapping. If none is provided the apiName will be used. https://domain.com/<pathname ?? apiName>
   */
  pathName?: string;
};

export const APIMacro = ({ ctx, apiName, pathName }: APIMacroProps) => {
  const { baseApi } = use(SharedStack);
  const defaultDomainName = getAPIDomainName(ctx.stack);

  const api = new ApiGatewayV1Api(ctx.stack, apiName, {
    // authorizers: {
    //     apiKey: {
    //         type: "lambda",
    //         function: baseApi.authorizerLambda,
    //         responseTypes: ["simple"],
    //         identitySource: ["$request.header.x-center-api-key"],
    //         resultsCacheTtl: isLocal(app) ? undefined : "3600 seconds",
    //     },
    // },
    customDomain: {
      path: pathName ?? apiName,
      cdk: {
        domainName: baseApi.apiDomain,
      },
    },
  });

  ctx.stack.addOutputs({
    [`${capitalize(apiName)}Endpoint`]: `https://${defaultDomainName}/${pathName ?? apiName}`,
  });

  return {
    api,
  };
};
