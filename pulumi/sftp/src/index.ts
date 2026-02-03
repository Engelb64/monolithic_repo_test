import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, createServiceLambdaResources, env } from "@core/pulumi";

import swagger from "../../../apps/sftp/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;
const sftpHostname = cfg.require("sftpHostname") as string;
const sftpHostedZone = cfg.require("sftpHostedZone") as string;
const sftpBucket = cfg.require("sftpBucket") as string;
const importBucket = cfg.require("importBucket") as string;
const sftpRole = cfg.get("sftpRole")!;

export = async () => {
  const { lambda, lambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "sftp",
    environmentVariables: {
      CID_ALLOW_SNS_REDIRECT: true,
    },
    stageConfig: {
      cacheTtlInSeconds: 300,
      dataTraceEnabled: true,
      loggingLevel: "INFO",
      requireAuthorizationForCacheControl: true,
      throttlingBurstLimit: 5000,
      throttlingRateLimit: 10000,
      unauthorizedCacheControlHeaderStrategy: "SUCCEED_WITH_RESPONSE_HEADER",
      metricsEnabled: environment === "prod",
    },
    restConfig: {
      apiKeySource: "HEADER",
      endpointConfiguration: {
        types: "EDGE",
      },
      minimumCompressionSize: "500",
    },
  });

  new aws.sns.TopicSubscription("sns-subscribe-sftp-events", {
    topic: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-sftp-event-${environment}`,
    protocol: "lambda",
    endpoint: lambda.arn.apply((v) => `${v}:stable`),
  });

  new aws.lambda.Permission("sns-invoke-lambda-sftp-event", {
    action: "lambda:InvokeFunction",
    function: lambda.arn,
    qualifier: "stable",
    principal: "sns.amazonaws.com",
    sourceArn: `arn:aws:sns:${awsRegion}:${accountId}:eventbus-sftp-event-${environment}`,
  });

  const sftpTransferServer = new aws.transfer.Server(
    "sftp-transfer-server",
    {
      loggingRole: `arn:aws:iam::${accountId}:role/service-role/AWSTransferLoggingAccess`,
      protocolDetails: {
        passiveIp: "AUTO",
        setStatOption: "DEFAULT",
        tlsSessionResumptionMode: "DISABLED",
      },
      protocols: ["SFTP"],
      securityPolicyName: "TransferSecurityPolicy-2020-06",
      tags: {
        "transfer:customHostname": sftpHostname,
        "transfer:route53HostedZoneId": `/hostedzone/${sftpHostedZone}`,
      },
    },
    {
      protect: true,
    },
  );

  new aws.iam.RolePolicy("sftp-bucket-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: [`arn:aws:s3:::${sftpBucket}`, `arn:aws:s3:::${importBucket}`],
        },
        {
          Effect: "Allow",
          Action: ["s3:DeleteObject", "s3:GetObject", "s3:PutObject", "s3:CopyObject"],
          Resource: [
            `arn:aws:s3:::${sftpBucket}`,
            `arn:aws:s3:::${sftpBucket}/*`,
            `arn:aws:s3:::${importBucket}`,
            `arn:aws:s3:::${importBucket}/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["transfer:CreateUser", "transfer:DeleteUser"],
          Resource: [
            pulumi.interpolate`arn:aws:transfer:${awsRegion}:${accountId}:server/${sftpTransferServer.id}`,

            pulumi.interpolate`arn:aws:transfer:${awsRegion}:${accountId}:server/${sftpTransferServer.id}/*`,
            `arn:aws:transfer:${awsRegion}:${accountId}:user/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: [
            "transfer:ImportSshPublicKey",
            "transfer:DeleteSshPublicKey",
            "transfer:DescribeUser",
          ],
          Resource: [`arn:aws:transfer:${awsRegion}:${accountId}:user/*`],
        },
        {
          Effect: "Allow",
          Action: ["iam:PassRole"],
          Resource: [`arn:aws:iam::${accountId}:role/${sftpRole}`],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("sftp-table-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:DeleteItem",
            "dynamodb:GetItem",
            "dynamodb:BatchGetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
          ],
          Resource: [
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Sftp_${environment}`,
            `arn:aws:dynamodb:${awsRegion}:${accountId}:table/Sftp_${environment}/index/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy("lambda-invoke-jobs-lambda-policy", {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
          Resource: [
            `arn:aws:lambda:${awsRegion}:${accountId}:function:jobs-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:forms-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:policies-v3-0-${environment}*`,
            `arn:aws:lambda:${awsRegion}:${accountId}:function:costcenters-v3-0-${environment}*`,
          ],
        },
      ],
    },
  });
};
