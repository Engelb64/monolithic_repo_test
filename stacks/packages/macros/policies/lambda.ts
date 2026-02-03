import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

type LambdaActions = "lambda:InvokeFunction";
type LambdaNames =
  | "users-api"
  | "expenses-api"
  | "dwolla-api"
  | "cost-centers-api"
  | "travel-api"
  | "cardprograms-api"
  | "general-ledgers-api"
  | "communication-preferences-api"
  | "receipts-api"
  | "organizations-api"
  | "sandboxes-api"
  | "flags-api"
  | "cards-api"
  | "emails-api"
  | "jobs-api"
  | "forms-api"
  | "policies-api";

type LambdaPolicyInput = {
  ctx: StackContext;
  lambdas: LambdaNames[];
  actions?: LambdaActions[];
};
export const LambdaPolicy = ({
  ctx,
  lambdas,
  actions = ["lambda:InvokeFunction"],
}: LambdaPolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: lambdas.map(
      (l) =>
        `arn:aws:lambda:${ctx.app.region}:${ctx.app.account}:function:${ctx.app.stage}-${ctx.app.name}-${l}`,
    ),
  });
};
