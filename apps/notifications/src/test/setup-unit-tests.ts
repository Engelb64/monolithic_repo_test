import type { DocumentClient } from "aws-sdk/clients/dynamodb";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { Utils, type IDependencies, type ILambdaServiceRequestClass } from "@core/common";
import { type LaunchDarklyClient } from "@core/feature-flags/src/server";
import {
  MongoInstance,
  type ICollectionCreate,
  type IDatabaseCreate,
  type IMongoConfig,
} from "@core/mongo";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  type AllowedApiRequestTypes,
  type BaseAPITestContext,
  type IApiRequest,
  type TRequestOptions,
} from "@core/test-utils";
import { EventStoreDDL, NotificationsDDL } from "@core/test-utils/src/DynamoSchemas";
import { getMockContext, UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import { notificationCollection } from "../schema";
import OpenAPI from "../swagger.json";

export const dynamoHelper = new LocalDynamoDBHelper("notifications");
export const tableSchemas: DocumentClient.CreateTableInput[] = [EventStoreDDL, NotificationsDDL];

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<BaseAPITestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<BaseAPITestContext>;

export async function setup(
  context: BaseAPITestContext,
  options?: {
    mockServiceRequest?: ILambdaServiceRequestClass;
    withMongo?: boolean | ICollectionCreate[];
  },
) {
  const withMongo = options?.withMongo ?? false;

  // Use a unique mongodb database name for each test
  const mongoDbName = `notifications-test-${Utils.newID()}`;

  const mockConfigs = {
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: mongoDbName,
    } as IMongoConfig,
  };

  const params: IDependencies = {
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SQS: Mocks.SQS,
    dbClient: dynamoHelper.DBClientFactory(),
    LambdaServiceRequest: options?.mockServiceRequest,
    MongoInstance: withMongo ? new MongoInstance(undefined, mongoDbName) : undefined,
    OpenAPI,
    IsUnitTest: true,
    featureFlags: {
      getFlagValue: async function () {
        return Promise.resolve(false);
      },
    } as unknown as LaunchDarklyClient,
  };

  const ctx = getMockContext({
    service: "notifications-tests",
    useLogger: false,
    params,
    mockConfigs,
  });
  Expect.exists(ctx.params);

  // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
  ctx.params.SNS = Mocks.createMockSNS(ctx);

  const api = new API(ctx.params);

  const callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(
    request: IApiRequest<Q>,
    requestOptions?: TRequestOptions,
  ) => UnitTestRequest.callAPI<T, Q>(api, request, ctx, requestOptions);

  context.ctx = ctx;
  context.api = api;
  context.callAPI = callAPI;

  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);

  if (withMongo) {
    // Set up (recreate) the MongoDB database and collection(s)
    const mongoParams: IDatabaseCreate = {
      name: mongoDbName,
      collections: withMongo === true ? [notificationCollection] : withMongo,
    };
    await MongoInstance.createDatabase(ctx, mongoParams, true);
  }

  // Return a clean-up function
  return async () => {
    vi.restoreAllMocks();
    await dynamoHelper.Cleanup();

    if (withMongo) {
      // Destroy this test's unique mongodb database
      await MongoInstance.dropDatabase(ctx, mongoDbName);
    }
  };
}

export async function teardown() {
  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}
