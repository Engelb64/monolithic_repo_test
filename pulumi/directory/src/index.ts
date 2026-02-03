import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/directory/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: "true",
    },
    swagger,
    slot: env.PULUMI_STAGE,
    slotsCount,
    code: "directory",
    configBucket,
    baseDomain,
    slotDomain,
    lambdaMemorySize: 1024,
  });

  //
  //This policy was in the old service pulumi code, but I don't think it's necessary, since
  //this service doesn't rely on cards at all. Leaving the policy just in case.
  //
  new aws.lambda.Permission("sns-lambda-invoke-permission", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-card-replacelostorstolencard-${environment}`,
  });

  new aws.iam.RolePolicy("lambda-database-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:Query", "dynamodb:Scan"],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_prod`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_prod/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_stage`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_stage/index/*`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_dev`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/UsersMapping_dev/index/*`,
          ],
        },
      ],
    },
  });
};
