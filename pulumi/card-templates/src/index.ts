import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  AWS_API_VERSION,
  awsRegion,
  createCloudLambda,
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_DELETE,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dbStreamEventStream,
  dopplerValues,
  dynamoDBPermission,
  env,
  getOutputValue,
  getTable,
  ProjectName,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import swagger from "../../../apps/card-templates/src/swagger.json";

const cfg = new pulumi.Config();

const code = "card-templates";
const slot = env.PULUMI_STAGE;
const accountId = cfg.require("accountId") as string;
const serviceName = cfg.require("serviceName") as string;
const environment = cfg.require("env") as string;
const configBucket = cfg.require("configBucket") as string;
const slotsCount = Number.parseInt(cfg.require("slotsCount") as string);
const baseDomain = cfg.require("baseDomain") as string;
const slotDomain = cfg.require("slotDomain") as string;

export = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    REACT_APP_DEVELOPER_API: DEVELOPER_API,
    METRICS_API_KEY,
  } = dopplerValues("FEATURE_FLAGS_SDK_KEY", "REACT_APP_DEVELOPER_API", "METRICS_API_KEY");

  const { lambdaRole: httpRouteLambdaRole } = await createServiceLambdaResources({
    region: awsRegion,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot,
    code,
    isSwaggerV3: true,
    codePath: "functions/templates",
    environmentVariables: {
      accountId,
      CID_ALLOW_SNS_REDIRECT: true,
      DEVELOPER_API,
      FEATURE_FLAGS_SDK_KEY,
      METRICS_API_KEY,
      CID_LOG_LEVEL: "info",
    },
  });

  const { id: httpRouteLambdaRoleId } = httpRouteLambdaRole;

  const configTable = await getTable(
    `Config_${environment}`,
    serviceName,
    awsRegion || "us-west-2",
    accountId,
    environment,
  );

  dynamoDBPermission({
    policyName: "card-templates-config-policy",
    roleId: httpRouteLambdaRoleId,
    table: configTable,
    actions: [DB_ACTION_READ],
  });

  const cardTemplatesTable = createDynamoTable({
    deletionProtectionEnabled: true,
    serviceName,
    name: "CardTemplates",
    region: awsRegion ?? "us-west-2",
    streamEnabled: true,
    environment,
    accountId,
    gsiCount: 2,
    gsiProperties: {
      1: {
        projectionType: "INCLUDE",
        nonKeyAttributes: ["ID", "name", "isDefault", "type"],
        hashKey: "PK",
      },
      2: { hashKey: "PK" },
    },
  });

  dynamoDBPermission({
    policyName: "card-reissuance-table-policy",
    roleId: httpRouteLambdaRoleId,
    table: cardTemplatesTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });

  const { cdcDataBucket } = (await getOutputValue<TSharedResourcesOutputs["s3"]>(
    ProjectName.shared,
    "s3",
  ))!;

  const { cdcCardTemplatesSNSTopic } = (await getOutputValue<TSharedResourcesOutputs["cdc"]>(
    ProjectName.shared,
    "cdc",
  ))!;

  const { lambda: cdcLambda, role: cdcLambdaRole } = await createCloudLambda({
    code,
    codePath: "functions/cdc-cardtemplates",
    region: awsRegion || "us-west-2",
    accountId,
    configBucket,
    environment,
    handler: "index.handler",
    name: "cdc-cardtemplates-lambda",
    serviceName,
    slot,
    slotsCount,
    environmentVariables: {
      CDC_CARDTEMPLATES_SNS_ARN: cdcCardTemplatesSNSTopic.arn,
      CDC_CARDTEMPLATES_S3_BUCKET: cdcDataBucket.id,
    },
  });

  const cdcLambdaRolePolicy = new aws.iam.RolePolicy("cdc-cardtemplates-lambda-role-policy", {
    role: cdcLambdaRole.id,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:DescribeStream",
            "dynamodb:GetRecords",
            "dynamodb:GetShardIterator",
            "dynamodb:ListStreams",
          ],
          Resource: [cardTemplatesTable.arn, pulumi.interpolate`${cardTemplatesTable.arn}/*`],
        },
        {
          Effect: "Allow",
          Action: ["s3:ListBucket", "s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
          Resource: [cdcDataBucket.arn, pulumi.interpolate`${cdcDataBucket.arn}/*`],
        },
        {
          Effect: "Allow",
          Action: ["sns:Publish"],
          Resource: [cdcCardTemplatesSNSTopic.arn],
        },
      ],
    },
  });

  dbStreamEventStream({
    mappingName: "cdc-cardtemplates-dynamo-eventsource",
    tableStreamArn: cardTemplatesTable.table.streamArn,
    lambdaArn: cdcLambda.id.apply((v) => `${v}:${slot}`),
    dependsOn: [cdcLambda, cdcLambdaRolePolicy],
  });

  return {};
};
