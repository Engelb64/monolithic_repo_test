import { afterAll, describe, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { EntityType, type ILastSyncDateTime } from "@core/center-sdk";
import { ApiResponse } from "@core/common";
import { fake } from "@core/fake-data";
import type { ILambdaErrorBody } from "@core/test-utils";

import { MongoLastSync } from "../MongoLastSync";
import { lastSyncCollection } from "../schema";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  mongo: MongoLastSync;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("LastSyncDateTime", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: [lastSyncCollection] });

    context.mongo = new MongoLastSync(context.ctx, context.ctx.user.orgID);

    context.ctx.user = context.testUsers.financeManager;

    return runAfter;
  });

  describe("MongoLastSyncDateTime API tests", () => {
    it("should handle data validation when creating a lastSync record - body", async ({
      expect,
      ctx,
      travelApi,
    }) => {
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      const response = await travelApi.createLastSync<ILambdaErrorBody>(
        ctx.user.orgID,
        tmcName,
        entityType,
        {},
        {},
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        "Invalid request. No lastSyncDateTime provided.",
      );
    });

    it("should handle data validation when creating a lastSync record - pathParams", async ({
      expect,
      travelApi,
    }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      const response = await travelApi.createLastSync<ILambdaErrorBody>(
        undefined as unknown as string,
        tmcName,
        entityType,
        {}, // queryParams
        { lastSyncDateTime }, // body
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        "Invalid request. Missing required parameter 'orgID'.",
      );
    });

    it("should create a lastSyncRecord", async ({ expect, ctx, travelApi }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      const response = await travelApi.createLastSync(
        ctx.user.orgID,
        tmcName,
        entityType,
        {}, // queryParams
        { lastSyncDateTime }, // body
      );

      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.entityType).to.equal(entityType);
      expect(response.body?.tmcName).to.equal(tmcName);
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.orgID).to.equal(ctx.user.orgID);
    });

    it("should create multiple lastSyncRecord", async ({ expect, ctx, travelApi }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const entityType = EntityType.trips;

      let response = await travelApi.createLastSync(
        ctx.user.orgID,
        tmcName,
        entityType,
        {},
        { lastSyncDateTime },
      );
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.entityType).to.equal(entityType);
      expect(response.body?.tmcName).to.equal(tmcName);
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.orgID).to.equal(ctx.user.orgID);

      const mockOrgID2 = fake.cid.ID();
      response = await travelApi.createLastSync(
        mockOrgID2,
        tmcName,
        entityType,
        {},
        { lastSyncDateTime },
      );

      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.entityType).to.equal(entityType);
      expect(response.body?.tmcName).to.equal(tmcName);
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.orgID).to.equal(mockOrgID2);

      const mockOrgID3 = fake.cid.ID();
      response = await travelApi.createLastSync(
        mockOrgID3,
        tmcName,
        entityType,
        {},
        { lastSyncDateTime },
      );

      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.entityType).to.equal(entityType);
      expect(response.body?.tmcName).to.equal(tmcName);
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.orgID).to.equal(mockOrgID3);

      let response2 = await travelApi.getLastSync({ entitytype: entityType });
      expect(response2.body).to.have.lengthOf(3);
      response2 = await travelApi.getLastSync({ orgid: mockOrgID3 });
      expect(response2.body).to.have.lengthOf(1);

      const newEntityType = EntityType.users;
      response = await travelApi.createLastSync(
        mockOrgID3,
        tmcName,
        newEntityType,
        {},
        { lastSyncDateTime },
      );

      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.entityType).to.equal(newEntityType);
      expect(response.body?.tmcName).to.equal(tmcName);
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.orgID).to.equal(mockOrgID3);

      response2 = await travelApi.getLastSync({ orgid: mockOrgID3 });
      expect(response2.body).to.have.lengthOf(2);

      response2 = await travelApi.getLastSync({ entitytype: newEntityType });
      expect(response2.body).to.have.lengthOf(1);
      expect(response2.body?.[0]?.orgID).to.equal(mockOrgID3);
    });

    it("should search all lastSyncs for tmc", async ({ expect, ctx, travelApi, callAPI }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const entityTypes = [EntityType.users, EntityType.trips];

      for (const entityType of entityTypes) {
        const response = await travelApi.createLastSync(
          ctx.user.orgID,
          tmcName,
          entityType,
          { entity: entityType }, // queryParams
          { lastSyncDateTime }, // body
        );

        expect(response.statusCode).to.equal(201);
        expect(response.body?.ID).to.not.be.null;
        expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      }

      const request = {
        httpMethod: "GET",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}",
        pathParams: { orgID: ctx.user.orgID, tmcName },
        queryParams: {},
      };
      const response = await callAPI<ILastSyncDateTime[]>(request);
      expect(response.body).to.have.lengthOf(2);
      expect(response.body?.[0]?.entityType).to.equal(entityTypes[1]);
      expect(response.body?.[1]?.entityType).to.equal(entityTypes[0]);
      expect(response.body?.[0]?.tmcName).to.equal(tmcName);
      expect(response.body?.[0]?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response.body?.[0]?.orgID).to.equal(ctx.user.orgID);
    });

    it("should search lastSync for tmc", async ({ expect, ctx, callAPI }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      const response = await callAPI<ILastSyncDateTime>({
        httpMethod: "POST",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: { lastSyncDateTime },
      });
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);

      const response2 = await callAPI<ILastSyncDateTime[]>({
        httpMethod: "GET",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}",
        pathParams: { orgID: ctx.user.orgID, tmcName },
        queryParams: { entity: entityType },
      });
      expect(response2.body).to.have.lengthOf(1);
      expect(response2.body?.[0]?.entityType).to.equal(entityType);
      expect(response2.body?.[0]?.tmcName).to.equal(tmcName);
      expect(response2.body?.[0]?.lastSyncDateTime).to.equal(lastSyncDateTime);
      expect(response2.body?.[0]?.orgID).to.equal(ctx.user.orgID);
    });

    it("shouldn't find non-existing lastSync ", async ({ expect, ctx, callAPI }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const entityType = "trips";

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: { lastSyncDateTime },
      };
      const response = await callAPI<ILastSyncDateTime>(request);
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);

      request = {
        httpMethod: "GET",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}",
        pathParams: { orgID: ctx.user.orgID, tmcName },
        queryParams: { entity: "users" },
      };
      const response2 = await callAPI<ILambdaErrorBody>(request);
      expect(response2.statusCode).to.equal(404);
      expect(response2.body?.errorMessage).to.equal(ApiResponse.notFound().body);
    });

    it("should update a lastSync", async ({ expect, ctx, callAPI }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      let response = await callAPI<ILastSyncDateTime>({
        httpMethod: "POST",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: { lastSyncDateTime },
      });
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);
      const lastSync = response.body;

      const newDate = new Date().toISOString();
      response = await callAPI<ILastSyncDateTime>({
        httpMethod: "PATCH",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: [{ op: "replace", path: "/lastSyncDateTime", value: newDate }],
      });

      expect(response.statusCode).to.equal(200);
      const updated = response.body;
      expect(updated?.ID).to.equal(lastSync!.ID);
      expect(updated?.lastSyncDateTime).to.equal(newDate);
      expect(updated?.lastSyncDateTime).to.not.equal(lastSyncDateTime);
    });

    it("should fail to update protected properties in lastSync", async ({
      expect,
      ctx,
      callAPI,
    }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const tmcName = "gant";
      const { entityType } = fake.travel.lastSyncDateTime();

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: { lastSyncDateTime },
      };
      let response = await callAPI<ILastSyncDateTime>(request);
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);

      request = {
        httpMethod: "PATCH",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: [{ op: "replace", path: "/tmcName", value: "spotnana" }],
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(400);
    });

    it("should fail to update for future date", async ({ expect, ctx, callAPI }) => {
      const lastSyncDateTime = fake.date.past({ years: 1 }).toISOString();
      const { tmcName } = fake.travel.lastSyncDateTime();
      const { entityType } = fake.travel.lastSyncDateTime();

      let response = await callAPI<ILastSyncDateTime>({
        httpMethod: "POST",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: { lastSyncDateTime },
      });
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.lastSyncDateTime).to.equal(lastSyncDateTime);

      const newDate = fake.date.future().toISOString();
      response = await callAPI<ILastSyncDateTime>({
        httpMethod: "PATCH",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
        pathParams: { orgID: ctx.user.orgID, tmcName, entityType },
        queryParams: {},
        body: [{ op: "replace", path: "/lastSyncDateTime", value: newDate }],
      });

      expect(response.statusCode).to.equal(400);

      const response2 = await callAPI<ILastSyncDateTime[]>({
        httpMethod: "GET",
        url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}",
        pathParams: { orgID: ctx.user.orgID, tmcName },
        queryParams: { entity: entityType },
      });
      expect(response2.body?.[0]?.lastSyncDateTime).to.equal(lastSyncDateTime);
    });
  });
});
