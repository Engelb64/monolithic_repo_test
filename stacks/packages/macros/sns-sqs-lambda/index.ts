import { type Function, type StackContext, type Topic } from "sst/constructs";

import { SQSLambdaMacro } from "../sqs-lambda";

type SNSSQSLambdaMacro = {
  ctx: StackContext;
  // The Function type is expected by the aws-cdk-lib package
  // eslint-disable-next-line @typescript-eslint/ban-types
  lambda: Function;
  name: string;
  topics: Topic[];
  batchSize?: number;
  fifo?: boolean;
  maxBatchingWindowSeconds?: number;
  maxReceiveCount?: number;
  visibilityTimeoutSeconds?: number;
};

export const SNSSQSLambdaMacro = ({
  ctx,
  topics,
  lambda,
  name,
  batchSize,
  fifo,
  maxReceiveCount,
  maxBatchingWindowSeconds,
  visibilityTimeoutSeconds,
}: SNSSQSLambdaMacro) => {
  const { queue, dlq } = SQSLambdaMacro({
    ctx,
    lambda,
    name,
    batchSize,
    fifo,
    maxBatchingWindowSeconds,
    maxReceiveCount,
    visibilityTimeoutSeconds,
  });

  topics.forEach((topic) => {
    topic.addSubscribers(ctx.stack, {
      [`${name}-queue`]: queue,
    });
  });

  return {
    queue,
    dlq,
  };
};
