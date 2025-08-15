import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { type Bucket, type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy } from "../packages/macros/policies";

type ReceiptLambdaInput = {
  ctx: StackContext;
  mapScreenshotsBucket: Bucket;
  receiptBucket: Bucket;
};
export const receiptLambda = ({ ctx, receiptBucket, mapScreenshotsBucket }: ReceiptLambdaInput) => {
  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("receipts"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["expenses-api", "users-api"],
        }),
        [receiptBucket.cdk.bucket, "grantRead"],
        mapScreenshotsBucket,
      ],
      environment: {
        MAP_SCREENSHOTS_BUCKET: mapScreenshotsBucket.bucketName,
        RECEIPTS_BUCKET: receiptBucket.bucketName,
        CID_ALLOW_SNS_REDIRECT: "true",
      },
    },
    service: "receipts",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return apiFunction;
};
