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
          Action: "sns:Publish",
          Resource: `arn:aws:sns:us-west-2:563373298995:card-transaction-declined-${env}`,
        },
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [configBucketArn],
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`${configBucketArn}/*.json`],
        },
        {
          Effect: "Allow",
          Action: [
            "sqs:DeleteMessage",
            "sqs:GetQueueUrl",
            "sqs:ListQueues",
            "sqs:ListDeadLetterSourceQueues",
            "sqs:ReceiveMessage",
            "sqs:GetQueueAttributes",
            "sqs:ListQueueTags",
          ],
          Resource: [
            `arn:aws:sqs:us-west-2:563373298995:cid-${env}-processor-card-e427e-8942-4485.fifo`,
            `arn:aws:sqs:us-west-2:563373298995:cid-${env}-processor-xaction-e427e-8942-4485.fifo`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [
            `arn:aws:sns:us-west-2:563373298995:card-change-${env}`,
            `arn:aws:sns:us-west-2:563373298995:card-transaction-${env}`,
          ],
        },
        {
          Action: [
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:ConditionCheckItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:us-west-2:563373298995:table/WebHookTransaction_${env}`,
            `arn:aws:dynamodb:us-west-2:563373298995:table/WebHookTransaction_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Config_${env}`,
          ],
          Effect: "Allow",
        },
        {
          Effect: "Allow",
          Action: [
            "secretsmanager:GetResourcePolicy",
            "secretsmanager:GetSecretValue",
            "secretsmanager:DescribeSecret",
            "secretsmanager:ListSecrets",
            "secretsmanager:ListSecretVersionIds",
          ],
          Resource: `arn:aws:secretsmanager:us-west-2:563373298995:secret:${env}-*`,
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: `arn:aws:lambda:us-west-2:563373298995:function:cards-v3-0-${env}:*`,
        },
      ],
    },
  });
};
