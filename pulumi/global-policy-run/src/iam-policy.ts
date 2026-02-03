import * as aws from "@pulumi/aws";

import { awsRegion } from "@core/pulumi";

export const getIamPolicy = ({
  env,
  serviceName,
  configBucketArn,
  accountId,
}: {
  accountId: string;
  configBucketArn: string;
  env: string;
  serviceName: string;
}) => {
  const policyName = `cid-${serviceName}-service`;

  return new aws.iam.Policy(policyName, {
    name: policyName,
    description: `${serviceName} policy`,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "sqs:DeleteMessage",
            "sqs:GetQueueUrl",
            "sqs:ChangeMessageVisibility",
            "sqs:ReceiveMessage",
            "sqs:SendMessage",
            "sqs:GetQueueAttributes",
          ],
          Resource: [
            `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${env}-global-policy-run-queue-v3-e427e-8942-4485-b9cd`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction", "lambda:InvokeAsync"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:organizations-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:expenses-v3-0-${env}:*`,
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "s3:DeleteObjectVersion",
            "s3:ListBucket",
            "s3:PutObject",
            "s3:GetObject",
            "s3:AbortMultipartUpload",
            "s3:PutObjectRetention",
            "s3:DeleteObject",
            "s3:GetObjectVersion",
          ],
          Resource: [
            configBucketArn,
            `${configBucketArn}/*`,
            `arn:aws:s3:::cid-${env}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
            `arn:aws:s3:::cid-${env}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:BatchGetItem",
            "dynamodb:BatchWriteItem",
            "dynamodb:PutItem",
            "dynamodb:Scan",
            "dynamodb:Query",
            "dynamodb:UpdateItem",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/FeatureToggles_${env}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Config_${env}`,
          ],
        },
        {
          Effect: "Allow",
          Action: "sqs:ListQueues",
          Resource: "*",
        },
      ],
    },
  });
};

export const getSqsPolicyJson = ({ accountId, env }: { accountId: string; env: string }) => {
  return JSON.stringify({
    Version: "2008-10-17",
    Statement: [
      {
        Action: "SQS:*",
        Effect: "Allow",
        Principal: { AWS: `arn:aws:iam::${accountId}:root` },
        Resource: `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${env}-global-policy-run-queue-v3-e427e-8942-4485-b9cd`,
      },
      {
        Action: "sqs:SendMessage",
        Condition: {
          ArnEquals: {
            "aws:SourceArn": `arn:aws:events:${awsRegion}:${accountId}:rule/TriggerGlobalPolicyRunSQS_prereview_expenses_${env}`,
          },
        },
        Effect: "Allow",
        Principal: { Service: "events.amazonaws.com" },
        Resource: `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${env}-global-policy-run-queue-v3-e427e-8942-4485-b9cd`,
      },
      {
        Action: "sqs:SendMessage",
        Condition: {
          ArnEquals: {
            "aws:SourceArn": `arn:aws:events:${awsRegion}:${accountId}:rule/TriggerGlobalPolicyRunSQS_postreview_expenses_${env}`,
          },
        },
        Effect: "Allow",
        Principal: { Service: "events.amazonaws.com" },
        Resource: `arn:aws:sqs:${awsRegion}:${accountId}:tsid-${env}-global-policy-run-queue-v3-e427e-8942-4485-b9cd`,
      },
    ],
  });
};
