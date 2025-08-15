import { Bucket, type StackContext } from "sst/constructs";

export const Buckets = ({ stack }: StackContext) => {
  const sftpBucket = new Bucket(stack, "sftp-server", {
    blockPublicACLs: true,
  });

  return {
    sftpBucket,
  };
};
