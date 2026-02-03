import * as aws from "@pulumi/aws";

import { awsRegion } from "@core/pulumi";

export const getIamPolicy = ({
  env,
  serviceName,
  sqsQueueArns,
}: {
  env: string;
  serviceName: string;
  sqsQueueArns: string[];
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
          Resource: sqsQueueArns,
        },
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction", "lambda:InvokeAsync"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:563373298995:function:organizations-v3-0-${env}:*`,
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
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/FeatureToggles_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Config_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Cards_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Cards_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}/index/*`,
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
