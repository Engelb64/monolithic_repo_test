import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { use, type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy, S3Policy } from "../packages/macros/policies";
import { SharedStack } from "../shared";

export const costcentersLambda = (ctx: StackContext) => {
  const { buckets } = use(SharedStack);

  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("cost-centers"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["users-api", "travel-api"],
        }),
        S3Policy({
          ctx,
          bucket: "sftp",
        }),
        [buckets.globalConfig.cdk.bucket, "grantRead"],
        buckets.importFiles,
        buckets.testOrgsBucket,
      ],
    },
    service: "costcenters",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
