import { Bucket, type StackContext } from "sst/constructs";

export const buckets = (ctx: StackContext) => {
  const receiptBucket = new Bucket(ctx.stack, "receipts-bucket");
  const mapScreenshotsBucket = new Bucket(ctx.stack, "map-screenshots-bucket");

  return {
    receiptBucket,
    mapScreenshotsBucket,
  };
};
