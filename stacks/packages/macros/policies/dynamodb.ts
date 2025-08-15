import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { StackContext } from "sst/constructs";

type DynamoDBActions =
  | "dynamodb:CreateTable"
  | "dynamodb:DeleteTable"
  | "dynamodb:DescribeTable"
  | "dynamodb:UpdateTable"
  | "dynamodb:PutItem"
  | "dynamodb:GetItem"
  | "dynamodb:DeleteItem"
  | "dynamodb:UpdateItem"
  | "dynamodb:Scan"
  | "dynamodb:Query";

// eslint-disable-next-line @typescript-eslint/naming-convention
const ReadActions: DynamoDBActions[] = [
  "dynamodb:Query",
  "dynamodb:Scan",
  "dynamodb:GetItem",
  "dynamodb:DescribeTable",
];

// eslint-disable-next-line @typescript-eslint/naming-convention
const WriteActions: DynamoDBActions[] = [
  "dynamodb:DeleteItem",
  "dynamodb:UpdateItem",
  "dynamodb:UpdateTable",
  "dynamodb:PutItem",
  "dynamodb:PutItem",
  "dynamodb:CreateTable",
  "dynamodb:DeleteTable",
];

type DynamoDBPolicyInput = {
  ctx: StackContext;
  tableName: string;
  actions?: DynamoDBActions[];
};

export const DynamoDBPolicy = ({
  ctx,
  tableName,
  actions = [...ReadActions, ...WriteActions],
}: DynamoDBPolicyInput) => {
  return new PolicyStatement({
    actions,
    effect: Effect.ALLOW,
    resources: [`arn:aws:sns:${ctx.app.region}:${ctx.app.account}:${tableName}`],
  });
};
