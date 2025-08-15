/**
 * This file exists to support tests that have not yet been fully ported to vitest.
 * Delete it as soon as all tests have been migrated.
 */
import * as _ from "lodash";
import { vi } from "vitest";

import type { EntityType, TMCName } from "@core/center-sdk";
import { FeatureTogglesV2, RoleCode, type IContext, type IDependencies } from "@core/common";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import { MongoInstance, type IDatabaseCreate, type IMongoConfig } from "@core/mongo";
import { Expect, type AllowedApiRequestTypes, type IApiRequest } from "@core/test-utils";
import { getMockContext, MockEventStoreV1, UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import {
  bookingCollection,
  bookingSourceCollection,
  groupEventCollection,
  lastSyncCollection,
  tripCollection,
} from "../schema";
import OpenAPI from "../swagger.json";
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

// We can't use a unique per-test dbName like newer setup, but it can at least be something other than `test`
/** @deprecated */
const mongoDbName = "travel-test";

/** @deprecated */
const mockConfigs = {
  mongodb: {
    privateEndpoint: "mongodb://localhost:27017",
    defaultDatabase: mongoDbName,
  } as IMongoConfig,
};

/** @deprecated */
const params: IDependencies = {
  AmadeusClient: AmadeusMock,
  LambdaServiceRequest: MockServiceRequest,
  MongoInstance: new MongoInstance(undefined, mongoDbName),
  eventStoreClient: new MockEventStoreV1("unused-in-travel-service", "orgID"),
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
  featureFlags: new MockFeatureFlagsClient({
    keys: {
      "configure-travel-automation-tolerances": automationTolerances,
      "release-spotnana-default-approver": false,
    },
  }),
};

/** @deprecated Fix any tests that still use this */
export const ctx = getMockContext({
  service: "travel-tests",
  useLogger: false,
  params,
  mockConfigs,
});
Expect.exists(ctx.params);

/** @deprecated */
const userBackup = _.cloneDeep(ctx.user);

/** @deprecated Fix any tests that still use this */
export const api = new API(ctx.params);

/** @deprecated Fix any tests that still use this */
export const callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
  UnitTestRequest.callAPI<T, Q>(api, request, ctx);

/** @deprecated Fix any tests that still use this */
export const financeManager = Users.create({
  firstName: "Manager",
  lastName: "Finance",
  roles: [RoleCode.FM],
  cards: [{ ID: "id-financemanager-card" }],
  orgID: ctx.user.orgID,
});

/** @deprecated Fix any tests that still use this */
export const spender = Users.create({
  firstName: "One",
  lastName: "Spender",
  roles: [RoleCode.SP],
  cards: [{ ID: "id-spender-card" }],
  orgID: ctx.user.orgID,
});

/** @deprecated Fix any tests that still use this */
export const rootUser = Users.create({
  firstName: "Root",
  lastName: "Center",
  roles: [RoleCode.CR],
  cards: [],
});

/** @deprecated Fix any tests that still use this and use the one in setup-unit-tests.ts */
export async function setup() {
  // Some tests modify ctx.user, so let's make sure we start clean.
  ctx.user = userBackup;

  // Set up (recreate) the MongoDB database and collection(s)
  const mongoParams: IDatabaseCreate = {
    name: mongoDbName,
    collections: [
      tripCollection,
      bookingCollection,
      bookingSourceCollection,
      groupEventCollection,
      lastSyncCollection,
    ],
  };
  await MongoInstance.dropDatabase(ctx, mongoDbName);
  await MongoInstance.createDatabase(ctx, mongoParams, true);

  // Bypass FeatureTogglesV2
  api.createUserToggles = (_orgID: string, mockCtx: IContext): Promise<void> => {
    mockCtx.user.hasToggle = () => true;
    return Promise.resolve();
  };
  vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);
  vi.spyOn(FeatureTogglesV2, "userHasToggle").mockResolvedValue(true);

  return () => {
    vi.restoreAllMocks();
  };
}

/** @deprecated Fix any tests that still use this and use the one in setup-unit-tests.ts */
export async function teardown() {
  // We could clean up all of the data (even delete the database) but we want to keep the
  // data around for debugging purposes if a test fails.

  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}

/** @deprecated Fix any tests that still use this and use the one in mock-apis.ts */
export class TravelApi {
  // eslint-disable-next-line max-params
  static async createLastSync(
    orgID: string,
    tmcName: TMCName,
    entityType: EntityType,
    queryParams?: IApiRequest["queryParams"],
    body?: any,
  ) {
    const request: any = {
      httpMethod: "POST",
      url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
      pathParams: { orgID, tmcName, entityType },
      queryParams,
      body,
    };
    return await UnitTestRequest.callAPI(api, request, ctx);
  }

  static async getLastSync(queryParams?: {
    entitytype?: string | EntityType;
    orgid?: string;
    tmcname?: string;
  }) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/lastsync",
      pathParams: {},
      queryParams,
    };

    return await UnitTestRequest.callAPI(api, request, ctx);
  }

  static async requestOrgSync(tmcName: TMCName, body: any) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/sync/org-trips/{tmcName}",
      pathParams: {
        tmcName,
      },
      body,
    };
    return await UnitTestRequest.callAPI(api, request, ctx);
  }

  static async requestTravelPoliciesSync(tmcName: TMCName, body: any) {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/sync/travel-policies/{tmcName}",
      pathParams: {
        tmcName,
      },
      body,
    };
    return await UnitTestRequest.callAPI(api, request, ctx);
  }
}
