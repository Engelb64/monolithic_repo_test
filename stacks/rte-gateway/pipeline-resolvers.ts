import { aws_appsync } from "aws-cdk-lib";
import type { AppSyncApi, StackContext } from "sst/constructs";

import { prepareTemplate } from "./resolvers";

type PipelineResolversInput = { ctx: StackContext; rteGateway: AppSyncApi };

// copied with edits from aws-cdk-lib@2.110.1_constructs@10.3.0/node_modules/aws-cdk-lib/aws-appsync/lib/mapping-template.js
class StringMappingTemplate extends aws_appsync.MappingTemplate {
  template: string;
  constructor(template: string) {
    super();
    this.template = template;
  }

  renderTemplate() {
    return this.template;
  }
}

const fromFile = (fileName: string) => new StringMappingTemplate(prepareTemplate(fileName));

const createAppsyncFunction = ({ ctx, rteGateway }: PipelineResolversInput, name: string) =>
  new aws_appsync.AppsyncFunction(ctx.stack, name, {
    name,
    api: rteGateway.cdk.graphqlApi,
    dataSource: rteGateway.getDataSource("restApi")!,
    requestMappingTemplate: fromFile(`Function.${name}.request.vtl`),
    responseMappingTemplate: fromFile(`Function.${name}.response.vtl`),
  });

const createPipelineResolver = (
  { ctx, rteGateway }: PipelineResolversInput,
  name: string,
  steps: aws_appsync.AppsyncFunction[],
) =>
  new aws_appsync.Resolver(ctx.stack, `${name}PipelineResolver`, {
    api: rteGateway.cdk.graphqlApi,
    typeName: "Mutation",
    fieldName: name,
    pipelineConfig: steps,
    requestMappingTemplate: fromFile(`Mutation.${name}.request.vtl`),
    responseMappingTemplate: fromFile(`Mutation.${name}.response.vtl`),
  });

export const addPipelineResolvers = ({ ctx, rteGateway }: PipelineResolversInput) => {
  const createCostCenter = createAppsyncFunction({ ctx, rteGateway }, "createCostCenter");
  const assignSpendersToCostCenter = createAppsyncFunction(
    { ctx, rteGateway },
    "assignSpendersToCostCenter",
  );
  createPipelineResolver({ ctx, rteGateway }, "createCostCenter", [
    createCostCenter,
    assignSpendersToCostCenter,
  ]);

  const updateCostCenter = createAppsyncFunction({ ctx, rteGateway }, "updateCostCenter");
  createPipelineResolver({ ctx, rteGateway }, "updateCostCenter", [
    updateCostCenter,
    assignSpendersToCostCenter,
  ]);

  const putErpConfiguration = createAppsyncFunction({ ctx, rteGateway }, "putErpConfiguration");
  const getErpConfiguration = createAppsyncFunction({ ctx, rteGateway }, "getErpConfiguration");
  createPipelineResolver({ ctx, rteGateway }, "updateErpConfiguration", [
    putErpConfiguration,
    getErpConfiguration,
  ]);
};
