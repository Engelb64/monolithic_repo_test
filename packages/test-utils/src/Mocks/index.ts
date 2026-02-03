import {
  CIDError,
  Config,
  Context,
  loadConfig,
  RoleCode,
  UserBase as User,
  type ICallingClient,
  type IConfig,
  type IContext,
  type IDependencies,
  type ILambdaContext,
} from "@core/common";
import type { ConfigRecord } from "@core/common/src/classes/Config";
import { setContextOnParams } from "@core/common/src/classes/Context";
import { fake } from "@core/fake-data";
import { CenterLogger } from "@core/logger";

export { ComdataProxyClient, ProcessorProxyClientFactory } from "./ComdataProxyClient";
export { DynamoDB } from "./DynamoDB";
export { KeyValueStore } from "./KeyValueStore";
export { S3 } from "./S3";
export { SecretsManager } from "./SecretsManager";
export { ServiceRequest } from "./ServiceRequest";
export { MockEventStoreV1 } from "./EventStore";
export { MockHttpClient } from "./HttpClient";
export { SNS, createMockSNS } from "./SNS";
export { SQS } from "./SQS";
export { UnitTestRequest } from "./UnitTestRequest";

export const LambdaContext: ILambdaContext = {
  invokedFunctionArn: "x:y:z:MockService:185531107109",
  getRemainingTimeInMillis: () => 100000,
};

/**
 * Returns a Context object set up for use in unit tests.
 *
 * This method produces a context instance intended to be thread-safe for vitest, and
 * also includes better encapsulation of configuration overrides and IDependencies#setCtx
 * to prevent tests from breaking out of the test sandbox.
 */
export function getMockContext(options: {
  params: IDependencies;
  service: string;
  client?: ICallingClient;
  config?: IConfig;
  mockConfigs?: Record<string, ConfigRecord>;
  orgID?: string;
  /** Override process.env.TSID_ENVIRONMENT for integration tests. Be very careful with this! */
  overrideEnv?: "dev" | "stage";
  requestID?: string;
  useLogger?: boolean;
  userRoles?: RoleCode[];
  userToggles?: string[];
}): IContext {
  const {
    client,
    config,
    mockConfigs,
    orgID,
    params,
    requestID,
    service,
    userRoles,
    userToggles,
    overrideEnv,
  } = options;
  const useLogger = options.useLogger === undefined ? true : options.useLogger;

  if (params.IsUnitTest == params.IsIntegrationTest) {
    throw new Error(
      "getMockContext must be provided with one and only one of params.IsUnitTest or params.IsIntegrationTest",
    );
  }

  if (overrideEnv) {
    if (!params.IsIntegrationTest) {
      throw new Error(
        "params.overrideEnv can only be provided when params.IsIntegrationTest is set to true",
      );
    }
    process.env.TSID_ENVIRONMENT = overrideEnv;
  }
  const env = process.env.TSID_ENVIRONMENT || "dev";
  process.env.DB_ENV = env;

  const ctx: IContext = new Context(
    new User({
      // This is missing properties but good enough for tests)
      ID: "synthetic-user-id",
      orgID: orgID || fake.cid.ID(),
      loginID: "testuser@auto.domain",
      firstName: "testuser",
      lastName: "synthesized",
      emailAddress: "testuser@auto.domain",
      roles: userRoles ?? [RoleCode.SP],
      toggles: userToggles ?? [],
      cards: [],
    }),
    useLogger ? new CenterLogger("MockService", "0.0.0") : undefined,
    config || loadConfig(env),
    params,
    requestID,
    client ?? { userAgent: { isNative: false } },
  );
  if (!ctx.params) {
    throw new Error("Expected ctx.params to have been set in constructor");
  }
  ctx.service = service;

  // This is commented out because for now it's still somewhat possible to run int tests against dev.
  // if (ctx.params?.IsIntegrationTest && env != 'stage') {
  //   throw new Error("Integration tests can only run in the `stage` environment.")
  // }

  // This isn't part of Context, but is part of IContext that we want to mock.
  ctx.lambdaContext = LambdaContext;

  if (mockConfigs) {
    for (const key of Object.keys(mockConfigs)) {
      if (!mockConfigs[key]) {
        throw new CIDError(`Cannot mock an empty config: key=${key}`);
      }
      // Clean up the keys to remove any trailing .json from the old S3 days.
      let cleanKey = key;
      if (key.endsWith(".json")) {
        cleanKey = key.slice(0, -5);
        mockConfigs[cleanKey] = mockConfigs[key]!; // Not sure why typescript doesn't see the not-null check above
        delete mockConfigs[key];
      }
      // Certain invocations of test API calls will result in a new context being created through
      // MicroService#createCIDContext instead of reusing the tests' provided context object.
      // Until we standardize a way to bypass that, we still need to mock keys out here.
      Config.mockKey(ctx, cleanKey, mockConfigs[cleanKey] as object);
    }
  }

  // We probably won't need this on params, but it's also useful to let other test utilities
  // know that the ctx comes from this method and already has queryConfig defined.
  ctx.params.mockConfigs = mockConfigs;

  // Override the context's queryConfig method to bypass lookups to Config that might
  // not be mocked and risk the test breaking out of its sandbox.
  ctx.queryConfig = async <T extends object = ConfigRecord>(
    key: NonNullable<string>,
  ): Promise<T> => {
    if (!key) {
      // We don't need to be as forgiving as Config.get with blank keys. Throw an error.
      throw new CIDError("queryConfig should not be called with an empty key");
    }
    if (mockConfigs) {
      const cleanKey = key.endsWith(".json") ? key.slice(0, -5) : key;
      const mockConfig = mockConfigs[cleanKey];
      if (mockConfig) {
        return structuredClone(mockConfig) as T;
      }
    }
    // Integration tests can still support mocked configs, but for now we also need
    // them to support "live" configs in staging.
    if (ctx.params?.IsIntegrationTest) {
      return await Config.get<T>(ctx, key);
    }
    throw new Error(`No such config in ctx Mock: ${key} ; ${JSON.stringify(mockConfigs)}`);
  };

  // Ensure that the params are properly bonded to this ctx instance
  setContextOnParams(ctx);

  return ctx;
}
