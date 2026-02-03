import * as pulumi from "@pulumi/pulumi";

import {
  awsRegion,
  createDynamoTable,
  createServiceLambdaResources,
  DB_ACTION_READ,
  DB_ACTION_WRITE,
  dynamoDBPermission,
  env,
} from "@core/pulumi";

import swagger from "../../../apps/insights-view-configurator/src/swagger.json";

const cfg = new pulumi.Config();

const accountId = cfg.require("accountId");
const serviceName = cfg.require("serviceName");
const environment = cfg.require("env");
const configBucket = cfg.require("configBucket");
const slotsCount = Number.parseInt(cfg.require("slotsCount"));
const baseDomain = cfg.require("baseDomain");
const slotDomain = cfg.require("slotDomain");

export = async () => {
  const { lambdaRole } = await createServiceLambdaResources({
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
    code: "insights-view-configurator",
    isSwaggerV3: true,
  });

  const { id: lambdaRoleId } = lambdaRole;

  const viewsTable = createDynamoTable({
    serviceName,
    name: "views",
    region: awsRegion,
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
