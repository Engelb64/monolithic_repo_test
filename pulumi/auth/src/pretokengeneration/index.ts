import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import { createCloudLambda, type CloudLambdaProps, type Code } from "@core/pulumi";

import {
  LAMBDA_HANDLER,
  PRETOKENGENERATION_LAMBDA_FILE_CODE_PATH,
  PRETOKENGENERATION_LAMBDA_NAME,
} from "./consts";
import * as IAM from "./IAM";

export type PreTokenGenerationProps = {
  accountId: string;
  code: Code;
  cognitoStack: pulumi.StackReference;
  configBucket: string;
  environment: string;
  region: aws.Region;
  serviceName: string;
  slot: string;
  slotsCount: number;
  timeout: number;
  tracingConfig: CloudLambdaProps["tracingConfig"];
  isStableDeploy?: boolean;
  s3BucketObjectRef?: aws.s3.BucketObjectv2;
};

export const createPreTokenGenerationResources = async (
  props: PreTokenGenerationProps,
): Promise<{
  preTokenGenerationLambdaArn: string;
  preTokenGenerationLambdaName: pulumi.Output<string>;
}> => {
  const userPoolArn = (await props.cognitoStack.requireOutputValue("userPoolArn")) as string;
  // Lambda
  const preTokenGenerationLambda = await createCloudLambda({
    ...props,
    codePath: PRETOKENGENERATION_LAMBDA_FILE_CODE_PATH,
    name: PRETOKENGENERATION_LAMBDA_NAME,
    handler: LAMBDA_HANDLER,
    useLegacyName: true,
    serviceName: PRETOKENGENERATION_LAMBDA_NAME,
    environmentVariables: {
      CID_LOG_LEVEL: "info",
    },
  });

  IAM.apply(preTokenGenerationLambda.role.id);

  new aws.lambda.Permission("allowCallingPreTokenGenerationLambdaForCognito", {
    action: "lambda:InvokeFunction",
    function: preTokenGenerationLambda.lambda.name,
    principal: "cognito-idp.amazonaws.com",
    sourceArn: userPoolArn,
  });

  return {
    preTokenGenerationLambdaArn: preTokenGenerationLambda.arn,
    preTokenGenerationLambdaName: preTokenGenerationLambda.lambda.name,
  };
};
