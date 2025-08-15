import { use, type StackContext } from "sst/constructs";

import { SNSSQSLambdaMacro } from "../packages/macros";
import { APIMacro } from "../packages/macros/api";
import { SharedStack } from "../shared";
import { buckets } from "./bucket";
import { receiptLambda } from "./lambda";

export const ReceiptStack = (ctx: StackContext) => {
  const { topics } = use(SharedStack);
  const { api } = APIMacro({ ctx, apiName: "receipts" });
  const { receiptBucket, mapScreenshotsBucket } = buckets(ctx);
  const lambda = receiptLambda({ ctx, receiptBucket, mapScreenshotsBucket });

  SNSSQSLambdaMacro({
    ctx,
    topics: [topics.receiptAdd, topics.receiptRemove],
    name: "receipt-topics-queue",
    lambda,
  });

  api.addRoutes(ctx.stack, {
    "GET /v3.0/deletionuri": {
      function: lambda,
    },
    "DELETE /v3.0/deletereceipts": {
      function: lambda,
    },
    "GET /v3.0/imageuris": {
      function: lambda,
    },
    "POST /v3.0/thumbnails": {
      function: lambda,
    },
    "GET /v3.0/uploaduri": {
      function: lambda,
    },
    "PUT /v3.0/movealltobin_private": {
      function: lambda,
    },
    "POST /v3.0/swap": {
      function: lambda,
    },
    "POST /v3.0/smartreceipts": {
      function: lambda,
    },
  });

  return {
    api,
  };
};
