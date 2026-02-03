import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

type TransferActions =
  | "transfer:ImportSshPublicKey"
  | "transfer:DeleteSshPublicKey"
  | "transfer:CreateUser"
  | "transfer:DeleteUser"
  | "transfer:DescribeUser";

type TransferPolicyInput = {
  ctx: StackContext;
  transferServer: unknown;
  actions?: TransferActions[];
};
export const TransferPolicy = ({
  ctx,
  transferServer,
  actions = [
    "transfer:ImportSshPublicKey",
    "transfer:DeleteSshPublicKey",
    "transfer:DescribeUser",
    "transfer:CreateUser",
    "transfer:DeleteUser",
  ],
}: TransferPolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: [
      `arn:aws:transfer:${ctx.app.region}:${ctx.app.account}:server:${String(transferServer)}`,
      `arn:aws:transfer:${ctx.app.region}:${ctx.app.account}:server:${String(transferServer)}/*`,
    ],
  });
};
