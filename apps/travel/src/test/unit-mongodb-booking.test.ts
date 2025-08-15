import * as _ from "lodash";
import {
  afterAll,
  describe,
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type ExpectStatic,
} from "vitest";

import {
  BookingDataSource,
  BookingType,
  EntityType,
  TMCName,
  type IExpenseSummary,
} from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { fake } from "@core/fake-data";
import { toDate } from "@core/mongo";
import type { ITravelTaskSQSMsg } from "@core/sqs";
import { SpotnanaPnrHandler } from "@core/tmcs";

import { Booking } from "../Booking";
import { BookingProjector } from "../BookingProjector";
import { Level2BookingSource, SpotnanaBookingSource } from "../bookingSource";
import { MANAGED_BOOKING_SOURCES, MongoBooking, type IFindBookingsParams } from "../MongoBooking";
import { MongoBookingSource, type IFindBookingSourcesParams } from "../MongoBookingSource";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";
import {
  basicAirfareLevel2Data,
  basicVehicleRentalLevel2Data,
  sampleTripDetailsSyncSQSMsg,
} from "./mocks";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import { TasksSQSClient } from "./utils";

type LocalTestContext = {
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

async function insertLevel2Booking({
  orgID,
  level2Data,
  bookingType,
  expect,
  ctx,
  mongo,
  mongoSource,
}: {
  bookingType: BookingType;
  ctx: IContext;
  expect: ExpectStatic;
  level2Data: IExpenseSummary;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
  orgID: string;
}): Promise<[Level2BookingSource, Booking<BookingType>]> {
  const createdBookingType = await Level2BookingSource.getBookingType({
    ctx,
    expenseSummary: level2Data,
  });
  expect(createdBookingType).to.equal(bookingType);
  let source = Level2BookingSource.create({
    type: bookingType,
    orgID,
    expenseID: level2Data.ID,
    spenderUserID: level2Data.userID,
    userID: undefined,
  });
  await source.mergeLevel2Data({ ctx, expenseSummary: level2Data });
  const sourceJson = await mongoSource.upsertBookingSource(source);
  source = new Level2BookingSource(sourceJson);

  // Create a new booking and attach the source
  let booking = Booking.createFromSource(source);

  booking = await mongo.createBooking(booking);

  expect(booking.sourceIDs).to.have.lengthOf(1);

  return [source, booking];
}

async function createSpotnanaBookingSource({
  bookingOrgID,
  externalOrgID,
  bookingTypeRequest,
  expect,
  ctx,
  mongoSource,
}: {
  bookingOrgID: string;
  bookingTypeRequest: BookingType;
  ctx: IContext;
  expect: ExpectStatic;
  externalOrgID: string;
  mongoSource: MongoBookingSource;
}): Promise<SpotnanaBookingSource> {
  const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
    bookingOrgID,
    externalOrgID,
    bookingTypeRequest,
    {},
  );
  const bookingType = SpotnanaBookingSource.getBookingType(ctx, tripDetailsMsg);
  expect(bookingType).to.equal(bookingType);
  let source = SpotnanaBookingSource.create({ type: bookingTypeRequest, orgID: ctx.user.orgID });
  await source.mergeSpotnanaData(ctx, tripDetailsMsg);
  source = new SpotnanaBookingSource(await mongoSource.upsertBookingSource(source));
  return source;
}

async function insertSpotnanaBooking({
  bookingOrgID,
  externalOrgID,
  bookingType,
  expect,
  ctx,
  mongo,
  mongoSource,
}: {
  bookingOrgID: string;
  bookingType: BookingType;
  ctx: IContext;
  expect: ExpectStatic;
  externalOrgID: string;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
}): Promise<[SpotnanaBookingSource, Booking<BookingType>]> {
  const source = await createSpotnanaBookingSource({
    bookingOrgID,
    externalOrgID,
    bookingTypeRequest: bookingType,
    expect,
    ctx,
    mongoSource,
  });
  let booking = Booking.createFromSource(source);

  booking = await mongo.createBooking(booking);

  expect(booking.sourceIDs).to.have.lengthOf(1);

  return [source, booking];
}

