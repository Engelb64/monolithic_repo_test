import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { use, type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy } from "../packages/macros/policies";
import { SharedStack } from "../shared";

export const cpLambda = (ctx: StackContext) => {
  const { buckets } = use(SharedStack);
  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("card-programs"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["organizations-api"],
        }),
        [buckets.globalConfig.cdk.bucket, "grantRead"],
      ],
    },
    service: "card-programs",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
