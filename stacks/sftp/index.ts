import { use, type StackContext } from "sst/constructs";

import { APIMacro, SNSSQSLambdaMacro } from "../packages/macros";
import { SharedStack } from "../shared";
import { sftpLambda } from "./lambda";

export const SftpStack = (ctx: StackContext) => {
  const { topics } = use(SharedStack);
  const { api } = APIMacro({ ctx, apiName: "sftp" });
  const { apiFunction: lambda, sftpBucket } = sftpLambda(ctx);

  SNSSQSLambdaMacro({
    ctx,
    topics: [topics.sftpEvent],
    name: "sftp-topics-queue",
    lambda,
  });

  api.addRoutes(ctx.stack, {
    "POST /v3.0": { function: lambda },
    "POST /v3.0/configure": { function: lambda },
    "PUT /v3.0/keys": { function: lambda },
    "GET /v3.0": { function: lambda },
    "DELETE /v3.0": { function: lambda },
    "POST /v3.0/template": { function: lambda },
    "DELETE /v3.0/keys/{sshPublicKeyId}": { function: lambda },
    "POST /v3.0/files/download": { function: lambda },
    "DELETE /v3.0/files": { function: lambda },
    "GET /v3.0/keys": { function: lambda },
  });

  return {
    api,
    buckets: sftpBucket,
  };
};
