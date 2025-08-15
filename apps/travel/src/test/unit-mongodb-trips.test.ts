import { afterAll, describe, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { fake } from "@core/fake-data";

import { MongoTrip } from "../MongoTrip";
import { tripCollection } from "../schema";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  mongoTrip: MongoTrip;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Mongo Trips", () => {
  const testTrip = fake.travel.trip();

  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: [tripCollection] });

    testTrip.orgID = context.ctx.user.orgID;

    context.mongoTrip = new MongoTrip(context.ctx, context.ctx.user.orgID);

    context.ctx.user = context.testUsers.financeManager;

    // And then seed our test trip
    try {
      await context.mongoTrip.createTrip(testTrip);
    } catch (err) {
      console.log(err);
      throw err;
    }

    return runAfter;
  });

  describe("Create, retrieve, and delete Trip", () => {
    it("should create a new trip", async () => {
      // Nothing to do here. This just exercises the createTrip() call in beforeEach()
    });

    it("should get trip by ID", async ({ expect, mongoTrip }) => {
      const trip = await mongoTrip.getTripByID(testTrip.ID);
      // @ts-expect-error TS18047
      expect(trip.ID).to.equal(testTrip.ID);
      // @ts-expect-error TS18047
      expect(trip.name).to.equal(testTrip.name);
    });

    it("should get trip by querying all trips", async ({ expect, mongoTrip }) => {
      const trips = await mongoTrip.getAllTrips();
      expect(trips.length).to.equal(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID).to.equal(testTrip.ID);
      // @ts-expect-error TS2532
      expect(trips[0].name).to.equal(testTrip.name);
    });

    it("should delete trip", async ({ expect, mongoTrip }) => {
      await mongoTrip.deleteTrip(testTrip.ID);
      const trip = await mongoTrip.getTripByID(testTrip.ID);
      expect(trip).to.be.null;
    });
  });

  describe("Update Trip", () => {
    it("should update trip with a new name", async ({ expect, mongoTrip }) => {
      const newName = fake.company.buzzPhrase();
      await mongoTrip.updateTrip(testTrip.ID, { $set: { name: newName } });
      const trip = await mongoTrip.getTripByID(testTrip.ID);
      // @ts-expect-error TS18047
      expect(trip.ID).to.equal(testTrip.ID);
      // @ts-expect-error TS18047
      expect(trip.name).to.equal(newName);
    });
  });

  describe("Find Trips", () => {
    it("TRAV-1154 should find trips", async ({ expect, ctx, mongoTrip }) => {
      // Delete the bootstrapped trip (we don't need it here), just in case it might throw off the tests
      await mongoTrip.deleteAllTrips();
      // Create a couple trips, but let's override the dates to ensure they don't overlap
      const trip1 = fake.travel.trip();
      const trip2 = fake.travel.trip();
      const dates: Date[] = [
        fake.date.soon({ days: fake.number.int({ min: 1, max: 30 }) }),
        fake.date.soon({ days: fake.number.int({ min: 1, max: 30 }) }),
        fake.date.soon({ days: fake.number.int({ min: 32, max: 60 }) }),
        fake.date.soon({ days: fake.number.int({ min: 32, max: 60 }) }),
      ].sort((a: any, b: any) => {
        // Dates don't sort without a custom function, but they do convert to numbers automatically
        return a - b;
      });
      trip1.orgID = ctx.user.orgID;
      // @ts-expect-error TS2532
      trip1.startDateTime = dates[0].toISOString();
      // @ts-expect-error TS2532
      trip1.endDateTime = dates[1].toISOString();
      trip2.orgID = ctx.user.orgID;
      // @ts-expect-error TS2532
      trip2.startDateTime = dates[2].toISOString();
      // @ts-expect-error TS2532
      trip2.endDateTime = dates[3].toISOString();
      await mongoTrip.createTrip(trip1);
      await mongoTrip.createTrip(trip2);

      let trips = await mongoTrip.findTrips({ userID: trip1.userID });
      expect(trips, "should find trip1 by userID").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID, "should find trip1 by userID").to.equal(trip1.ID);

      trips = await mongoTrip.findTrips({ groupEventID: trip1.groupEventID });
      expect(trips, "should find trip1 by groupEventID").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID, "should find trip1 by groupEventID").to.equal(trip1.ID);

      trips = await mongoTrip.findTrips({ startDateTime: dates[0] });
      expect(trips, "startDateTime of earliest startDate should find both trips").to.have.lengthOf(
        2,
      );

      trips = await mongoTrip.findTrips({ startDateTime: dates[2] });
      expect(trips, "startDateTime of latest startDate should find trip2").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID, "startDateTime of earliest startDate should find trip2").to.equal(
        trip2.ID,
      );

      trips = await mongoTrip.findTrips({ endDateTime: dates[1] });
      expect(trips, "endDateTime of earliest endDate should find trip1").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID, "endDateTime of earliest endDate should find trip1").to.equal(trip1.ID);

      trips = await mongoTrip.findTrips({ endDateTime: dates[3] });
      expect(trips, "endDateTime of latest endDate should find both trips").to.have.lengthOf(2);

      trips = await mongoTrip.findTrips({ startDateTime: dates[0], endDateTime: dates[1] });
      expect(trips, "earliest start and end times should find trip1").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(trips[0].ID, "earliest start and end times should find trip1").to.equal(trip1.ID);

      trips = await mongoTrip.findTrips({ startDateTime: dates[0], endDateTime: dates[3] });
      expect(trips, "full date range should find both trips").to.have.lengthOf(2);

      trips = await mongoTrip.findTrips({ startDateTime: dates[1], endDateTime: dates[2] }); // $gte and $lte should still match
      expect(trips, "inner full date range should find both trips").to.have.lengthOf(2);

      // A couple more queries with offset times to compensate for the $gte/$lte in the queries

      // @ts-expect-error TS2532
      const offsetFirstStart = new Date(dates[0].getTime() - 1);
      // @ts-expect-error TS2532
      const offsetFirstEnd = new Date(dates[1].getTime() + 1);
      // @ts-expect-error TS2532
      const offsetLastStart = new Date(dates[2].getTime() - 1);

      trips = await mongoTrip.findTrips({
        startDateTime: offsetFirstEnd,
        endDateTime: offsetFirstStart,
      });
      expect(trips, "reversed earliest start and end times should find nothing").to.have.lengthOf(
        0,
      );

      trips = await mongoTrip.findTrips({
        startDateTime: offsetLastStart,
        endDateTime: offsetFirstEnd,
      });
      expect(trips, "reversed inner full date range should find nothing").to.have.lengthOf(0);
    });
  });
});
