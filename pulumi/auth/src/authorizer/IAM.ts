import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { AUTHORIZER_LAMBDA_NAME } from "./consts";

const cfg = new pulumi.Config();

const configBucket = cfg.require("configBucket") as string;

export function apply(lambdaRoleId: pulumi.Output<string>, cognitoStack: pulumi.StackReference) {
  new aws.iam.RolePolicy("cognito-userpool-access", {
    role: lambdaRoleId,
    policy: {
      Statement: [
        {
          Action: ["cognito-idp:AdminGetUser"],
          Effect: "Allow",
          Resource: [cognitoStack.getOutput("userPoolArn")],
        },
      ],
      Version: "2012-10-17",
    },
  });

  new aws.iam.RolePolicy(`${AUTHORIZER_LAMBDA_NAME}-lambda-cognito-config`, {
    role: lambdaRoleId,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/cognito.json`],
        },
      ],
    },
  });
}
