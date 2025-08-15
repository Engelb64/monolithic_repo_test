import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import {
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
} from "@core/pulumi";

import swagger from "../../../apps/insights-view-configurator/src/swagger.json";

const cfg = new pulumi.Config();

if (!aws.config.region) {
  throw new Error("no aws region set in config!");
}

const { region } = aws.config;
const accountId = cfg.require("accountId");
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env");
const configBucket = cfg.require("configBucket");
const slotsCount = Number.parseInt(cfg.require("slotsCount"));
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");

export = async () => {
  const { lambdaRole } = await createServiceLambdaResources({
    region,
    accountId,
    serviceName,
    environment,
    swagger,
    configBucket,
    slotsCount,
    baseDomain,
    slotDomain,
    slot: env.PULUMI_STAGE,
    code: "insights-view-configurator",
    isSwaggerV3: true,
  });

  const { id: lambdaRoleId } = lambdaRole;

  const viewsTable = createDynamoTable({
    serviceName,
    name: "views",
    region,
    environment,
    accountId,
  });

  const DB_ACTION_DELETE = ["dynamodb:DeleteItem"];

  dynamoDBPermission({
    policyName: "insightsviewconfigurator-views-table-policy",
    roleId: lambdaRoleId,
    table: viewsTable,
    actions: [DB_ACTION_READ, DB_ACTION_WRITE, DB_ACTION_DELETE],
  });
};
