import {
  DatadogLambda,
  type DatadogLambdaProps,
  type LambdaFunction,
} from "datadog-cdk-constructs-v2";
import { type Stack } from "sst/constructs";

import { getGitVersion } from "../../shared";
import {
  DATADOG_LAMBDA_EXTENSION_VERSION,
  DATADOG_LAMBDA_JS_VERSION,
  DEFAULT_DATADOG_SITE,
} from "../../shared/datadog";
import { isProd } from "../environments";

const defaultOptions = (stack: Stack, service: string): DatadogLambdaProps => ({
  nodeLayerVersion: DATADOG_LAMBDA_JS_VERSION,
  extensionLayerVersion: DATADOG_LAMBDA_EXTENSION_VERSION,
  apiKey: process.env.DATADOG_API_KEY,
  enableDatadogLogs: true,
  enableDatadogTracing: true,
  captureLambdaPayload: true,
  site: DEFAULT_DATADOG_SITE,
  env: isProd(stack) ? "production" : "stage",
  version: getGitVersion(),
  injectLogContext: true,
  service,
});

export const addDataDogToLambdas = (
  stack: Stack,
  service: string,
  lambdas: LambdaFunction[],
  options: Partial<DatadogLambdaProps> = {},
  // eslint-disable-next-line max-params
) => {
  const decoratedOptions = {
    ...defaultOptions(stack, service),
    ...options,
  };

  const datadog = new DatadogLambda(stack, "Datadog", decoratedOptions);

  datadog.addLambdaFunctions(lambdas);
};
