import type { DynamoDB } from "aws-sdk";
import type * as AWS from "aws-sdk";

import type { AuthProviderClient } from "@core/auth-provider";
import type { FeatureFlagsClient } from "@core/feature-flags/src/server";
import type { ILogger } from "@core/logger";
import type { MetricEventsClient } from "@core/metric-events/src/server/gateways/legacy";

import type { ConfigRecord } from "../classes/Config";
import type { FeatureTogglesV2 } from "../classes/FeatureTogglesV2";
import type { THttpClient } from "../classes/HttpClient";
import type { S3UtilsV2 } from "../classes/S3UtilsV2";
import type { SecretsUtils } from "../classes/SecretsUtils";
import type { IRequest } from "./Api";
import type { IConfig } from "./Config";
import type { ILambdaContext, ILambdaServiceRequest } from "./Lambda";
import type { IUser } from "./User";

export type IDependencies = {
  /** @deprecated Please add new entries to IDependencies */
  [key: string]: any;
  Auth0?: any;
  DocumentClientFactory?: (ctx: IContext) => DynamoDB.DocumentClient;
  ElasticClient?: any;
  FeatureTogglesV2?: typeof FeatureTogglesV2;
  IsIntegrationTest?: boolean;
  IsUnitTest?: boolean;
  LambdaApiRequest?: ILambdaApiRequestClass;
  LambdaServiceRequest?: ILambdaServiceRequestClass;
  MongoInstance?: any;
  /** Swagger definition. injected automatically in MicroService.createCIDContext */
  OpenAPI?: any;
  PlaidClientFactory?: IPlaidClientFactory;
  /** core/packages/cid-processor-client#IProcessorProxyClient */
  Processor?: any;
  /** S3 v2 */
  S3?: new (...params: any[]) => AWS.S3;
  /** SNS v2 (doesn't seem to be used outside of specific services) */
  SNS?: new (...params: any[]) => AWS.SNS;
  /** SQS v2 (doesn't seem to be used outside of specific services) */
  SQS?: new (...params: any[]) => AWS.SQS;
  /** SecretsManager v2 */
  SecretsManager?: new (...params: any[]) => AWS.SecretsManager;
  SecretsUtils?: SecretsUtils;
  authProvider?: AuthProviderClient;
  /** @deprecated use httpClient */
  axios?: never;
  /** @deprecated use httpClient */
  axiosInstance?: never;
  /** cid-dynamodb#IDBClient (circular dependency) */
  dbClient?: any;
  featureFlags?: FeatureFlagsClient;
  httpClient?: THttpClient;
  metricEvents?: MetricEventsClient;
  port?: number;
  protection?: boolean;
  s3UtilsV2?: S3UtilsV2;
};

export type IPlaidClient = {
  getInstitutionLogo(ctx: IContext, query: string): Promise<string | null | undefined>;
  getMerchantData(
    ctx: IContext,
    merchant: { name: string; mcc?: string | null },
  ): Promise<{ logoUrl: string | null | undefined }>;
};

export type IPlaidClientFactory = {
  create(ctx: IContext): IPlaidClient;
};

export type ICallingClientType = {
  name: string;
  version: string;
};

export type ICallingClient = {
  userAgent?: {
    isNative: boolean;
    browser?: ICallingClientType;
    engine?: ICallingClientType;
    os?: ICallingClientType;
  };
};

export type IContext = {
  callerHasAdminAccess(serviceName?: string): boolean;
  config: IConfig;
  env: string;
  logger: ILogger;
  mergeParams(newParams?: IDependencies): IContext;
  /** Returns the configuration for the specified key **/
  queryConfig<T extends object = ConfigRecord>(key: NonNullable<string>): Promise<T>;
  service: string;
  user: IUser;
  accessToken?: string;
  accountID?: string;
  alias?: string;
  calledBy?: string[];
  client?: ICallingClient;
  debug?: boolean;
  dryRun?: boolean;
  forwardedFor?: string[];
  lambdaContext?: ILambdaContext;
  lambdaEventHeaders?: IRequest["headers"];
  params?: IDependencies;
  requestID?: string;
};

export type ILambdaServiceRequestClass = {
  new (
    lambdaFunctionName: string,
    httpMethod: string,
    resourcePath: string,
    ctx: IContext,
    options?: any,
  ): ILambdaServiceRequest;
  decrementRetryCount?(request: IRequest | ILambdaServiceRequest): void;
  retryToSelf?(request: IRequest, ctx: IContext): Promise<any>;
};

export type ILambdaApiRequestClass = new (
  lambdaFunctionName: string,
  httpMethod: string,
  resourcePath: string,
  ctx: IContext,
  options?: any,
) => ILambdaServiceRequest;

export type IRequestMeta = {
  calledBy?: string[];
  caller?: string;
  timeout?: number;
};

// pass to provide custom filtering
export type FilterFn<T> = (item: T) => boolean;

// very handy: https://stackoverflow.com/a/56603696/1998738
export type Constructor<T> = new (...args: any[]) => T;

export type OperationCallback = (err: Error | null) => void;
export type ResultCallback<T> = (err: Error | null, result?: T) => void;
export type BatchItemRetrieval = (data: any) => { count: number; items: any[] };

/**
 * Allows overriding to make a property optional. Helpful for factory functions where you
 * don't want to make everything optional via Partial.
 *
 * See: https://stackoverflow.com/a/61108377
 *
 * The following example will produce a variant of IContext where the "required" properties
 * `env` and `user` are made optional (`env?: string` and `user?: IUser`):
 *
 * Optional<IContext, 'env' | 'user'>
 */
export type Optional<T, K extends keyof T> = Pick<Partial<T>, K> & Omit<T, K>;

/**
 * Variant of the built-in Partial type that makes all properties optional, including nested ones.
 */
export type DeepPartial<T> =
  T extends Record<string, unknown>
    ? {
        [P in keyof T]?: DeepPartial<T[P]>;
      }
    : T;

/**
 * Type that allows forcing "at least one" of a property exists. E.g.
 *
 * type myFuncProps = { alwaysRequired: boolean } & RequireAtLeastOne<{prop1: number, prop2: string}>
 *
 * See https://learn.microsoft.com/en-us/javascript/api/@azure/keyvault-certificates/requireatleastone?view=azure-node-latest
 */
export type RequireAtLeastOne<T> = {
  [K in keyof T]-?: Required<Pick<T, K>> & Partial<Pick<T, Exclude<keyof T, K>>>;
}[keyof T];
