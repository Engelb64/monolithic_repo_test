import { vi, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { FeatureTogglesV2, S3UtilsV2 } from "@core/common";
import { fake } from "@core/fake-data";
import {
  MongoInstance,
  type ICollectionCreate,
  type IDatabaseCreate,
  type IMongoConfig,
} from "@core/mongo";
import { MockPlaidClientFactory } from "@core/plaid";
import { QueueType } from "@core/sqs";
import {
  Expect,
  FeatureFlags,
  Mocks,
  MockSQSClient,
  type AllowedApiRequestTypes,
  type BaseAPITestContext,
  type IApiRequest,
} from "@core/test-utils";

import { API } from "../api";
import type { MongoMerchant } from "../MongoMerchant";
import type { MongoMerchantRule } from "../MongoMerchantRule";
import { merchantCollection, merchantRuleCollection } from "../schema";
import swagger from "../swagger.json";
import { MerchantsApi } from "./mock-apis";

export const { UnitTestRequest, S3, SNS } = Mocks;
vi.stubEnv("CID_LOG_LEVEL", "error");

export type MerchantTestContext = BaseAPITestContext & {
  merchantsApi: MerchantsApi;
  mongoMerchant: MongoMerchant;
  mongoMerchantRule: MongoMerchantRule;
};

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<MerchantTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<MerchantTestContext>;

export async function setup(
  context: MerchantTestContext,
  options?: { withMongo?: boolean | ICollectionCreate[] },
) {
  const withMongo = options?.withMongo ?? false;

  // Use a unique mongodb database name for each test
  const mongoDbName = `merchants-test-${fake.cid.ID()}`;

  context.ctx = Mocks.getMockContext({
    service: "merchants-tests",
    useLogger: false,
    params: {
      OpenAPI: swagger,
      IsUnitTest: true,
      MongoInstance: withMongo ? new MongoInstance(undefined, mongoDbName) : undefined,
      // @ts-expect-error TS2322
      S3,
      s3UtilsV2: new S3UtilsV2(),
      PlaidClientFactory: new MockPlaidClientFactory(),
      MerchantLogoUpdateClient: new MockSQSClient({
        type: QueueType.Merchants,
        name: "merchant-logo-update",
      }),
    },
    mockConfigs: {
      mongodb: {
        privateEndpoint: "mongodb://localhost:27017",
        defaultDatabase: mongoDbName,
      } as IMongoConfig,
    },
  });
  Expect.exists(context.ctx.params);

  context.api = new API(context.ctx.params);
  context.callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(context.api, request, context.ctx);

  // Set up (recreate) the MongoDB database and collection(s)
  if (withMongo) {
    const collections =
      withMongo === true ? [merchantCollection, merchantRuleCollection] : withMongo;
    const params: IDatabaseCreate = {
      name: mongoDbName,
      collections,
    };
    await MongoInstance.createDatabase(context.ctx, params, true);
  }

  context.merchantsApi = new MerchantsApi(context.ctx, context.callAPI);

  // Both ways of setting toggles are required since some tests use the CR user
  vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue([]);
  FeatureFlags.injectFeatureFlags([], context.ctx.user);

  // Return a clean-up function
  return async () => {
    vi.restoreAllMocks();

    if (withMongo) {
      // Destroy this test's unique mongodb database
      await MongoInstance.dropDatabase(context.ctx, mongoDbName);
    }
  };
}
