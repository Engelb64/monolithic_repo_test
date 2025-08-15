import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createCloudLambda, type CloudLambdaProps } from "@core/pulumi";

export const LAMBDA_HANDLER = "index.handler";

export const MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_NAME = "MergeExpenseTypeRecommenderData";
export const MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_CODE_PATH =
  "expense-type-recommender/mergeExpenseTypeRecommenderData";

export type ExpenseTypeRecommenderDataProps = Omit<
  CloudLambdaProps,
  "name" | "handler" | "codePath" | "environmentVariables" | "cloudDashboardBuilder"
> & {
  environment: string;
  region: aws.Region;
};

export const createExpenseTypeRecommenderDataResources = async (
  props: ExpenseTypeRecommenderDataProps,
): Promise<boolean> => {
  const { accountId, environment, region } = props;

  // lambda after event bridge
  const lambda = await createCloudLambda({
    ...props,
    codePath: MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_CODE_PATH,
    name: MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_NAME,
    nestedServiceName: MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    environmentVariables: {
      REGION: region,
      ENV: environment,
    },
    timeout: 900, // 15 minutes
  });

  const configTableArn = `arn:aws:dynamodb:${region}:${accountId}:table/Config_${environment}`;
  new aws.iam.RolePolicy(
    `${MERGE_EXPENSE_TYPE_RECOMMENDER_DATA_LAMBDA_NAME}-lambda-config-table-policy`,
    {
      role: lambda.role.id,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: [
              "dynamodb:BatchWriteItem",
              "dynamodb:GetItem",
              "dynamodb:Query",
              "dynamodb:PutItem",
            ],
            Resource: [configTableArn, pulumi.interpolate`${configTableArn}/index/*`],
          },
        ],
      },
    },
  );

  const triggerMergeExpenseTypeRecommenderDataEventBridgeRule = new aws.cloudwatch.EventRule(
    `TriggerMergeExpenseTypeRecommenderData_${environment}`,
    {
      description: "Merge newly archived expenses to expense type recommender data collection",
      isEnabled: true, // deprecated in newer version of pulumi-aws
      name: `TriggerMergeExpenseTypeRecommenderData_${environment}`,
      scheduleExpression: "cron(50 2 * * ? *)",
      //state: "ENABLED", need a newer version of pulumi-aws
    },
    {
      protect: true,
    },
  );

  new aws.cloudwatch.EventTarget(
    `TriggerMergeExpenseTypeRecommenderData_${environment}`,
    {
      rule: triggerMergeExpenseTypeRecommenderDataEventBridgeRule.name,
      arn: lambda.arn,
      input: JSON.stringify({ days: 66 }),
    },
    {
      protect: true,
    },
  );

  new aws.lambda.Permission("eventRuleLambdaPermission", {
    action: "lambda:InvokeFunction",
    function: lambda.fullName,
    principal: "events.amazonaws.com",
    sourceArn: triggerMergeExpenseTypeRecommenderDataEventBridgeRule.arn,
  });

  return true;
};
