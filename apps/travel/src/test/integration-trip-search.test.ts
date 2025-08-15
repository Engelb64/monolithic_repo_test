import getClient from "mongodb-atlas-api-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance, type IDatabaseCreate } from "@core/mongo";
import { Mocks } from "@core/test-utils";

import { MongoTrip } from "../MongoTrip";
import { tripCollection } from "../schema";
import OpenAPI from "../swagger.json";

const dateTime = Date.now();
const databaseName = `test-${dateTime}`;
const indexName = `test-index-${dateTime}`;

const ctx = Mocks.getMockContext({
  service: "travel-test",
  params: { IsIntegrationTest: true, OpenAPI },
});
ctx.user.orgID = fake.cid.ID();
ctx.user.ID = fake.cid.ID();

const retries = 50;
const indexBody = {
  collectionName: "Trip",
  database: databaseName,
  name: indexName,
  mappings: {
    dynamic: false,
    fields: {
      endDateTime: [
        {
          dynamic: false,
          type: "document",
        },
        {
          type: "date",
        },
      ],
      name: [
        {
          dynamic: false,
          type: "document",
        },
        {
          type: "string",
        },
        {
          type: "autocomplete",
        },
      ],
      _search: {
        fields: {
          endMonthName: [
            {
              type: "string",
            },
            {
              type: "autocomplete",
            },
          ],
          startMonthName: [
            {
              type: "string",
            },
            {
              type: "autocomplete",
            },
          ],
        },
        type: "document",
      },
      startDateTime: [
        {
          dynamic: false,
          type: "document",
        },
        {
          type: "dateFacet",
        },
      ],
      userID: [
        {
          dynamic: false,
          type: "document",
        },
        {
          type: "string",
        },
      ],
    },
  },
};

const seedTrips = async (mongo: MongoTrip, withDates: boolean) => {
  const tripNames = [
    { name: "chi", startDateTime: null, endDateTime: null },
    { name: "chicago team meeting", startDateTime: null, endDateTime: null },
    { name: "CH Meet", startDateTime: null, endDateTime: null },
    { name: "sales conference", startDateTime: null, endDateTime: null },
    { name: "sale conf", startDateTime: null, endDateTime: null },
    { name: "michigan conf", startDateTime: null, endDateTime: null },
    { name: "MI Trip", startDateTime: null, endDateTime: null },
    { name: "minnesota trip", startDateTime: null, endDateTime: null },
    { name: "MN trip", startDateTime: null, endDateTime: null },
  ];

  const tripNamesWithDates = [
    {
      name: "michigan conference",
      startDateTime: "2022-09-28T10:38:08Z",
      endDateTime: "2022-09-29T10:38:08Z",
    },
    {
      name: "chicago conference",
      startDateTime: "2022-09-28T10:38:08Z",
      endDateTime: "2022-09-28T10:38:08Z",
    },
    {
      name: "MN conference",
      startDateTime: "2022-07-28T10:38:08Z",
      endDateTime: "2022-07-29T10:38:08Z",
    },
    {
      name: "Minnesota conference",
      startDateTime: "2022-07-28T10:38:08Z",
      endDateTime: "2022-07-28T10:38:08Z",
    },
  ];

  const trips = withDates ? tripNamesWithDates : tripNames;

  await Promise.all(
    trips.map(async (trip) => {
      const testTrip = fake.travel.trip();
      testTrip.name = trip.name;
      testTrip.orgID = ctx.user.orgID;
      testTrip.userID = ctx.user.ID;
      if (trip.startDateTime && trip.endDateTime) {
        testTrip.startDateTime = trip.startDateTime;
        testTrip.endDateTime = trip.endDateTime;
      }
      await mongo.createTrip(testTrip);
    }),
  );

  const createdTrips = await mongo.findTrips({ userID: ctx.user.ID });
  expect(createdTrips.length).to.equal(trips.length);
};

