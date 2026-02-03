import * as aws from "@pulumi/aws";

import { awsRegion } from "@core/pulumi";

export const getIamPolicy = ({
  env,
  serviceName,
  configBucketArn,
}: {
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
            "dynamodb:DeleteItem",
            "s3:DeleteObjectVersion",
            "sqs:ReceiveMessage",
            "s3:ListBucket",
            "lambda:InvokeAsync",
            "s3:AbortMultipartUpload",
            "dynamodb:GetItem",
            "s3:DeleteObject",
            "dynamodb:BatchGetItem",
            "sqs:GetQueueUrl",
            "dynamodb:BatchWriteItem",
            "sqs:ChangeMessageVisibility",
            "dynamodb:PutItem",
            "lambda:InvokeFunction",
            "sqs:SendMessage",
            "dynamodb:Scan",
            "dynamodb:Query",
            "dynamodb:UpdateItem",
            "sqs:GetQueueAttributes",
            "s3:PutObject",
            "s3:GetObject",
            "s3:PutObjectRetention",
            "s3:GetObjectVersion",
            "dynamodb:GetRecords",
          ],
          Resource: [
            "arn:aws:s3:::cid-credit-statements",
            "arn:aws:s3:::cid-credit-statements/*",
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Config_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:cards-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:costcenters-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:expenses-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:forms-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:generalledger-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:organizations-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:policies-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:users-v3-0-${env}:*`,
            configBucketArn,
            `${configBucketArn}/*`,
            `arn:aws:s3:::cid-${env}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e/*`,
            `arn:aws:s3:::cid-${env}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e`,
            `arn:aws:s3:::cid-${env}-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5/*`,
            `arn:aws:s3:::cid-${env}-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5`,
            `arn:aws:sqs:${awsRegion}:563373298995:tsid-${env}-job-in-queue-v3-e427e-8942-4485-b9cd`,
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