describe("Mongo Booking", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    return runAfter;
  });

  afterAll(teardown);

  let testAirfareBooking: Booking;
  let testVehicleRentalBooking: Booking;
  let level2Source: Level2BookingSource;
  let testSpotnanaAirfareBooking: Booking;
  let testSpotnanaVehicleRentalBooking: Booking;
  let spotnanaSource: SpotnanaBookingSource;

  describe("new booking - level2data airfare", () => {
    beforeEach(async ({ expect, ctx, mongo, mongoSource }) => {
      const { orgID } = ctx.user;
      // eslint-disable-next-line no-useless-catch
      try {
        // Start each test with a clean database
        await mongo.deleteAllBookings();
        await mongoSource.deleteAllBookingSources();

        // Insert a new level2 source
        const [src, bking] = await insertLevel2Booking({
          orgID,
          level2Data: basicAirfareLevel2Data,
          bookingType: BookingType.airfare,
          expect,
          ctx,
          mongo,
          mongoSource,
        });

        level2Source = src;
        testAirfareBooking = bking;
        // Project and save the updated booking
        const projectedBooking = await BookingProjector.project(testAirfareBooking, mongoSource);
        testAirfareBooking = await mongo.upsertBooking(testAirfareBooking);
        expect(projectedBooking).to.exist;
        // insert a new spotnana booking
        const [source, booking] = await insertSpotnanaBooking({
          bookingOrgID: orgID,
          externalOrgID: "externalOrgID",
          bookingType: BookingType.airfare,
          expect,
          ctx,
          mongo,
          mongoSource,
        });
        spotnanaSource = source;
        testSpotnanaAirfareBooking = booking;
      } catch (err) {
        // This block exists so you can set a break point for debugging
        // e.g. mongodb validation errors.
        throw err;
      }
    });

    it("should create airfare booking", async ({ expect, mongo }) => {
      const booking = await mongo.getBookingByID(testAirfareBooking.ID);
      expect(booking).to.exist;
      expect(booking?.ID).to.equal(testAirfareBooking.ID);
    });

    it("should find airfare booking and source when source query matches previously created booking", async ({
      expect,
      mongo,
      mongoSource,
    }) => {
      // @ts-expect-error TS18048
      const [{ ticketNumber }] = level2Source.level2.level2Data.airfare;
      // @ts-expect-error TS18048
      const dollarAmount = level2Source.level2.amountDue;
      // @ts-expect-error TS18048
      const [{ travelDate }] = level2Source.level2.level2Data.airfare[0].flightLegs;
      // @ts-expect-error TS18048
      const lastFour = level2Source.level2.last4;
      const query: IFindBookingSourcesParams = {
        // ticketNumber,
        // dollarAmount,
        // travelDate,
        // @ts-expect-error TS18048
        spenderUserID: level2Source.level2.userID,
        // lastFour,
      };
      const sources = await mongoSource.findBookingSources(query);
      expect(sources).to.have.lengthOf(1);

      // @ts-expect-error TS2532
      expect(sources[0].level2.amountDue).to.equal(dollarAmount);
      // @ts-expect-error TS2532
      expect(sources[0].level2.last4).to.equal(lastFour);

      const bookings = await mongo.getBookingsBySourceIDs(sources.map((s) => s.ID));
      expect(bookings).to.have.lengthOf(1);
      const [booking] = bookings;

      // @ts-expect-error TS18048
      expect(booking.airfare[0].ticketNumber).to.equal(ticketNumber.slice(0, -1));
      // @ts-expect-error TS18048
      expect(booking.airfare[0].flightLegs[0].departureDate).to.equal(travelDate);
      // @ts-expect-error TS18048
      expect(booking.spenderUserID).to.equal(level2Source.level2.userID);
    });

    it("should find airfare booking when query matches previously created booking", async ({
      expect,
      mongo,
    }) => {
      // @ts-expect-error TS18048
      const [{ travelDate }] = level2Source.level2.level2Data.airfare[0].flightLegs;
      const query: IFindBookingsParams = {
        expenseID: level2Source.expenseID,
        type: BookingType.airfare,
        // @ts-expect-error TS18048
        spenderUserID: level2Source.level2.userID,
        // @ts-expect-error TS2322
        travelerUserID: null, // we don't yet assign traveler userID, so it should be null
        tmcName: "level2", // The API restricts us to "spotnana" but this will work fine to test the raw query
        // @ts-expect-error TS18048
        airfare: { airline: level2Source.level2.level2Data.airfare[0].issuingCarrier },
        // @ts-expect-error TS2322
        startDate: toDate(Time.parseDateTime(`${travelDate}T00:00:00`, null, true).toISO()),
        // @ts-expect-error TS2322
        endDate: toDate(Time.parseDateTime(`${travelDate}T23:59:59`, null, true).toISO()),
      };
      let bookings = await mongo.findBookings(query);
      expect(bookings).to.have.lengthOf(1);
      const [booking] = bookings;

      // @ts-expect-error TS18048
      expect(booking.expenseID).to.equal(level2Source.level2.ID);
      // @ts-expect-error TS18048
      expect(booking.airfare[0].flightLegs[0].departureDate).to.equal(travelDate);
      // @ts-expect-error TS18048
      expect(booking.spenderUserID).to.equal(level2Source.level2.userID);
      // @ts-expect-error TS18048
      expect(booking.userID, "we don't yet assign traveler userID, so it should be null").to.be
        .null;

      // Run a few more queries to ensure we match on other parameters, too.
      let query2: IFindBookingsParams = {
        withExpense: true,
        // @ts-expect-error TS18048
        spenderUserID: level2Source.level2.userID,
      };
      bookings = await mongo.findBookings(query2);
      expect(bookings).to.have.lengthOf(1);
      expect(bookings[0]).to.deep.equal(booking);
      // @ts-expect-error TS2322
      query2.startDate = toDate(
        // @ts-expect-error TS2322
        Time.parseDateTime(`${travelDate}T00:00:00`, null, true).plus({ years: 1 }).toISO(),
      );
      bookings = await mongo.findBookings(query2);
      expect(bookings, "out-of-range date means no match").to.have.lengthOf(0);

      query2 = {
        withoutExpense: true,
        // @ts-expect-error TS18048
        spenderUserID: level2Source.level2.userID,
      };
      bookings = await mongo.findBookings(query2);
      expect(bookings).to.have.lengthOf(0);
    });

    it("should be able to merge a booking if none of booking sources we are taking are locked", async ({
      expect,
      mongo,
    }) => {
      expect(testSpotnanaAirfareBooking.sourceIDs[0]).not.to.be.equal(true);
      const { booking, changed } = await mongo.mergeBookings({
        into: testAirfareBooking,
        from: testSpotnanaAirfareBooking,
        takeSources: MANAGED_BOOKING_SOURCES,
      });
      expect(changed).to.be.equal(true);
      expect(booking.sourceIDs).to.have.lengthOf(2);
    });

    it("should update booking in database, and delete merged booking if it has no more sources", async ({
      expect,
      mongo,
    }) => {
      const upsertSpy = vi.spyOn(mongo, "upsertBooking");
      let spotBooking = await mongo.getBookingByID(testSpotnanaAirfareBooking.ID);
      expect(spotBooking).to.exist;
      expect(testSpotnanaAirfareBooking.sourceIDs[0]).not.to.be.equal(true);
      const { booking, changed } = await mongo.mergeBookings({
        into: testAirfareBooking,
        from: testSpotnanaAirfareBooking,
        takeSources: MANAGED_BOOKING_SOURCES,
      });
      expect(changed).to.be.equal(true);
      expect(upsertSpy).toHaveBeenCalledOnce();
      expect(upsertSpy.mock.calls?.[0]?.[0]).to.equal(booking);
      spotBooking = await mongo.getBookingByID(testSpotnanaAirfareBooking.ID);
      expect(spotBooking).not.to.exist;
      expect(await mongo.getBookingByID(testAirfareBooking.ID)).to.exist;
    });

    // Trying to replace a locked source
    it("should not replace locked sources", async ({ expect, ctx, mongo, mongoSource }) => {
      const { orgID } = ctx.user;
      const locked = true;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.airfare,
        expect,
        ctx,
        mongoSource,
      });
      testAirfareBooking = await mongo.attachSource(testAirfareBooking, spotSrc2, locked);
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testAirfareBooking,
          from: testSpotnanaAirfareBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
        });
        testAirfareBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).to.exist;
      // should still only have two sources
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      // should not have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testAirfareBooking.sourceIDs[1].sourceID.ID).not.to.equal(spotnanaSource.ID);
      // should have it's previous spotnana booking
      // @ts-expect-error TS2532
      expect(testAirfareBooking.sourceIDs[1].sourceID.ID).to.equal(spotSrc2.ID);
    });

    it("should be able to overwrite exisiting sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const locked = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.airfare,
        expect,
        ctx,
        mongoSource,
      });
      testAirfareBooking = await mongo.attachSource(testAirfareBooking, spotSrc2, locked);
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testAirfareBooking,
          from: testSpotnanaAirfareBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
        });
        testAirfareBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).not.to.exist;
      // should still only have two sources
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      // should have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testAirfareBooking.sourceIDs[1].sourceID.ID, "new spotnanaSource.ID matches").to.equal(
        spotnanaSource.ID,
      );
      // shouldn't have it's previous spotnana booking
      expect(
        // @ts-expect-error TS2532
        testAirfareBooking.sourceIDs[1].sourceID.ID,
        "old spotnanaSource.ID does not match",
      ).not.to.equal(spotSrc2.ID);
    });

    it("should be able to request not to overwrite existing sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const locked = false;
      const overwrite = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.airfare,
        expect,
        ctx,
        mongoSource,
      });
      testAirfareBooking = await mongo.attachSource(testAirfareBooking, spotSrc2, locked);
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testAirfareBooking,
          from: testSpotnanaAirfareBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
          overwriteSource: overwrite,
        });
        testAirfareBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).to.exist;
      // should still only have two sources
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      // shouldn't have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testAirfareBooking.sourceIDs[1].sourceID.ID).not.to.equal(spotnanaSource.ID);
      // should have it's previous spotnana booking
      // @ts-expect-error TS2532
      expect(testAirfareBooking.sourceIDs[1].sourceID.ID).to.equal(spotSrc2.ID);
    });

    // Taking only spotnana source off of a booking (stoped by UI, but not code)
    it("should not delete merged booking if it has addtional sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const locked = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.airfare,
        expect,
        ctx,
        mongoSource,
      });
      testAirfareBooking = await mongo.attachSource(testAirfareBooking, spotSrc2, locked);
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(2);
      expect(testSpotnanaAirfareBooking.sourceIDs).to.have.lengthOf(1);
      const { booking, changed } = await mongo.mergeBookings({
        into: testSpotnanaAirfareBooking,
        from: testAirfareBooking,
        takeSources: MANAGED_BOOKING_SOURCES,
      });
      expect(changed).to.equal(true);
      // spotnana booking was replaced
      expect(booking.sourceIDs).to.have.lengthOf(1);
      // @ts-expect-error TS2322
      testAirfareBooking = await mongo.getBookingByID(testAirfareBooking.ID);
      expect(testAirfareBooking).to.exist;
      // spotnana booking was removed
      expect(testAirfareBooking.sourceIDs).to.have.lengthOf(1);
    });

    describe("booking tasks", () => {
      it("should find bookingIDs for this org", async ({ expect, mongo }) => {
        let bookingIDs = await mongo.getBookingIDs();
        expect(bookingIDs).to.have.lengthOf(2);
        expect(bookingIDs).to.contain(testAirfareBooking.ID);
        expect(bookingIDs).to.contain(testSpotnanaAirfareBooking.ID);

        const [startDate, _ignore, _ignore2, endDate] = [
          Time.parseDate(testAirfareBooking.createdDateTime),
          Time.parseDate(testAirfareBooking.updatedDateTime),
          Time.parseDate(testSpotnanaAirfareBooking.createdDateTime),
          Time.parseDate(testSpotnanaAirfareBooking.updatedDateTime),
        ].sort();

        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(startDate.toJSDate(), endDate.toJSDate());
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with date range still finds all bookings",
        );

        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(startDate.toJSDate(), endDate.toJSDate(), null);
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with date range and type null still finds all bookings",
        );

        bookingIDs = await mongo.getBookingIDs(
          // @ts-expect-error TS18049
          startDate.toJSDate(),
          // @ts-expect-error TS18049
          endDate.toJSDate(),
          BookingType.airfare,
        );
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with date range and type airfare still finds all bookings",
        );

        bookingIDs = await mongo.getBookingIDs(null, null, BookingType.airfare);
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with date range null and type airfare still finds all bookings",
        );

        bookingIDs = await mongo.getBookingIDs(null, null, BookingType.hotel);
        expect(bookingIDs).to.have.lengthOf(
          0,
          "searching with date range null and type hotel finds no bookings",
        );

        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(startDate.minus({ hours: 1 }).toJSDate());
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with early start date still finds all bookings",
        );
        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(null, endDate.plus({ hours: 1 }).toJSDate());
        expect(bookingIDs).to.have.lengthOf(
          2,
          "searching with late end date still finds all bookings",
        );

        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(null, startDate.minus({ hours: 1 }).toJSDate());
        expect(bookingIDs).to.have.lengthOf(
          0,
          "searching with too-early end date finds no bookings",
        );

        // @ts-expect-error TS18049
        bookingIDs = await mongo.getBookingIDs(endDate.plus({ hours: 1 }).toJSDate());
        expect(bookingIDs).to.have.lengthOf(
          0,
          "searching with too-late start date finds no bookings",
        );
      });

      it("should enqueue individual projection tasks for orgID:ALL projection task", async ({
        expect,
        ctx,
        api,
      }) => {
        const { orgID } = ctx.user;
        const orgTask: ITravelTaskSQSMsg = { projectBookings: { [orgID]: "ALL" } };

        const result = await TasksSQSClient.sendToLambda(api, orgTask);
        expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");
        expect(TasksSQSClient.queuedRecords).to.have.lengthOf(
          1,
          "queue contains all bookings for orgID",
        );
        // @ts-expect-error TS2532
        const task = JSON.parse(TasksSQSClient.queuedRecords[0].body);
        expect(task.body.projectBookings[orgID]).to.have.lengthOf(
          2,
          "task has two bookingID values",
        );

        const expectedBookingIDs = [testAirfareBooking.ID, testSpotnanaAirfareBooking.ID];
        expect(expectedBookingIDs).to.contain(task.body.projectBookings[orgID][0]);
        expect(expectedBookingIDs).to.contain(task.body.projectBookings[orgID][1]);
      });

      it("should re-project booking via projectBookings task", async ({
        expect,
        ctx,
        mongo,
        api,
      }) => {
        const { orgID } = ctx.user;
        // First, let's wipe out the projected fields from one of our test bookings
        // testAirfareBooking.ID
        await mongo.updateBooking(testAirfareBooking.ID, { $set: { airfare: null } });
        let booking = await mongo.getBookingByID(testAirfareBooking.ID);
        expect(booking).to.exist;
        // @ts-expect-error TS18047
        expect(booking.ID).to.equal(testAirfareBooking.ID);
        // @ts-expect-error TS18047
        expect(booking.airfare).to.equal(null);

        // Now we can ask it to be re-projected
        const task: ITravelTaskSQSMsg = { projectBookings: { [orgID]: [testAirfareBooking.ID] } };
        const result = await TasksSQSClient.sendToLambda(api, task);
        expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");

        booking = await mongo.getBookingByID(testAirfareBooking.ID);
        expect(booking).to.exist;
        // @ts-expect-error TS18047
        expect(booking.ID).to.equal(testAirfareBooking.ID);
        // @ts-expect-error TS18047
        expect(booking.airfare).to.have.lengthOf(
          1,
          "booking should be re-projected and have airfare data",
        );
      });
    });
  });

  describe("level2data vehicleRental", () => {
    beforeEach(async ({ expect, ctx, mongo, mongoSource }) => {
      const { orgID } = ctx.user;
      // eslint-disable-next-line no-useless-catch
      try {
        // Start each test with a clean database
        await mongo.deleteAllBookings();
        await mongoSource.deleteAllBookingSources();

        // Insert a new level2 source
        const [src, bking] = await insertLevel2Booking({
          orgID,
          level2Data: basicVehicleRentalLevel2Data,
          bookingType: BookingType.vehicleRental,
          expect,
          ctx,
          mongo,
          mongoSource,
        });
        level2Source = src;
        testVehicleRentalBooking = bking;
        // Project and save the updated booking
        const projectedBooking = await BookingProjector.project(
          testVehicleRentalBooking,
          mongoSource,
        );

        testVehicleRentalBooking = await mongo.upsertBooking(testVehicleRentalBooking);

        expect(projectedBooking).to.exist;

        // insert a new spotnana booking
        const [source, booking] = await insertSpotnanaBooking({
          bookingOrgID: orgID,
          externalOrgID: "externalOrgID",
          bookingType: BookingType.vehicleRental,
          expect,
          ctx,
          mongo,
          mongoSource,
        });
        spotnanaSource = source;
        testSpotnanaVehicleRentalBooking = booking;
      } catch (err) {
        // This block exists so you can set a break point for debugging
        // e.g. mongodb validation errors.
        throw err;
      }
    });

    it("should create VehicleRental booking", async ({ expect, mongo }) => {
      const booking = await mongo.getBookingByID(testVehicleRentalBooking.ID);
      expect(booking).to.exist;
      // @ts-expect-error TS18047
      expect(booking.ID).to.equal(testVehicleRentalBooking.ID);
    });

    it("should find VehicleRental booking and source when source query matches previously created booking", async ({
      expect,
      mongo,
      mongoSource,
    }) => {
      const query: IFindBookingSourcesParams = {
        sourceName: BookingDataSource.level2,
        spenderUserID: level2Source.userID,
      };
      const sources = await mongoSource.findBookingSources(query);
      expect(sources).to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(sources[0].level2.amountDue).to.equal(level2Source.level2.amountDue);
      // @ts-expect-error TS2532
      expect(sources[0].level2.last4).to.equal(level2Source.level2.last4);

      const bookings = await mongo.getBookingsBySourceIDs(sources.map((s) => s.ID));
      expect(bookings).to.have.lengthOf(1);
      const [booking] = bookings;
      // @ts-expect-error TS18048
      expect(booking.vehicleRental[0].rentalAgreementNumber).to.equal(
        // @ts-expect-error TS18048
        level2Source.level2.level2Data.rental[0].rentalAgreementNumber,
      );
      // @ts-expect-error TS18048
      expect(booking.spenderUserID).to.equal(level2Source.level2.userID);
    });

    it("should find car rental booking when query matches previously created booking", async ({
      expect,
      mongo,
    }) => {
      // @ts-expect-error TS18048
      const [{ checkoutDate }] = level2Source.level2.level2Data.rental;
      // @ts-expect-error TS18048
      const [{ returnDate }] = level2Source.level2.level2Data.rental;
      const query: IFindBookingsParams = {
        expenseID: level2Source.expenseID,
        type: BookingType.vehicleRental,
        // @ts-expect-error TS18048
        spenderUserID: level2Source.level2.userID,
        // @ts-expect-error TS2322
        travelerUserID: null, // we don't yet assign traveler userID, so it should be null
        // @ts-expect-error TS2322
        startDate: toDate(Time.parseDateTime(`${checkoutDate}T00:00:00`, null, true).toISO()),
        // @ts-expect-error TS2322
        endDate: toDate(Time.parseDateTime(`${returnDate}T23:59:59`, null, true).toISO()),
      };
      const bookings = await mongo.findBookings(query);
      expect(bookings).to.have.lengthOf(1);
      const [booking] = bookings;

      // @ts-expect-error TS18048
      expect(booking.expenseID).to.equal(level2Source.level2.ID);
      // @ts-expect-error TS18048
      expect(booking.spenderUserID).to.equal(level2Source.level2.userID);
      // @ts-expect-error TS18048
      expect(booking.userID, "we don't yet assign traveler userID, so it should be null").to.be
        .null;
    });

    it("should be able to merge a booking if none of booking sources we are taking are locked", async ({
      expect,
      mongo,
    }) => {
      expect(testSpotnanaVehicleRentalBooking.sourceIDs[0]).not.to.be.equal(true);
      const { booking, changed } = await mongo.mergeBookings({
        into: testVehicleRentalBooking,
        from: testSpotnanaVehicleRentalBooking,
        takeSources: MANAGED_BOOKING_SOURCES,
      });
      expect(changed).to.be.equal(true);
      expect(booking.sourceIDs).to.have.lengthOf(2);
    });

    it("should not replace locked sources", async ({ expect, ctx, mongo, mongoSource }) => {
      const { orgID } = ctx.user;
      const locked = true;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.vehicleRental,
        expect,
        ctx,
        mongoSource,
      });

      testVehicleRentalBooking = await mongo.attachSource(
        testVehicleRentalBooking,
        spotSrc2,
        locked,
      );
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testVehicleRentalBooking,
          from: testSpotnanaVehicleRentalBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
        });
        testVehicleRentalBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).to.exist;
      // should still only have two sources
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      // should not have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).not.to.equal(spotnanaSource.ID);
      // should have it's previous spotnana booking
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).to.equal(spotSrc2.ID);
    });

    it("should be able to overwrite exisiting sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const locked = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.vehicleRental,
        expect,
        ctx,
        mongoSource,
      });
      testVehicleRentalBooking = await mongo.attachSource(
        testVehicleRentalBooking,
        spotSrc2,
        locked,
      );
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testVehicleRentalBooking,
          from: testSpotnanaVehicleRentalBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
        });
        testVehicleRentalBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).not.to.exist;
      // should still only have two sources
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      // should have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).to.equal(spotnanaSource.ID);
      // shouldn't have it's previous spotnana booking
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).not.to.equal(spotSrc2.ID);
    });

    it("should be able to request not to overwrite existing sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const locked = false;
      const overwrite = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.vehicleRental,
        expect,
        ctx,
        mongoSource,
      });
      testVehicleRentalBooking = await mongo.attachSource(
        testVehicleRentalBooking,
        spotSrc2,
        locked,
      );
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      let error;
      try {
        const { booking } = await mongo.mergeBookings({
          into: testVehicleRentalBooking,
          from: testSpotnanaVehicleRentalBooking,
          takeSources: MANAGED_BOOKING_SOURCES,
          overwriteSource: overwrite,
        });
        testVehicleRentalBooking = booking;
      } catch (err) {
        error = err;
      }
      expect(error).to.exist;
      // should still only have two sources
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      // shouldn't have spotnana booking we are attempting to merge
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).not.to.equal(spotnanaSource.ID);
      // should have it's previous spotnana booking
      // @ts-expect-error TS2532
      expect(testVehicleRentalBooking.sourceIDs[1].sourceID.ID).to.equal(spotSrc2.ID);
    });
    // Taking only spotnana source off of a booking (stoped by UI, but not code)
    it("should not delete merged booking if it has addtional sources", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const locked = false;
      const spotSrc2 = await createSpotnanaBookingSource({
        bookingOrgID: ctx.user.orgID,
        externalOrgID: "externalID",
        bookingTypeRequest: BookingType.vehicleRental,
        expect,
        ctx,
        mongoSource,
      });
      testVehicleRentalBooking = await mongo.attachSource(
        testVehicleRentalBooking,
        spotSrc2,
        locked,
      );
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(2);
      expect(testSpotnanaVehicleRentalBooking.sourceIDs).to.have.lengthOf(1);
      const { booking, changed } = await mongo.mergeBookings({
        into: testSpotnanaVehicleRentalBooking,
        from: testVehicleRentalBooking,
        takeSources: MANAGED_BOOKING_SOURCES,
      });
      expect(changed).to.equal(true);
      // spotnana booking was replaced
      expect(booking.sourceIDs).to.have.lengthOf(1);
      // @ts-expect-error TS2322
      testVehicleRentalBooking = await mongo.getBookingByID(testVehicleRentalBooking.ID);
      expect(testVehicleRentalBooking).to.exist;
      // spotnana booking was removed
      expect(testVehicleRentalBooking.sourceIDs).to.have.lengthOf(1);
    });
  });

  describe("spotnana search", () => {
    it("TRAV-1176 should find spotnana sources by all search terms", async ({
      expect,
      ctx,
      mongoSource,
    }) => {
      const userID = fake.cid.ID();
      const userEmail = fake.internet.exampleEmail(); // traveler
      const spenderUserID = fake.cid.ID();
      const bookerEmail = fake.internet.exampleEmail(); // spender
      const tripID = fake.cid.ID();
      const externalOrgID = fake.string.uuid();
      const { orgID } = ctx.user;

      const trip1 = fake.travel.spotnana.tripDetailsResponse({ tripID, userEmail, bookerEmail });
      const tripDetails1: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID,
        pnrInfo: trip1.pnrs[0],
        // @ts-expect-error TS2345
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(trip1.pnrs[0], ctx).amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip1.basicTripInfo.tripId,
      };
      const trip2 = fake.travel.spotnana.tripDetailsResponse({ tripID, userEmail, bookerEmail });
      const tripDetails2: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID,
        pnrInfo: trip2.pnrs[0],
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(trip2.pnrs[0] || null, ctx)
          .amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID,
        tripID: trip2.basicTripInfo.tripId,
      };

      const pnrInfo1 = tripDetails1.pnrInfo;
      const pnrID1 = _.get(pnrInfo1, "pnrId", null);
      expect(bookerEmail).to.equal(_.get(pnrInfo1, "bookingHistory[0].bookerInfo.email"));
      expect(userEmail).to.equal(_.get(pnrInfo1, "travelerDetails[0].travelerInfo.user.email"));

      const bookingType = SpotnanaBookingSource.getBookingType(ctx, tripDetails1);
      expect(bookingType).to.equal(BookingType.airfare);

      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
      });
      expect(sourceMatches, "ensure we start with an empty database").to.be.empty;

      // Insert our two sources
      const source1 = await SpotnanaBookingSource.create({
        type: BookingType.airfare,
        orgID,
        expenseID: undefined,
        spenderUserID,
        userID,
      }).mergeSpotnanaData(ctx, tripDetails1);

      const source2 = await SpotnanaBookingSource.create({
        type: BookingType.airfare,
        orgID,
        expenseID: undefined,
        spenderUserID,
        userID,
      }).mergeSpotnanaData(ctx, tripDetails2);

      const mongoSource1 = await mongoSource.upsertBookingSource(source1);
      expect(mongoSource1?.ID).to.exist;
      const mongoSource2 = await mongoSource.upsertBookingSource(source2);
      expect(mongoSource2?.ID).to.exist;

      const { amount, otherAmounts } = SpotnanaPnrHandler.getAllPossibleAmounts(
        // @ts-expect-error TS2345
        tripDetails1.pnrInfo,
        ctx,
      );
      expect(amount).to.exist;
      expect(otherAmounts).to.exist;

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
      });
      expect(sourceMatches).to.have.lengthOf(2);

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spotnana: { bookerEmail },
      });
      expect(sourceMatches, "should match both bookings for booker email").to.have.lengthOf(2);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spotnana: { travelerEmail: userEmail },
      });
      expect(sourceMatches, "should match both bookings for traveler email").to.have.lengthOf(2);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should match both bookings for spenderUserID").to.have.lengthOf(2);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        userID,
      });
      expect(sourceMatches, "should match both bookings for traveler userID").to.have.lengthOf(2);

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spotnana: {
          // (unused for now) tripID,
          // @ts-expect-error TS2322
          pnrID: pnrID1,
          travelerEmail: userEmail,
        },
        // @ts-expect-error TS2322
        spenderUserID: null,
        // @ts-expect-error TS2322
        userID: null,
      });
      expect(sourceMatches, "should match only one for pnrID1 and travelerEmail").to.have.lengthOf(
        1,
      );
      // @ts-expect-error TS2532
      expect(sourceMatches[0].ID, "match for pnrID1 and travelerEmail is correct").equal(
        mongoSource1.ID,
      );

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spotnana: {
          // (unused for now) tripID,
          // @ts-expect-error TS2322
          pnrID: pnrID1,
          bookerEmail,
        },
        // @ts-expect-error TS2322
        spenderUserID: null,
        // @ts-expect-error TS2322
        userID: null,
      });
      expect(sourceMatches, "should match only one for pnrID1 and bookerEmail").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(sourceMatches[0].ID, "match for pnrID1 and travelerEmail is correct").equal(
        mongoSource1.ID,
      );

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        // @ts-expect-error TS2322
        spotnana: { pnrID: pnrID1, travelerEmail: userEmail, bookerEmail },
        spenderUserID,
        userID,
      });
      expect(sourceMatches, "should match only one for pnrID1 and all user data").to.have.lengthOf(
        1,
      );
      // @ts-expect-error TS2532
      expect(sourceMatches[0].ID, "match for pnrID1 and all user data is correct").equal(
        mongoSource1.ID,
      );
    });

    it("should store amount and otherAmounts on SpotnanaBookingSource", async ({
      expect,
      ctx,
      mongoSource,
    }) => {
      const userID = fake.cid.ID();
      const userEmail = fake.internet.exampleEmail(); // traveler
      const spenderUserID = fake.cid.ID();
      const bookerEmail = fake.internet.exampleEmail(); // spender
      const tripID = fake.cid.ID();
      const externalOrgID = fake.string.uuid();

      const trip = fake.travel.spotnana.tripDetailsResponse({ tripID, userEmail, bookerEmail });
      const tripDetails: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: ctx.user.orgID,
        pnrInfo: trip.pnrs[0],
        // @ts-expect-error TS2345
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(trip.pnrs[0], ctx).amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip.basicTripInfo.tripId,
      };

      const { pnrInfo } = tripDetails;
      expect(bookerEmail).to.equal(_.get(pnrInfo, "bookingHistory[0].bookerInfo.email"));
      expect(userEmail).to.equal(_.get(pnrInfo, "travelerDetails[0].travelerInfo.user.email"));

      const bookingType = SpotnanaBookingSource.getBookingType(ctx, tripDetails);
      expect(bookingType).to.equal(BookingType.airfare);

      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
      });
      expect(sourceMatches, "ensure we start with an empty database").to.be.empty;

      // Insert our source
      const source = SpotnanaBookingSource.create({
        type: BookingType.airfare,
        orgID: ctx.user.orgID,
        expenseID: undefined,
        spenderUserID,
        userID,
      });

      let mongoSource1 = await mongoSource.upsertBookingSource(source);

      expect(mongoSource1).to.exist;

      expect(mongoSource1.amount, "amount not set before merging spotnana data").to.not.exist;
      expect(mongoSource1.otherAmounts, "otherAmounts not set before merging spotnana data").to.not
        .exist;
      expect(mongoSource1.spotnana, "spotnana does not exist before merging").to.not.exist;

      // merge spotnana data
      await source.mergeSpotnanaData(ctx, tripDetails);

      mongoSource1 = await mongoSource.upsertBookingSource(source);

      const { amount, otherAmounts } = SpotnanaPnrHandler.getAllPossibleAmounts(
        // @ts-expect-error TS2345
        pnrInfo,
        ctx,
      );

      expect(mongoSource1.amount).to.equal(amount);
      expect(mongoSource1.otherAmounts).to.deep.equal(otherAmounts);

      // @ts-expect-error TS18048
      pnrInfo.pnrDetails.airPnr.ticketInfos[0].amount.base.amount += 25;

      const { amount: a1, otherAmounts: oa1 } = SpotnanaPnrHandler.getAllPossibleAmounts(
        pnrInfo || null,
        ctx,
      );

      expect(a1).to.not.equal(amount);
      expect(oa1).to.not.deep.equal(otherAmounts);

      // re-upsert
      await source.mergeSpotnanaData(ctx, tripDetails);
      mongoSource1 = await mongoSource.upsertBookingSource(source);

      // assert updated
      expect(mongoSource1.amount).to.equal(a1);
      expect(
        mongoSource1.otherAmounts,
        "keep history of previous amounts in others",
      ).to.have.lengthOf(2);
      const combined = [...new Set([...otherAmounts, ...oa1])];
      expect(mongoSource1.otherAmounts, "still have old amounts as well as new").to.have.members(
        combined,
      );

      const booking = Booking.createFromSource(source);
      expect(booking._search.otherAmounts, "projects onto booking").to.have.members(
        source.otherAmounts,
      );
    });

    it("should store amount and otherAmounts on Level2BookingSource", async ({
      expect,
      ctx,
      mongoSource,
    }) => {
      const userID = fake.cid.ID();
      const spenderUserID = fake.cid.ID();

      let source = Level2BookingSource.create({
        type: BookingType.airfare,
        orgID: ctx.user.orgID,
        expenseID: undefined,
        spenderUserID,
        userID,
      });

      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.level2,
      });
      expect(sourceMatches, "ensure we start with an empty database").to.be.empty;

      let mongoSource1 = await mongoSource.upsertBookingSource(source);

      expect(mongoSource1).to.exist;

      expect(mongoSource1.amount, "amount not set before merging any data").to.not.exist;
      expect(mongoSource1.otherAmounts, "otherAmounts not set before merging any data").to.not
        .exist;
      expect(mongoSource1.expense, "expense does not exist before merging").to.not.exist;
      expect(mongoSource1.level2).to.not.exist;

      source.addOtherAmount(12);
      source.addOtherAmount(212);

      expect(
        source.otherAmounts,
        "should be able to add other amounts outside of merge",
      ).to.have.lengthOf(2);

      mongoSource1 = await mongoSource.upsertBookingSource(source);

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.level2,
      });

      expect(sourceMatches).to.have.lengthOf(1);

      // @ts-expect-error TS2339
      const [{ expense: expenseProp, otherAmounts }] = sourceMatches;
      expect(otherAmounts, "should presist otherAmounts").to.exist;
      expect(otherAmounts).to.have.lengthOf(2);
      expect(expenseProp.otherAmounts, "should continue to persist in historical location for now")
        .to.exist;
      expect(expenseProp.otherAmounts).to.deep.equal(otherAmounts);

      source = await source.mergeLevel2Data({ ctx, expenseSummary: basicAirfareLevel2Data });

      expect(source.otherAmounts, "add level2 amount to other amounts").to.contain(
        basicAirfareLevel2Data.amountDue,
      );

      expect(source.otherAmounts, "not lose previous other amounts").to.have.lengthOf(3);

      const booking = Booking.createFromSource(source);
      expect(booking._search.otherAmounts, "projects onto booking").to.have.members(
        source.otherAmounts,
      );
    });
  });
});
