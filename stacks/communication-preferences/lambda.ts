import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";

export const cpLambda = (ctx: StackContext) => {
  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("communication-preferences"),
      permissions: [],
    },
    service: "communication-preferences",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
