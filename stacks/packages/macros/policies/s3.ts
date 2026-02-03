import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

type S3Ations = "s3:GetObject";

type S3PolicyInput = {
  bucket: string;
  ctx: StackContext;
  actions?: S3Ations[];
  path?: string;
};
export const S3Policy = ({ bucket, actions = ["s3:GetObject"], path = "*" }: S3PolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: [`arn:aws:s3:::${bucket}/${path}`],
  });
};
