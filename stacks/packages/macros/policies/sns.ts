import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

type SNSActions =
  | "sns:AddPermission"
  | "sns:RemovePermission"
  | "sns:SetTopicAttributes"
  | "sns:GetTopicAttributes"
  | "sns:Receive"
  | "sns:Publish"
  | "sns:Subscribe"
  | "sns:ListSubscriptionsByTopic"
  | "sns:DeleteTopic"
  | "sns:ListTopics"
  | "sns:CreateTopic";

type SNSPolicyInput = {
  ctx: StackContext;
  topicNames: string[];
  actions?: SNSActions[];
};

export const SNSPolicy = ({ ctx, topicNames, actions = ["sns:Publish"] }: SNSPolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: topicNames.map(
      (topicName) => `arn:aws:sns:${ctx.app.region}:${ctx.app.account}:${topicName}`,
    ),
  });
};
