import type { Stack } from "sst/constructs";

import { isProd } from "../packages/environments";

export const AWS_CORE_DD_FORWARDER_LAMBDA_ARN =
  "arn:aws:lambda:us-west-2:737151719495:function:DatadogIntegration-ForwarderStack-189MAI-Forwarder-1L96iIi5NsVp";

export const AWS_CENTER_DD_FORWARDER_LAMBDA_ARN =
  "arn:aws:lambda:us-west-2:563373298995:function:datadog-forwarder-Forwarder-E2cx0NN9E7cM";

export const getDatadogLambdaForwarderArn = (stack: Stack): string =>
  isProd(stack) ? AWS_CENTER_DD_FORWARDER_LAMBDA_ARN : AWS_CORE_DD_FORWARDER_LAMBDA_ARN;

/**
 * Please keep in sync with packages/pulumi/src/monitoring/datadog/types.ts
 * @see https://github.com/DataDog/datadog-lambda-js/releases
 * Make sure the dd-trace version mentioned in the release matches what we
 * use in package.json.
 */
export const DATADOG_LAMBDA_JS_VERSION = 129;

/**
 * Please keep in sync with packages/pulumi/src/monitoring/datadog/types.ts
 * @see https://github.com/DataDog/datadog-lambda-extension/releases
 */
export const DATADOG_LAMBDA_EXTENSION_VERSION = 65;

/** Our datadog instance is hosted under 'us5.*', not 'app.*' */
export const DEFAULT_DATADOG_SITE = "us5.datadoghq.com";
