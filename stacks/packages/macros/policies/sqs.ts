import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

/**
 * SQS actions that we support. Some are commented out
 * because we want to make sure they do not get used.
 */
type SQSActions =
  // | "sqs:AddPermission"
  | "sqs:CancelMessageMoveTask"
  | "sqs:ReceiveMessage"
  | "sqs:DeleteMessage"
  | "sqs:GetQueueAttributes"
  | "sqs:ChangeMessageVisibility"
  | "sqs:CreateQueue"
  // | "sqs:DeleteQueue"
  | "sqs:GetQueueUrl"
  | "sqs:ListDeadLetterSourceQueues"
  | "sqs:ListMessageMoveTasks"
  | "sqs:ListQueues"
  | "sqs:ListQueueTags"
  | "sqs:PurgeQueue"
  // | "sqs:RemovePermission"
  | "sqs:SendMessage"
  // | "sqs:SetQueueAttributes"
  | "sqs:StartMessageMoveTask"
  | "sqs:TagQueue"
  | "sqs:UntagQueue";

type SQSPolicyInput = {
  ctx: StackContext;
  queueName: string;
  actions?: SQSActions[];
};
export const SQSPolicy = ({
  ctx,
  queueName,
  actions = [
    "sqs:SendMessage",
    "sqs:ReceiveMessage",
    "sqs:DeleteMessage",
    "sqs:GetQueueAttributes",
  ],
}: SQSPolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: [`arn:aws:sqs:${ctx.app.region}:${ctx.app.account}:${queueName}`],
  });
};
