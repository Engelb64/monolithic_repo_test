import * as aws from "@pulumi/aws";

import { lambdaSqsQueuePermission } from "../iam";
import type { CloudLambda } from "../lambda/cloudlambda";
import type { AttachmentFunc } from "../shared";
import type { CloudQueue } from "./queue";

// Default batch size for the SQS queue
const DEFAULT_BATCH_SIZE = 10;

/**
 * Type for the properties required to subscribe a lambda to an SQS Queue (via the CloudLambda's attach() method).
 */
export type LambdaQueueSubscriptionProps = {
  /** The SQS queue to subscribe the lambda function to. */
  queue: CloudQueue;
  /** The maximum number of records that AWS Lambda will retrieve from your event source at the time of invoking your function. */
  batchSize?: number;
  /** The maximum amount of time to gather records before invoking the function. */
  maximumBatchingWindowInSeconds?: number;
  /** For legacy services that require it, the slot the queue should be directed toward */
  slot?: string;
};

/**
 * Function to create a SQS Queue Subscription.
 * @param {LambdaQueueSubscriptionProps} props - Properties to configure the SQS subscription
 * @returns {Function} - A function that takes a CloudLambda and subscribes it to the queue.
 */
export const lambdaQueueSubscription = ({
  queue,
  batchSize,
  maximumBatchingWindowInSeconds,
  slot,
}: LambdaQueueSubscriptionProps): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) => {
    // Attach the necessary permissions to the lambda function
    lambda.attach(lambdaSqsQueuePermission(queue));

    // Define the event source mapping arguments
    const eventSourceMappingArgs: aws.lambda.EventSourceMappingArgs = {
      eventSourceArn: queue.queue.arn,
      functionName: lambda.lambda.arn.apply((arn) => arn + (slot ? `:${slot}` : "")),
      enabled: true,
      batchSize: batchSize ?? DEFAULT_BATCH_SIZE,
      maximumBatchingWindowInSeconds,
    };

    // Create a new event source mapping
    new aws.lambda.EventSourceMapping(
      `${lambda.shortName}-${queue.name}-event-source-mapping`,
      eventSourceMappingArgs,
    );
  };
};
