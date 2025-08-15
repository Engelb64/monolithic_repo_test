import { use, type StackContext } from "sst/constructs";

import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy } from "../packages/macros/policies";
import { SharedStack } from "../shared";

export const sbLambda = (ctx: StackContext) => {
  const { buckets } = use(SharedStack);
  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("sandboxes"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["expenses-api"],
        }),
        [buckets.globalConfig.cdk.bucket, "grantRead"],
      ],
    },
    service: "sandboxes",
    name: "api",
  });

  return apiFunction;
};
