import { Duration } from "aws-cdk-lib";
import { Queue, type Function, type StackContext } from "sst/constructs";

type SQSLambdaMacro = {
  ctx: StackContext;
  // The Function type is expected by the aws-cdk-lib package
  // eslint-disable-next-line @typescript-eslint/ban-types
  lambda: Function;
  name: string;
  batchSize?: number;
  fifo?: boolean;
  maxBatchingWindowSeconds?: number;
  maxReceiveCount?: number;
  visibilityTimeoutSeconds?: number;
};

export const SQSLambdaMacro = ({
  ctx,
  lambda,
  maxBatchingWindowSeconds,
  maxReceiveCount = 5,
  visibilityTimeoutSeconds = 900,
  batchSize,
  fifo,
  name,
}: SQSLambdaMacro) => {
  const dlq = new Queue(ctx.stack, `${name}-dlq`, {
    cdk: {
      queue: {
        fifo,
        visibilityTimeout: Duration.seconds(visibilityTimeoutSeconds),
        retentionPeriod: Duration.days(14),
      },
    },
  });

  const queue = new Queue(ctx.stack, name, {
    consumer: {
      function: lambda,
      cdk: {
        eventSource: {
          batchSize,
          maxBatchingWindow: maxBatchingWindowSeconds
            ? Duration.seconds(maxBatchingWindowSeconds)
            : undefined,
          reportBatchItemFailures: true,
        },
      },
    },
    cdk: {
      queue: {
        contentBasedDeduplication: fifo,
        fifo,
        visibilityTimeout: Duration.seconds(visibilityTimeoutSeconds),
        deadLetterQueue: {
          queue: dlq.cdk.queue,
          maxReceiveCount,
        },
      },
    },
  });

  return {
    dlq,
    queue,
  };
};