describe(
  "Trip Search Integration Tests",
  {
    timeout: 300_000,
    // TODO: Skipping because trip context was deprioritized and is not currently part of the roadmap.
    //       This test fails often with timeouts trying to connect to MongoDB's APIs.
    skip: true,
  },
  () => {
    let mongo: MongoTrip;
    beforeAll(async () => {
      const params: IDatabaseCreate = {
        name: databaseName,
        collections: [tripCollection],
      };
      await MongoInstance.createDatabase(ctx, params);
      const instance = new MongoInstance(ctx, databaseName);
      // @ts-expect-error TS18048
      ctx.params.MongoInstance = instance;
      mongo = new MongoTrip(ctx, ctx.user.orgID);

      // connect to mongodb-atlas-api-client and create search index
      const mongoAPIKey = await ctx.queryConfig("mongo-atlas-search-api-key");
      const client = getClient({
        publicKey: mongoAPIKey.publicKey,
        privateKey: mongoAPIKey.privateKey,
        baseUrl: "https://cloud.mongodb.com/api/atlas/v1.0",
        projectId: "61aefc3be70a3371e3da6e2c",
      });

      const options = {
        envelope: true,
        itemsPerPage: 10,
        pretty: true,
        httpOptions: {
          timeout: 2000,
        },
      };
      // @ts-expect-error TS2532
      const envInSentenceCase = ctx.env[0].toUpperCase() + ctx.env.slice(1);
      const clusterName = envInSentenceCase + "Cluster";
      // @ts-expect-error TS2559
      const res = await client.atlasSearch.create(clusterName, indexBody, [options]);
      console.log("\nDB Cluster & index are created. Waiting for it to be ready...\n");
      let createdIndex;

      const isReady = await Utils.retryWithDelay(
        async (): Promise<boolean> => {
          // https://www.mongodb.com/docs/atlas/reference/api/fts-indexes-get-all/
          // @ts-expect-error TS2559
          createdIndex = await client.atlasSearch.get(clusterName, res.indexID, [options]);
          return createdIndex.status === "STEADY";
        },
        true,
        retries,
      );
      expect(isReady, "atlasSearch should be in steady state").to.be.true;

      expect(createdIndex.status).to.equal("STEADY");
    }, 60_000);

    afterAll(async () => {
      // Drop the database
      await MongoInstance.dropDatabase(ctx, databaseName);

      // Close mongodb connection or it won't let the unit test process exit.
      await MongoInstance.close();
    });

    describe("should search by name query", () => {
      beforeAll(async () => {
        // create new test database

        // seed trips without startDateTime and endDateTime seeded
        await seedTrips(mongo, false);
      });

      it("search should default to users 5 most recent trips", async () => {
        // Wait added to account for search index delay https://www.mongodb.com/docs/atlas/atlas-search/performance/index-performance/#eventual-consistency-and-indexing-latency
        let tripSearch = [];
        // @ts-expect-error TS2322
        const found: boolean = await Utils.retryWithDelay(
          async (): Promise<boolean> => {
            const query = { userID: ctx.user.ID };
            tripSearch = await mongo.searchTrips({ query, index: indexName });
            return tripSearch.length === 5;
          },
          true,
          retries,
        );

        expect(tripSearch.length).to.equal(5);
        expect(
          // @ts-expect-error TS2532
          tripSearch[0].endDateTime >
            // @ts-expect-error TS2532
            tripSearch[1].endDateTime >
            // @ts-expect-error TS2532
            tripSearch[2].endDateTime >
            // @ts-expect-error TS2532
            tripSearch[3].endDateTime >
            // @ts-expect-error TS2532
            tripSearch[4].endDateTime,
        );
        expect(found).to.be.true;
      });

      it("should be able to search with word-prefix match", async () => {
        const name = "conf";
        const query = { name, userID: ctx.user.ID };
        const tripSearch = await mongo.searchTrips({ query, index: indexName });
        tripSearch.sort((a, b) => a.name.localeCompare(b.name));
        expect(tripSearch.length).to.equal(3);
        expect(tripSearch[0].name).to.equal("michigan conf");
        expect(tripSearch[1].name).to.equal("sale conf");
        expect(tripSearch[2].name).to.equal("sales conference");
      });

      it("should be able to search and match on 2-character words", async () => {
        const name = "ch";
        const query = { name, userID: ctx.user.ID };
        const tripSearch = await mongo.searchTrips({ query, index: indexName });
        tripSearch.sort((a, b) => a.name.localeCompare(b.name));
        expect(tripSearch.length).to.equal(3);
        expect(tripSearch[0].name).to.equal("CH Meet");
        expect(tripSearch[1].name).to.equal("chi");
        expect(tripSearch[2].name).to.equal("chicago team meeting");
      });

      it("should be able to search and match with natural language support", async () => {
        const name = "sales conference";
        const query = { name, userID: ctx.user.ID };
        const tripSearch = await mongo.searchTrips({ query, index: indexName });
        tripSearch.sort((a, b) => a.name.localeCompare(b.name));
        expect(tripSearch.length).to.equal(2);
        expect(tripSearch[0].name).to.equal("sale conf");
        expect(tripSearch[1].name).to.equal("sales conference");
      });
    });

    describe("should search by name and month query", () => {
      beforeAll(async () => {
        await mongo.deleteAllTrips();
        await seedTrips(mongo, true);
      });

      it("should be able to search on the startMonthName and endMonthName", async () => {
        // Wait added to account for search index delay https://www.mongodb.com/docs/atlas/atlas-search/performance/index-performance/#eventual-consistency-and-indexing-latency
        const name = "conference sept";
        const query = { name, userID: ctx.user.ID };
        await Utils.wait(5000);
        // search trips and with no limit on endDateTime to focus on month names
        const tripSearch = await mongo.searchTrips({ query, index: indexName, searchLimit: 10 });
        // results with the startMonth or endMonth matching should have a higher relevance score and sort by the relevance score and endDateTime
        expect(tripSearch.length).to.equal(4);
        expect(tripSearch[0].name).to.equal("michigan conference");
        expect(tripSearch[1].name).to.equal("chicago conference");
      });

      it("should be able to search on the startMonthName and endMonthName", async () => {
        const name = "conference july";
        const query = { name, userID: ctx.user.ID };
        // search trips and with no limit on endDateTime to focus on month names
        const tripSearch = await mongo.searchTrips({ query, index: indexName, searchLimit: 10 });
        // results with the startMonth or endMonth matching should have a higher relevance score and sort by the relevance score and endDateTime
        expect(tripSearch.length).to.equal(4);
        expect(tripSearch[0].name).to.equal("MN conference");
        expect(tripSearch[1].name).to.equal("Minnesota conference");
      });
    });
  },
);
