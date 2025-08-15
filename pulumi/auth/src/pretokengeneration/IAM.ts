import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const environment = cfg.require("env") as string;

export function apply(lambdaRoleId: pulumi.Output<string>) {
  new aws.iam.RolePolicy("invoke-users-lambda-policy", {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [`arn:aws:lambda:${region}:${accountId}:function:users-v3-0-${environment}*`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${region}:${accountId}:function:organizations-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
}
