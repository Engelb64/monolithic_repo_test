import { expect, vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import type { IContext } from "@core/common";
import { getEventStore } from "@core/dynamodb";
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
import { EventStore } from "../EventStore";
import OpenAPI from "../swagger.json";
import { getMockEvents, mockOrgID, MockServiceRequest } from "./utils";

export type GeneralLedgersTestContext = {
  callApi: IApiCaller;
  ctx: IContext;
} & Context;

export const it = vitestIt<GeneralLedgersTestContext>;

export const beforeEach = vitestBeforeEach<GeneralLedgersTestContext>;

export const setup = async (context: GeneralLedgersTestContext) => {
  const dynamoHelper = new LocalDynamoDBHelper("general-ledgers");

  const ctx = Mocks.getMockContext({
    service: "general-ledgers-tests",
    useLogger: true,
    params: {
      dbClient: dynamoHelper.DBClientFactory(),
      LambdaServiceRequest: MockServiceRequest,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      eventStore: EventStore.createEventStore(),
      IsUnitTest: true,
      OpenAPI,
    },
  });

  Expect.exists(ctx.params);

  ctx.user.orgID = mockOrgID;

  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL);

  const eventStore = getEventStore(ctx);
  const mockEvents = getMockEvents(ctx);
  expect(mockEvents.length).to.not.equal(0);

  // Using eventStore.writeEvents() here causes tests to fail, but running the single-inserts in parallel still seems to work.
  const promises: Promise<void>[] = [];
  for (const event of mockEvents) {
    promises.push(eventStore.writeEvent(event, ctx));
  }
  await Promise.all(promises);

  const events = await eventStore.getEvents(mockOrgID, ctx);
  expect(events).to.exist;
  expect(events).toHaveLength(mockEvents.length);

  const api = new API(ctx.params);

  context.ctx = ctx;
  context.callApi = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  return async () => {
    vi.restoreAllMocks();
    await dynamoHelper.Cleanup();
  };
};
