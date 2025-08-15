import { aws_appsync, Duration, Expiration } from "aws-cdk-lib";
import {
  AppSyncApi,
  type AppSyncApiDynamoDbDataSourceProps,
  type AppSyncApiHttpDataSourceProps,
  type AppSyncApiLambdaDataSourceProps,
  type AppSyncApiNoneDataSourceProps,
  type AppSyncApiOpenSearchDataSourceProps,
  type AppSyncApiRdsDataSourceProps,
  type FunctionInlineDefinition,
  type StackContext,
} from "sst/constructs";

import { addDataDogToLambdas } from "../packages/datadog";
import { isProd } from "../packages/environments";
import { getDomainName } from "../packages/environments/getDomain";
import { getDatadogLambdaForwarderArn } from "../shared/datadog";
import { dataSources } from "./data-sources";
import { addPipelineResolvers } from "./pipeline-resolvers";
import { resolvers } from "./resolvers";

export const RTEGatewayStack = (ctx: StackContext) => {
  const isProduction = isProd(ctx.stack);
  const serviceName = isProduction ? "rte-gateway" : `rte-gateway-${ctx.stack.stage}`;
  const forwarderArn = getDatadogLambdaForwarderArn(ctx.stack);

  const rteGateway = new AppSyncApi(ctx.stack, "rte-gateway", {
    schema: "apps/rte-gateway/schema.graphql",
    defaults: {
      function: {
        timeout: 30,
      },
    },
    cdk: {
      graphqlApi: {
        logConfig: {
          excludeVerboseContent: false,
          fieldLogLevel: aws_appsync.FieldLogLevel.ERROR,
        },
        authorizationConfig: {
          defaultAuthorization: {
            authorizationType: aws_appsync.AuthorizationType.API_KEY,
            apiKeyConfig: {
              expires: Expiration.after(Duration.days(365)),
            },
          },
        },
      },
    },
    dataSources: dataSources(ctx) as Record<
      string,
      | FunctionInlineDefinition
      | AppSyncApiLambdaDataSourceProps
      | AppSyncApiDynamoDbDataSourceProps
      | AppSyncApiRdsDataSourceProps
      | AppSyncApiOpenSearchDataSourceProps
      | AppSyncApiHttpDataSourceProps
      | AppSyncApiNoneDataSourceProps
    >,
    customDomain: {
      domainName: `${serviceName}.${getDomainName(ctx.stack)}`,
    },
    resolvers,
  });

  addPipelineResolvers({ ctx, rteGateway });

  ctx.stack.addOutputs({
    RTEGateway: rteGateway.customDomainUrl,
  });

  if (isProduction) {
    addDataDogToLambdas(ctx.stack, serviceName, ctx.stack.getAllFunctions(), {
      forwarderArn,
      createForwarderPermissions: true,
      extensionLayerVersion: undefined,
    });
  }

  return {
    rteGateway,
  };
};
