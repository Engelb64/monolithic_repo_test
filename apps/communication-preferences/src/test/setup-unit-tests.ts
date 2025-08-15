import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { AWSUtils, FeatureTogglesV2, type IContext } from "@core/common";
import type { ConfigRecord } from "@core/common/src/classes/Config";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  type AllowedApiRequestTypes,
  type IApiCaller,
  type IApiRequest,
} from "@core/test-utils";
import { EventStoreDDL } from "@core/test-utils/src/DynamoSchemas";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import EventStore from "../store/EventStore";
import { MockServiceRequest } from "./utils";

const serviceName = "communication-preferences";

export type CommunicationPreferencesTestContext = {
  callApi: IApiCaller;
  ctx: IContext;
} & Context;

export const it = vitestIt<CommunicationPreferencesTestContext>;

export const beforeEach = vitestBeforeEach<CommunicationPreferencesTestContext>;

const dynamoHelper = new LocalDynamoDBHelper(serviceName);

export const setup = async (context: CommunicationPreferencesTestContext) => {
  const ctx = Mocks.getMockContext({
    service: serviceName,
    useLogger: true,
    params: {
      dbClient: dynamoHelper.DBClientFactory(),
      LambdaServiceRequest: MockServiceRequest,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      eventStoreClient: EventStore.createEventStore(),
      IsUnitTest: true,
    },
    mockConfigs: {
      "feature-toggles": [] as ConfigRecord,
    },
  });

  Expect.exists(ctx.params);

  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL);

  vi.spyOn(AWSUtils, "createDynamoDB").mockImplementation(() =>
    dynamoHelper.DocumentClientFactory(ctx),
  );

  vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue([]);

  const api = new API(ctx.params);

  context.ctx = ctx;
  context.callApi = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  return () => {
    vi.restoreAllMocks();
  };
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
};
