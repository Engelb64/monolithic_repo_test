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
            "lambda:InvokeFunction",
            "lambda:InvokeAsync",
            "lambda:GetFunctionConfiguration",
          ],
          Resource: [`arn:aws:lambda:${awsRegion}:563373298995:function:*`],
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [configBucketArn, `${configBucketArn}/*`],
        },
        {
          Effect: "Allow",
          Action: ["apigateway:POST", "apigateway:GET", "apigateway:PATCH", "apigateway:DELETE"],
          Resource: [
            "arn:aws:apigateway:us-west-1::/vpclinks",
            "arn:aws:apigateway:us-west-1::/vpclinks/*",
          ],
        },
        {
          Effect: "Allow",
          Action: ["elasticloadbalancing:DescribeLoadBalancers"],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Resource: [`arn:aws:iam::563373298995:policy/${policyName}`],
          Action: [
            "iam:DeletePolicyVersion",
            "iam:GetPolicy",
            "iam:ListPolicyVersions",
            "iam:CreatePolicyVersion",
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "ec2:CreateVpcEndpointServiceConfiguration",
            "ec2:DeleteVpcEndpointServiceConfigurations",
            "ec2:DescribeVpcEndpointServiceConfigurations",
            "ec2:ModifyVpcEndpointServicePermissions",
          ],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: ["*"],
          Resource: [
            "arn:aws:s3:::cid-tools",
            "arn:aws:s3:::cid-tools/*",
            "arn:aws:s3:::test-orgs-bucket",
            "arn:aws:s3:::test-orgs-bucket/*",
            "arn:aws:s3:::cid-credit-statements",
            "arn:aws:s3:::cid-credit-statements/*",
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "dynamodb:GetItem",
            "dynamodb:BatchGetItem",
            "dynamodb:BatchWriteItem",
            "dynamodb:PutItem",
            "dynamodb:DeleteItem",
            "dynamodb:Scan",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Config_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Expenses_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Expenses_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/EventStore_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/UsersMapping_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/UsersMapping_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Cards_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/Cards_${env}/index/*`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/FeatureToggles_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/FeatureToggles_${env}/index/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/ToolsJobs_${env}`,
            `arn:aws:dynamodb:${awsRegion}:563373298995:table/ToolsJobs_${env}/index/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["*"],
          Resource: [`arn:aws:eks:${awsRegion}:563373298995:cluster/*`],
        },
      ],
    },
  });
};
