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
            "lambda:InvokeAsync",
            "s3:ListBucket",
            "s3:AbortMultipartUpload",
            "dynamodb:GetItem",
            "s3:DeleteObject",
            "dynamodb:BatchGetItem",
            "sqs:GetQueueUrl",
            "sqs:ChangeMessageVisibility",
            "dynamodb:BatchWriteItem",
            "dynamodb:PutItem",
            "lambda:InvokeFunction",
            "sqs:SendMessage",
            "dynamodb:Scan",
            "sqs:GetQueueAttributes",
            "dynamodb:Query",
            "dynamodb:UpdateItem",
            "s3:PutObject",
            "s3:GetObject",
            "s3:PutObjectRetention",
            "s3:GetObjectVersion",
            "dynamodb:GetRecords",
          ],
          Resource: [
            `arn:aws:lambda:${awsRegion}:563373298995:function:users-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:cards-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:policies-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:emails-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:organizations-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:travel-v3-0-${env}:*`,
            `arn:aws:lambda:${awsRegion}:563373298995:function:costcenters-v3-0-${env}:*`,
            `arn:aws:sqs:${awsRegion}:563373298995:tsid-${env}-job-in-queue-v3-e427e-8942-4485-b9cd`,
            `arn:aws:sqs:${awsRegion}:563373298995:tsid-${env}-importer-queue-v3-e427e-8942-4485-b9cd`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Config_${env}`,
            configBucketArn,
            `${configBucketArn}/*`,
            `arn:aws:s3:::cid-${env}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`,
            `arn:aws:s3:::cid-${env}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f/*`,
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
