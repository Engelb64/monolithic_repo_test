import { Function, use, type FunctionProps, type StackContext } from "sst/constructs";
import type { SSTConstruct } from "sst/constructs/Construct";

import { SharedStack } from "../../../shared";
import { addDataDogToLambdas } from "../../datadog";
import { isProd } from "../../environments";

type LambdaMacroProps = {
  config: FunctionProps;
  ctx: StackContext;
  name: string;
  /* This is used for the datadog service grouping */
  service: string;
  bind?: SSTConstruct[];
};

export const LambdaMacro = ({ ctx, service, name, config, bind }: LambdaMacroProps) => {
  const { buckets } = use(SharedStack);

  const lambda = new Function(ctx.stack, `${service}-${name}`, {
    ...config,
    functionName: `${ctx.stack.stage}-${service}-${name}`,
    environment: {
      ...config.environment,
      AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
      TSID_ENVIRONMENT: isProd(ctx.stack) ? "prod" : "stage",
      CID_DB_ENV: isProd(ctx.stack) ? "prod" : "stage",
      CID_CONFIG_BUCKET: buckets.globalConfig.bucketName,
    },
    currentVersionOptions: {
      provisionedConcurrentExecutions: isProd(ctx.stack) ? 3 : 0,
      ...config.currentVersionOptions,
    },
    layers: [...(config.layers ?? [])],
    bind,
  });

  addDataDogToLambdas(ctx.stack, service, [lambda]);

  return lambda;
};

export const defaultHandlerPath = (serviceName): string => `apps/${serviceName}/src/lambda.handler`;
