import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { createServiceLambdaResources, env } from "@core/pulumi";

const cfg = new pulumi.Config();

const { region } = aws.config;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const statementsBucket = cfg.get("statementsBucket")!;
const verificationBucket = cfg.get("verificationBucket")!;
const reportsBucket = cfg.get("reportsBucket")!;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const catBucket = cfg.require("catACxBucket") as string;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
    },
    configBucket,
    slotsCount,
    baseDomain,
    slot: env.PULUMI_STAGE,
    slotDomain,
    code: "comdata-asset-fetcher",
    lambdaMemorySize: 1024,
    lambdaTimeout: 600,
  });

  new aws.iam.RolePolicy("invoke-organizations-lambda-policy", {
    role: lambdaRole.id,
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

  new aws.iam.RolePolicy("statements-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [
            `arn:aws:s3:::${statementsBucket}`,
            `arn:aws:s3:::${verificationBucket}`,
            `arn:aws:s3:::${reportsBucket}`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [
            `arn:aws:s3:::${statementsBucket}`,
            `arn:aws:s3:::${statementsBucket}/*`,
            `arn:aws:s3:::${verificationBucket}`,
            `arn:aws:s3:::${verificationBucket}/*`,
            `arn:aws:s3:::${reportsBucket}`,
            `arn:aws:s3:::${reportsBucket}/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-get-config-files-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [
            `arn:aws:s3:::${configBucket}/comdata-SFTP-access.json`,
            `arn:aws:s3:::${configBucket}/feature-toggles.json`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-upload-to-remote-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:PutObject"],
          Resource: [`arn:aws:s3:::${catBucket}`],
        },
      ],
    },
  });

  const fetchAssetsEventRule = new aws.cloudwatch.EventRule("fetch-assets-event-rule", {
    // we do not want this rule to be enabled on any env but PROD
    // if we need to test it on dev/stage we have to flip that switch in aws console (enable, test, disable)
    // but it should be DISABLED BY DEFAULT for dev and stage environments
    isEnabled: environment === "prod",
    name: `comdataassetfetcher-v3-0-${environment}-fetch-assets`,
    scheduleExpression: "rate(20 minutes)",
  });

  new aws.lambda.Permission(
    "fetch-assets-event-rule-policy",
    {
      action: "lambda:InvokeFunction",
      function: lambda.arn,
      qualifier: "stable",
      principal: "events.amazonaws.com",
      sourceArn: fetchAssetsEventRule.arn,
    },
    {
      dependsOn: fetchAssetsEventRule,
    },
  );

  new aws.cloudwatch.EventTarget(
    "fetch-assets-event-rule-target",
    {
      rule: fetchAssetsEventRule.name,
      input: JSON.stringify({ action: "downloadStatements" }),
      arn: lambda.arn.apply((v) => `${v}:stable`),
      targetId: `ComdataAssetFetcher-v3-0-${environment}`,
      retryPolicy: {
        maximumEventAgeInSeconds: 300,
      },
    },
    {
      parent: fetchAssetsEventRule,
      dependsOn: fetchAssetsEventRule,
      deleteBeforeReplace: true,
    },
  );
};
