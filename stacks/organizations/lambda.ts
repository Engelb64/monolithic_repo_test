import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { use, type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy, SQSPolicy } from "../packages/macros/policies";
import { SharedStack } from "../shared";

export const orgLambda = (ctx: StackContext) => {
  const { buckets, secrets } = use(SharedStack);
  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("organizations"),
      permissions: [
        SQSPolicy({ ctx, queueName: "dwolla-transfer" }),
        LambdaPolicy({
          ctx,
          lambdas: [
            "users-api",
            "expenses-api",
            "dwolla-api",
            "cost-centers-api",
            "travel-api",
            "general-ledgers-api",
            "cardprograms-api",
          ],
        }),
        [buckets.globalConfig.cdk.bucket, "grantRead"],
      ],
    },
    service: "organizations",
    name: "api",
    bind: [secrets.GoogleMapsKey],
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
