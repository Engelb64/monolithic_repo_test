import {
  config as awsConfig,
  CloudWatchEvents,
  CognitoIdentityServiceProvider,
  DynamoDB,
  Lambda,
  S3,
  SecretsManager,
  SESV2,
  SNS,
  SQS,
} from "aws-sdk";
import { ProxyAgent } from "proxy-agent";

import type { IContext } from "../interfaces/Types";

// Disable the "migrate to aws-sdk v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

/**
 * Because this library is included by Config.ts, this should ensure the
 * proxy is always configured for the developer contexts that need it.
 */
if (
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy
) {
  awsConfig.update({
    httpOptions: {
      agent: new ProxyAgent(),
    },
  });
}

export const createS3 = (ctx?: IContext, options?: S3.ClientConfiguration): S3 =>
  new (ctx?.params?.S3 ?? S3)({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 10000 },
    ...options,
  });

export const createSNS = (ctx?: IContext, options?: SNS.ClientConfiguration) =>
  new SNS({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 10000 },
    ...options,
  });

export const createSQS = (ctx?: IContext, options?: SQS.ClientConfiguration) =>
  new SQS({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 10000 },
    ...options,
  });

export const createDynamoDB = (ctx?: IContext, options?: DynamoDB.ClientConfiguration) =>
  new DynamoDB.DocumentClient({
    service: new DynamoDB({
      apiVersion: "2012-08-10",
      region: ctx?.config?.region || "us-west-2",
      httpOptions: { timeout: 10000 },
      ...options,
    }),
    convertEmptyValues: true,
  });

export const createLambda = (ctx?: IContext, options?: Lambda.ClientConfiguration) =>
  new Lambda({
    region: ctx?.config?.region || "us-west-2",
    maxRetries: 0,
    httpOptions: { timeout: 15000 },
    ...options,
  });

export const createSecretsManager = (
  ctx?: IContext,
  options?: SecretsManager.ClientConfiguration,
) =>
  new SecretsManager({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 10000 },
    ...options,
  });

export const createCognito = (
  ctx?: IContext,
  options?: CognitoIdentityServiceProvider.ClientConfiguration,
) =>
  new CognitoIdentityServiceProvider({
    region: ctx?.config?.region || "us-west-2",
    // Increased timeout to prevent cold start on non-prod envs from crashing cognito calls
    // Chain of calls: oauth => cognito => pretokengeneration => users&organizations
    // This is a timeout for oauth => cognito. Cold start happens in users&organizations
    httpOptions: { timeout: process.env.TSID_ENVIRONMENT === "prod" ? 5000 : 20000 },
    ...options,
  });

export const createCloudWatchEvents = (
  ctx?: IContext,
  options?: CloudWatchEvents.ClientConfiguration,
) =>
  new CloudWatchEvents({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 5000 },
    ...options,
  });

export const createSESV2 = (ctx?: IContext, options?: SESV2.ClientConfiguration) =>
  new SESV2({
    region: ctx?.config?.region || "us-west-2",
    httpOptions: { timeout: 5000 },
    ...options,
  });
