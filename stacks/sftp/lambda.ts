import { ArnPrincipal } from "aws-cdk-lib/aws-iam";
import { use, type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { defaultHandlerPath, LambdaMacro } from "../packages/macros";
import { LambdaPolicy } from "../packages/macros/policies";
import { TransferPolicy } from "../packages/macros/policies/transfer";
import { SharedStack } from "../shared";
import { SftpDynamo } from "./dynamodb";
import { Buckets } from "./s3";
import { TransferServer } from "./transfer-server";

export const sftpLambda = (ctx: StackContext) => {
  const { buckets } = use(SharedStack);
  const table = SftpDynamo(ctx);
  const transferServer = TransferServer(ctx);
  const { sftpBucket } = Buckets(ctx);

  const apiFunction = LambdaMacro({
    ctx,
    config: {
      handler: defaultHandlerPath("sftp"),
      permissions: [
        LambdaPolicy({
          ctx,
          lambdas: ["forms-api", "policies-api", "organizations-api", "jobs-api"],
        }),
        TransferPolicy({
          ctx,
          transferServer,
        }),
        [buckets.globalConfig.cdk.bucket, "grantRead"],
        sftpBucket,
        buckets.importFiles,
        table,
      ],
    },
    service: "sftp",
    name: "api",
  });

  // Dev Services cross account access
  apiFunction.addPermission("dev-services-invoke-permission", {
    principal: new ArnPrincipal(`arn:aws:iam::${env.DEV_SERVICES_ACCOUNT_ID}:root`),
    action: "lambda:InvokeFunction",
  });

  return {
    apiFunction,
    sftpBucket,
  };
};
