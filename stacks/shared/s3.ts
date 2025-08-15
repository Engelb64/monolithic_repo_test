import { Duration } from "aws-cdk-lib";
import { BucketAccessControl, BucketEncryption, ObjectOwnership } from "aws-cdk-lib/aws-s3";
import { Bucket, type StackContext } from "sst/constructs";

import { isProd } from "../packages/environments";

// This should only be used for global buckets
// Services that are owners of buckets should
// have them in their respective service.
// Buckets here are carry over from Legacy Infrastructure
export const Buckets = ({ stack }: StackContext) => {
  const lifeCycleDays = isProd(stack) ? Duration.days(28) : Duration.days(1);
  const importFiles = new Bucket(stack, "import-files", {
    blockPublicACLs: true,
    cdk: {
      bucket: {
        lifecycleRules: [
          {
            abortIncompleteMultipartUploadAfter: lifeCycleDays,
            enabled: true,
            expiration: lifeCycleDays,
            expiredObjectDeleteMarker: false,
            noncurrentVersionExpiration: lifeCycleDays,
          },
        ],
      },
    },
  });

  const accessLogs = new Bucket(stack, "operations-logs", {
    blockPublicACLs: true,
    cdk: {
      bucket: {
        encryption: BucketEncryption.S3_MANAGED,
        versioned: true,
      },
    },
  });

  const globalConfig = new Bucket(stack, "global-config", {
    blockPublicACLs: true,
    cdk: {
      bucket: {
        encryption: BucketEncryption.S3_MANAGED,
        versioned: true,
        serverAccessLogsBucket: isProd(stack) ? accessLogs.cdk.bucket : undefined,
        serverAccessLogsPrefix: "access-logs",
        accessControl: BucketAccessControl.LOG_DELIVERY_WRITE,
        objectOwnership: ObjectOwnership.OBJECT_WRITER,
      },
    },
  });

  const testOrgsBucket = new Bucket(stack, "test-orgs-bucket", {
    blockPublicACLs: true,
    cdk: {
      bucket: {
        encryption: BucketEncryption.S3_MANAGED,
        versioned: true,
      },
    },
  });

  return {
    importFiles,
    globalConfig,
    testOrgsBucket,
  };
};
