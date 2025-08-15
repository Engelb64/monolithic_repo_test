import { vi, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import {
  FeatureTogglesV2,
  RoleCode,
  Utils,
  type IContext,
  type IDependencies,
  type IUser,
} from "@core/common";
import * as dynamodb from "@core/dynamodb";
import { fake } from "@core/fake-data";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import {
  MongoInstance,
  type ICollectionCreate,
  type IDatabaseCreate,
  type IMongoConfig,
} from "@core/mongo";
import {
  Expect,
  type AllowedApiRequestTypes,
  type BaseAPITestContext,
  type IApiRequest,
} from "@core/test-utils";
import { getMockContext, MockEventStoreV1, UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import { EventStore } from "../EventStore";
import { bookingCollection, bookingSourceCollection, lastSyncCollection } from "../schema";
import OpenAPI from "../swagger.json";
import { BookingsApi, TravelApi, TravelerApi } from "./mock-apis";
import { automationTolerances } from "./mocks";
import {
  AmadeusMock,
  ExpenseSQSClient,
  MockServiceRequest,
  TasksSQSClient,
  TMCOrgTravelPoliciesSyncClient,
  TMCOrgTravelPoliciesSyncDLQClient,
  TMCOrgTripSyncClient,
  TMCOrgTripSyncDLQClient,
  TMCReceiptSQSClient,
  TMCTripDetailsSyncClient,
  TMCTripDetailsSyncDLQClient,
  TMCUserDLQSQS,
  TMCUserDLQSQSClient,
  Users,
} from "./utils";

vi.stubEnv("CID_LOG_LEVEL", "error");

/** MCC for travel agents/aggregators */
export const AGGREGATOR_MCC = "4722";

export type TravelTestContext = BaseAPITestContext & {
  bookingsApi: BookingsApi;
  testUsers: {
    // cr: IUser;
    expenseApprover: IUser;
    expenseDelegate: IUser;
    financeManager: IUser;
    spender: IUser;
    travelArranger: IUser;
    travelManager: IUser;
  };
  travelApi: TravelApi;
  travelerApi: TravelerApi;
};

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<TravelTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<TravelTestContext>;

export async function setup(
  context: TravelTestContext,
  options?: { withMongo?: boolean | ICollectionCreate[] },
) {
  const withMongo = options?.withMongo ?? false;

  // Use a unique mongodb database name for each test
  const mongoDbName = `travel-test-${Utils.newID()}`;

  const mockConfigs = {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: mongoDbName,
    } as IMongoConfig,
  };

  vi.spyOn(dynamodb, "EventStoreV1").mockImplementation(
    (...params) => new MockEventStoreV1(...params),
  );

  const params: IDependencies = {
    AmadeusClient: AmadeusMock,
    LambdaServiceRequest: MockServiceRequest,
    MongoInstance: withMongo ? new MongoInstance(undefined, mongoDbName) : undefined,
    eventStoreClient: EventStore.createEventStore(),
    featureFlags: new MockFeatureFlagsClient({
      keys: {
        "configure-travel-automation-tolerances": automationTolerances,
        "release-spotnana-default-approver": false,
      },
    }),
    IsUnitTest: true,
    TMCTripDetailsSyncClient,
    TMCTripDetailsSyncDLQClient,
    TMCOrgTripSyncClient,
    TMCOrgTripSyncDLQClient,
    TMCUserDLQSQSClient,
    TMCOrgTravelPoliciesSyncClient,
    TMCOrgTravelPoliciesSyncDLQClient,
    TasksSQSClient,
    TMCUserDLQSQS,
    ExpenseSQSClient,
    TMCReceiptSQSClient,
    OpenAPI,
  };

  const ctx = getMockContext({
    service: "travel-tests",
    useLogger: false,
    params,
    mockConfigs,
  });
  Expect.exists(ctx.params);

  const api = new API(ctx.params);

  // Bypass FeatureTogglesV2
  api.createUserToggles = (_orgID: string, mockCtx: IContext): Promise<void> => {
    mockCtx.user.hasToggle = () => true;
    return Promise.resolve();
  };
  vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);
  vi.spyOn(FeatureTogglesV2, "userHasToggle").mockResolvedValue(true);

  ctx.user.hasToggle = () => true;
  vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue(["tmc.receipt.spotnana"]);
  vi.spyOn(FeatureTogglesV2, "getForUser").mockResolvedValue([]);

  const callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  context.travelApi = new TravelApi(callAPI);
  context.bookingsApi = new BookingsApi(callAPI);
  context.travelerApi = new TravelerApi(callAPI);

  context.ctx = ctx;
  context.api = api;
  context.callAPI = callAPI;

  const spenderUserID = fake.cid.ID();
  context.testUsers = {
    // Currently unused. Left here for future reference.
    // cr: Users.create({ lastName: "Root", firstName: "Center", roles: [RoleCode.CR], cards: [] }),
    financeManager: Users.create({
      lastName: "Manager",
      firstName: "Finance",
      roles: [RoleCode.FM],
      cards: [{ ID: "id-financemanager-card" }],
      orgID: ctx.user.orgID,
    }),
    travelManager: Users.create({
      lastName: "Manager",
      firstName: "Travel",
      roles: [RoleCode.TM],
      cards: [{ ID: "id-travelmanager-card" }],
      orgID: ctx.user.orgID,
    }),
    expenseApprover: Users.create({
      lastName: "Expense",
      firstName: "Approver",
      roles: [RoleCode.EA],
      cards: [{ ID: "id-expenseapprover-card" }],
      orgID: ctx.user.orgID,
    }),
    expenseDelegate: Users.create({
      lastName: "Expense",
      firstName: "Delegate",
      roles: [RoleCode.expenseDelegate],
      cards: [{ ID: "id-expensedelegate-card" }],
      orgID: ctx.user.orgID,
    }),
    spender: Users.create({
      lastName: "One",
      firstName: "Spender",
      roles: [RoleCode.SP],
      cards: [{ ID: "id-spender-card" }],
      ID: spenderUserID,
      orgID: ctx.user.orgID,
    }),
    travelArranger: Users.create(
      {
        lastName: "Arranger",
        firstName: "Travel",
        roles: [RoleCode.travelArranger],
        cards: [{ ID: "id-travelarranger-card" }],
        orgID: ctx.user.orgID,
      },
      [spenderUserID],
    ),
  };

  if (withMongo) {
    // Set up (recreate) the MongoDB database and collection(s)
    const mongoParams: IDatabaseCreate = {
      name: mongoDbName,
      collections:
        withMongo === true
          ? [bookingCollection, bookingSourceCollection, lastSyncCollection]
          : withMongo,
    };
    await MongoInstance.createDatabase(ctx, mongoParams, true);
  }

  // Return a clean-up function
  return async () => {
    vi.restoreAllMocks();

    if (withMongo) {
      // Destroy this test's unique mongodb database
      await MongoInstance.dropDatabase(ctx, mongoDbName);
    }
  };
}

export async function teardown() {
  // We could clean up all of the data (even delete the database) but we want to keep the
  // data around for debugging purposes if a test fails.

  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}
