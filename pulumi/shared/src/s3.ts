import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import type { TOutputResourceRefs } from "@core/pulumi";

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in @core/pulumi
 */
export type TS3Resources = {
  cdcDataBucket: TOutputResourceRefs;
};

export const createS3Resources = (config: pulumi.Config): TS3Resources => {
  const env = config.require("env");
  const { cdcDataBucketName } = config.requireObject<{
    cdcDataBucketName: string;
  }>("s3");

  // TODO: auto-archive old keys to Glacier
  const cdcDataBucket = new aws.s3.Bucket(
    `cdc-data-bucket-${env}`,
    {
      bucket: cdcDataBucketName,
      serverSideEncryptionConfiguration: {
        rule: {
          applyServerSideEncryptionByDefault: {
            sseAlgorithm: "AES256",
          },
          bucketKeyEnabled: true,
        },
      },
    },
    {
      protect: true,
      retainOnDelete: true,
    },
  );

  return {
    cdcDataBucket: { id: cdcDataBucket.id, arn: cdcDataBucket.arn },
  };
};
