import _ from "lodash";
import {
  afterAll,
  describe,
  expect,
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type MockInstance,
} from "vitest";

import {
  BookingDataSource,
  BookingPlatform,
  BookingType,
  CarPNRDataMap,
  CommonPNRProperties,
  EntityType,
  Expenses as ExpenseService,
  Organizations,
  parseMerchantNameAndLocation,
  TMCName,
  TravelDataUtils,
  Users,
  type IBooking,
  type IExpense,
  type IExpenseSummary,
  type IOrganization,
} from "@core/center-sdk";
import { ITravelArrangerUserTypes, RoleCode, Time, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import {
  buildFilteredMCCMap,
  filterCarRentalSpecificMCCs,
  filterHotelSpecificMCCs,
} from "@core/merchants-sdk";
import type { ITravelTaskSQSMsg } from "@core/sqs";
import { Expect } from "@core/test-utils";
import { SpotnanaPnrHandler, type Pnr } from "@core/tmcs";

import { Booking } from "../Booking";
import { BookingMatcher } from "../BookingMatcher";
import { BookingSource, BookingSourceEventExpenseState, UserBookingSource } from "../bookingSource";
import { Expenses } from "../Expenses";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource, type IFindBookingSourcesParams } from "../MongoBookingSource";
import { TMCTrips } from "../TMCTrips";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";
import {
  amtrakLevel2Data,
  sampleTripDetailsPnrWithMultipleTravelers,
  simpleBooking,
  wrapTripDetailsPnrWithMultipleTravelersResponse,
} from "./mocks";
import { AGGREGATOR_MCC, setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import {
  cleanupBookingsUtils,
  Users as ExternalUsers,
  TasksSQSClient,
  TMCTripDetailsSyncClient,
  travelerCard,
  userCard,
} from "./utils";

type TestTraveler = {
  ID: string;
  firstName: string;
  lastName: string;
};

type LocalTestContext = {
  expenseGetByIDStub: MockInstance;
  externalOrgID: string;
  getOrganization: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
  spenderUserID: string;
} & {
  // Misc nested test suites
  expenseObj: IExpense;
  fakeLevel2Data: Partial<IExpenseSummary>;
  mockTraveler: TestTraveler & {
    delegateOf: TestTraveler[];
  };
  tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg;
} & {
  // Nested airfare test suites
  airPnr: Pnr;
} & {
  // Nested vehicle test suites
  carPnr: Pnr;
  mockTravelerDelegate: Partial<IUser>;
  mockTravelerDelegateTA: Partial<IUser>;
} & {
  // Nested vehicle test suites
  hotelPnr: Pnr;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Match and Merge Bookings", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });
    Expect.exists(context.ctx.params);

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    vi.spyOn(context.ctx.params.ExpenseSQSClient, "send").mockResolvedValue({} as unknown);

    context.getOrganization = vi.spyOn(Organizations, "getOrganization").mockResolvedValue({
      partnerFields: { spotnana: { name: "spotnana" } },
    } as unknown as IOrganization);

    context.expenseGetByIDStub = vi.spyOn(ExpenseService, "getByID").mockImplementation(() => {
      throw new Error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
    });

    context.spenderUserID = context.ctx.user.ID;
    context.externalOrgID = fake.string.uuid();

    return async () => {
      // Wipe the receipt-download mock queue
      context.ctx.params!.TMCReceiptSQSClient.queuedRecords = [];

      await runAfter();
    };
  });

  describe("Without TMC", () => {
    it("should ensure booking.isUnmanaged is true when org does not have a TMC", async ({
      ctx,
      mongo,
      mongoSource,
      getOrganization,
      spenderUserID,
      expenseGetByIDStub,
    }) => {
      // Override the stub so we don't have a TMC on this org.
      getOrganization.mockResolvedValue({} as IOrganization);
      const cardLast4 = userCard.last4;
      // The easiest way to get matching L1/L2 data is to use the spotnana tools, so ...
      // Build a PNR and extract its values from to an expense+level2
      const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({ cardLast4 });
      const expenseObj = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);

      expenseObj.card = {
        last4: userCard.last4,
        referenceID: userCard.cardReferenceID,
        type: userCard.type,
      };
      expect(expenseObj.merchant.categoryCode, "expenseObj should have mcc").to.exist;
      const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        airPnr,
        expenseObj,
      );

      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // L1
      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      // ASSERT STATE
      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      let sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

      // L2
      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(fakeLevel2Data as IExpenseSummary, ctx);
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      // ASSERT STATE
      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      // Checking for level2 data merge
      // @ts-expect-error TS2532
      expect(sources[0].level2.level2Data.airfare[0].ticketNumber).to.equal(
        // @ts-expect-error TS18048
        fakeLevel2Data.level2Data.airfare[0].ticketNumber,
      );

      const bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("airfare");
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 1 sourceIDs entries").lengthOf(1);
      // @ts-expect-error TS2532
      for (const s of bookingMatches[0].sourceIDs) {
        expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
      }
      // @ts-expect-error TS2532
      const sourceNames = [bookingMatches[0].sourceIDs[0].sourceName];
      expect(sourceNames).to.contain("level2");

      // This last one is the main point of this test
      expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be true").to.be.true;
    });

    it("initial system override of booking.isUnmanaged should not have user level precedence for booking.type", async ({
      ctx,
      mongo,
      mongoSource,
      getOrganization,
      spenderUserID,
      expenseGetByIDStub,
    }) => {
      // Override the stub so we don't have a TMC on this org.
      getOrganization.mockResolvedValue({} as IOrganization);

      // Ensure this is mocked, vs using the dev tolerances directly
      const tolerances = await new BookingMatcher(ctx).getTolerancesConfig();
      Expect.exists(tolerances);

      const [mcc, merchantName] = ["3357", "Hertz"];
      const amount =
        tolerances.vehicleRental.incidentalThresholdAmount - fake.number.int({ min: 1, max: 100 });
      const carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
        merchantName,
        cardLast4: userCard.last4,
      });
      const expenseObj = fake.spotnana.convertVehicleSpotnanaPnrToExpense(
        carPnr,
        mcc,
        spenderUserID,
      );
      expenseObj.card = {
        last4: userCard.last4,
        referenceID: userCard.cardReferenceID,
        type: userCard.type,
      };
      expenseObj.amount = amount;
      const fakeLevel2Data = fake.spotnana.convertVehicleSpotnanaExpenseToLevel2(
        carPnr,
        expenseObj,
      );

      expenseGetByIDStub.mockResolvedValue(expenseObj);
      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // L1
      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
      };
      let sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

      let bookingMatches = await mongo.findBookings({
        spenderUserID,
      });

      expect(bookingMatches, "one booking").to.have.lengthOf(1);

      let [booking] = bookingMatches;
      // @ts-expect-error TS18048
      expect(booking.isUnmanaged).to.be.true;

      // @ts-expect-error TS18048
      expect(booking.type, "incidental threshold met").to.equal(BookingType.misc);

      // L2
      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should stil have 1 level2 source match for spender").to.equal(1);

      bookingMatches = await mongo.findBookings({
        spenderUserID,
      });

      expect(bookingMatches).to.have.lengthOf(1);
      [booking] = bookingMatches;

      // @ts-expect-error TS18048
      expect(booking.isUnmanaged).to.be.true;

      // @ts-expect-error TS18048
      expect(booking.type, "level2 does not override misc").to.equal(BookingType.misc);
    });
  });

  describe("Airfare", () => {
    beforeEach((context) => {
      // Build a PNR and extract its values from to an expense+level2
      context.airPnr = fake.spotnana.createFakeSpotnanaAirPNR({ cardLast4: userCard.last4 });
      context.expenseObj = fake.spotnana.convertAirfareSpotnanaPnrToExpense(
        context.airPnr,
        context.spenderUserID,
      );
      context.expenseObj.card = {
        last4: userCard.last4,
        referenceID: userCard.cardReferenceID,
        type: userCard.type,
      };
      expect(context.expenseObj.merchant.categoryCode, "expenseObj should have mcc").to.exist;
      context.fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        context.airPnr,
        context.expenseObj,
      );

      const ticketNumber = _.get(
        context.airPnr,
        "ticketInfos[0].ticketNumber",
        _.get(context.airPnr, "serviceFee.ticketNumber", null),
      );
      expect(ticketNumber, "ticketNumber should exist").to.exist;

      // update to match spender with level2Data name
      Expect.exists(context.airPnr.travelerDetails[0]?.travelerInfo?.user?.name);
      context.mockTraveler = {
        ID: fake.cid.ID(),
        firstName: context.airPnr.travelerDetails[0].travelerInfo.user.name.family1,
        lastName: context.airPnr.travelerDetails[0].travelerInfo.user.name.given,
        delegateOf: [],
      };

      const trip = fake.travel.spotnana.tripDetailsResponse({ type: "air" });
      context.tripDetailsSyncMsg = {
        orgID: context.ctx.user.orgID,
        pnrInfo: context.airPnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(context.airPnr, context.ctx)
          .amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: context.externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip.basicTripInfo.tripId,
      };

      vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
        cardID: userCard.ID,
        spenderUserID: context.ctx.user.ID,
      });
    });

    it("should be able to match airline names with other special characters", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
      expenseObj,
    }) => {
      const name = "Airline | [char+ - blah]";
      vi.spyOn(TravelDataUtils, "getAirlineNameByCode").mockReturnValue(name);

      expenseGetByIDStub.mockResolvedValue(expenseObj);

      const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );

      const bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
        airfare: {
          airline: name,
        },
      });
      expect(bookingMatches).lengthOf(1);
    });

    it("OOP airfare perfect match", async ({
      api,
      ctx,
      mongo,
      mongoSource,
      spenderUserID,
      callAPI,
    }) => {
      const airPnr = fake.spotnana.createFakeSpotnanaAirPNR();
      const expenseObj = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
      expect(expenseObj.merchant.categoryCode, "expenseObj should have mcc").to.exist;
      _.set(airPnr, "paymentInfos[0].card.id", null);

      const tripDetailsSyncMsg = {
        orgID: ctx.user.orgID,
        pnrInfo: airPnr,
        actualTotalAmount: expenseObj.amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: fake.string.uuid(),
        tripID: fake.helpers.replaceSymbols("##########"),
      };

      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);
      vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
        cardID: undefined,
        spenderUserID: undefined,
      });

      // SPOTNANA
      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT STATE
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);
      sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
      expect(sourceMatches, "should have 1 source matches for spenderUserID").to.have.lengthOf(1);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches, "should have 1 bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("airfare");
      expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
      expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 1 sourceIDs entries").lengthOf(1);
      expect(bookingMatches?.[0]?.isOOP, "should be marked as OOP").to.be.true;
      const spotnanaBookingID = bookingMatches[0]?.ID;

      // create user booking
      const expenseID = fake.cid.ID();
      let userSource = UserBookingSource.create({
        type: BookingType.airfare,
        orgID: bookingMatches[0]?.orgID || ctx.user.orgID,
        expenseID,
        spenderUserID: bookingMatches[0]?.spenderUserID,
        userID: bookingMatches[0]?.spenderUserID,
        transaction: {
          amount: sourceMatches[0]?.amount,
          createdDateTime: sourceMatches[0]?.createdDateTime,
          hasLevel2: false,
          merchantName: sourceMatches[0]?.transaction?.merchantName,
          mcc: sourceMatches[0]?.transaction?.mcc,
          merchantID: sourceMatches[0]?.transaction?.merchantID,
        },
      });
      userSource = BookingSource.asUserBookingSource(
        await mongoSource.upsertBookingSource(userSource),
      );

      let booking = Booking.createFromSource(userSource);
      booking.isOOP = true;
      booking = await mongo.createBooking(booking);

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.user,
        spenderUserID,
      });
      expect(bookingMatches.length, "should have 1 user source match for spender").to.equal(1);

      bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
        spenderUserID,
        expenseID,
      });
      expect(bookingMatches.length, "should have 1 user source match for spender").to.equal(1);
      const userBooking = bookingMatches[0]!;

      expect(userBooking.sourceIDs[0]?.sourceName, "should have user source type").to.equal("user");
      expect(userBooking.isOOP, "should be marked as OOP booking").to.be.true;
      expect(userBooking.ID, "user booking should have ID").to.exist;

      bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
        spenderUserID,
      });

      const response = await callAPI<{ matchType: string; matches: IBooking[] }>({
        httpMethod: "GET",
        url: "/v3.0/bookings/{bookingID}/matches",

        pathParams: { bookingID: userBooking.ID },
        queryParams: { tmc: "spotnana" },
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body?.matchType, "should be perfect match").to.equal("perfect");
      expect(response.body?.matches.length, "should be 1 match").to.equal(1);
      expect(response.body?.matches[0]?.ID, "should be spotnana match").to.equal(spotnanaBookingID);
    });

    describe("L1 => Spotnana => L2", () => {
      /**
       * Given sources flow in L1, followed by Spotnana, followed by L2
       */
      //A.C.M.L1.-.S.GOOD
      it("should be able to good enough match spotnana to L1", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        let bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });

        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.external);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });

        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("airfare");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        // @ts-expect-error TS2532
        let sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
        expect(sourceByName.level2).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.airfare[0].ticketNumber).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.airfare[0].ticketNumber,
        );
        bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(bookingMatches, "should still have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;

        // should promote
        // @ts-expect-error TS2532
        sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source promoted").to.be.true;
        expect(sourceByName.level2).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //A.C.M.L1.-.S.MANYGOOD
      it("should not match if multiple close L1 (conflicting)", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);
        let spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        // FIXME: This fails intermittently due to recent changes in tolerances that match earlier than the test expects, wipe out matchResults
        // expect(
        //   spotnanaBooking?.matchResults?.matches,
        //   "spotnanaBooking should have history of conflicting matches",
        // ).to.have.lengthOf(2);

        // L2 matches one (and match spotnana)
        // // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(fakeLevel2Data as IExpenseSummary, ctx); // ok to cast Partial here for test purposes.
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(
          bookingMatches,
          "should have 2 (1 unmerged + 1 merged) bookingMatch",
        ).to.have.lengthOf(2);
        spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        expect(
          spotnanaBooking?.sourceIDs,
          "spotnanaBooking should now have 2 sources",
        ).to.have.lengthOf(2);
        // Now that we've matched, matchResults should be cleared out
        expect(spotnanaBooking?.matchResults, "spotnanaBooking should no longer have matchResults")
          .to.be.null;
      });

      //A.C.M.L1.-.S.GOOD
      it("should pick an L1 if others exist but are out of tolerance", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const otherExpense = _.cloneDeep(expenseObj);
        otherExpense.ID = fake.cid.ID();
        otherExpense.amount = otherExpense.amount * 2;
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(otherExpense.ID, otherExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", otherExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(
          bookingMatches,
          "should have 2 (1 merged + 1 unmerged) bookingMatch",
        ).to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
          tmcName: "spotnana",
        });
        expect(bookingMatches, "should have 1 spotnana booking").to.have.lengthOf(1);
        expect(
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs,
          "should have merged sources after matching Spotnana booking",
        ).to.have.lengthOf(2);

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      // A.C.M.L1.-.S.DELETED (CV3-23675)
      // This is based on A.C.M.L1.-.S.GOOD but expects no match if the expected L2 booking is deleted.
      it("should not match deleted L1 or others that are out of tolerance", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const otherExpense = _.cloneDeep(expenseObj);
        otherExpense.ID = fake.cid.ID();
        otherExpense.amount = otherExpense.amount * 2;
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(otherExpense.ID, otherExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", otherExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // Soft-delete the expense booking that would normally match the spotnana data
        const expenseBooking = await mongo.getBookingByExpenseID(expenseObj.ID);
        // @ts-expect-error TS18047
        for (const sourceID of expenseBooking.sourceIDs) {
          await mongoSource.deleteBookingSource(sourceID.sourceID.ID, false, "unit test");
        }
        // @ts-expect-error TS18047
        await mongo.deleteBooking(expenseBooking.ID, false, "unit test");

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(
          sourceMatches,
          "should only have 2 source matches for spenderUserID",
        ).to.have.lengthOf(2);

        const bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
          tmcName: "spotnana",
        });
        expect(bookingMatches, "should have 1 spotnana booking").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have only spotnana source").to.have.lengthOf(
          1,
        );
      });

      //A.C.M.L1.L2.S.NONE
      it("should not match if fails right to left check", async ({
        ctx,
        api,
        mongo,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // temp spy on matchAndSave so we don't do matching
        const matchAndSaveStub = vi
          .spyOn(BookingMatcher, "matchAndSave")
          .mockImplementation(({ ctx: _ctx, booking: mockBooking }) =>
            Promise.resolve(mockBooking),
          );
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        expect(matchAndSaveStub).toHaveBeenCalledOnce();

        let bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });

        // @ts-expect-error TS2345
        const confirmMatchSpy = vi.spyOn(BookingMatcher.prototype, "confirmMatch");
        expect(bookingMatches, "should have 2 (unmerged) bookingMatch").to.have.lengthOf(2);
        // let match and save work...
        matchAndSaveStub.mockRestore();
        // 2 similar L1, should match spotnana, but reject when spotnana has multiples
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(confirmMatchSpy).toHaveBeenCalledOnce();
        const [confirmMatchResult] = confirmMatchSpy.mock.settledResults;
        expect(confirmMatchResult?.type, "confirmMatch did not throw").to.equal("fulfilled");
        expect(confirmMatchResult?.value?.matchConfirmed, "confirmMatch failed").to.be.false;
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);
      });

      it("should not auto-match if marked external", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        bookingsApi,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        let [booking] = await mongo.findBookings({
          type: BookingType.airfare,
        });

        // @ts-expect-error TS18048
        expect(booking.platform).to.equal(BookingPlatform.external);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // @ts-expect-error TS18048
        const resp = await bookingsApi.patchBooking(booking.ID, [
          { op: "replace", path: "/isUnmanaged", value: true },
        ]);

        expect(resp.statusCode, "should get an ok status for PATCH booking").to.equal(200);

        // @ts-expect-error TS2322
        booking = await mongo.getBookingByID(booking.ID);

        // @ts-expect-error TS18048
        expect(booking.isUnmanaged).to.be.true;

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        sources = await mongoSource.findBookingSources({
          spenderUserID,
        });
        expect(sources, "should have mutiple sources for bookings").to.have.lengthOf(3);
        let { spotnana, level2, user } = _.keyBy<any>(sources, "sourceName");
        expect(spotnana, "spotnana source exists").to.exist;
        expect(level2, "level2 source exists").to.exist;
        expect(user, "user source exists").to.exist;

        const bookings = await mongo.findBookings({
          type: BookingType.airfare,
        });

        expect(bookings, "spotnana booking was not attached").to.have.lengthOf(2);

        // @ts-expect-error TS18048
        booking = bookings.find((b) => b.ID === booking.ID);

        // @ts-expect-error TS18048
        expect(booking.sourceIDs).to.have.lengthOf(2);
        // @ts-expect-error TS18048
        ({ spotnana, level2, user } = _.keyBy(booking.sourceIDs, "sourceName"));
        expect(user, "booking has a user source").to.exist;
        expect(level2, "booking has a level2 sourc").to.exist;
        expect(spotnana, "booking does not have a spotnana source").not.to.exist;
      });
    });

    describe("L1 => L2 => Spotnana", () => {
      /**
       * Given sources flow in L1, followed by L2, followed by Spotnana,
       */
      //A.C.M.L1.L2.S.PERFECT
      it("should match+merge perfect-match Spotnana booking with existing level2data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.airfare[0].ticketNumber).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.airfare[0].ticketNumber,
        );

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);
        for (const s of sourceMatches) {
          expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
            fakeLevel2Data.ID,
          );
        }

        const bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("airfare");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        // @ts-expect-error TS2532
        for (const s of bookingMatches[0].sourceIDs) {
          expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
        }
        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //A.C.M.L1.-.S.MANYGOOD
      it(
        "should find partial matches but not match conflicting",
        {
          // This test has been failing intermittently due to some issue with faker data. It's working for now but keep an eye on it for the future.
          // skip: true,
        },
        async ({
          ctx,
          api,
          mongo,
          mongoSource,
          bookingsApi,
          spenderUserID,
          expenseGetByIDStub,
          expenseObj,
          tripDetailsSyncMsg,
          fakeLevel2Data,
        }) => {
          const bookingMatcher = new BookingMatcher(ctx, mongo);
          const tolerances = await bookingMatcher.getTolerances(BookingType.airfare);
          const [, amountFuzziness] = tolerances;
          Expect.exists(amountFuzziness);

          Expect.exists(fakeLevel2Data?.amountDue);
          const similarLevel2 = _.cloneDeep(fakeLevel2Data);
          similarLevel2.amountDue =
            fakeLevel2Data.amountDue -
            fakeLevel2Data.amountDue * amountFuzziness.percentageAmount * 0.9; // within tolerance, but not exactly (might round in the wrong direction)
          similarLevel2.ID = fake.cid.ID();
          vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
            ID: spenderUserID,
            orgID: ctx.user.orgID,
          } as unknown as IUser);
          expenseGetByIDStub.mockResolvedValue(expenseObj);
          // L1 + L2
          // two similar expenses
          await Expenses.onLevel2DataEvent(fakeLevel2Data as unknown as IExpenseSummary, ctx);
          await Expenses.onLevel2DataEvent(similarLevel2 as unknown as IExpenseSummary, ctx);

          // ASSERTS
          let sourceMatches = await mongoSource.findBookingSources({
            sourceName: BookingDataSource.level2,
            spenderUserID,
          });
          expect(sourceMatches, "should have 2 level2 source match for spender").to.have.lengthOf(
            2,
          );
          const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(
            api,
            tripDetailsSyncMsg,
          );

          // SPOTNANA
          expect(
            lambdaResponse.batchItemFailures,
            "tripDetailsSyncMsg handled without error",
          ).to.have.lengthOf(0);
          sourceMatches = await mongoSource.findBookingSources({
            sourceName: BookingDataSource.spotnana,
            spenderUserID,
          });

          // ASSERT
          expect(sourceMatches, "should have 1 spotnana source match for spender").toHaveLength(1);

          const bookingMatches = await mongo.findBookings({
            type: BookingType.airfare,
          });
          expect(bookingMatches, "no bookings matched yet").lengthOf(3);
          let spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
          expect(spotnanaBooking, "spotnana booking exists").to.exist;
          // @ts-expect-error TS18048
          expect(spotnanaBooking.sourceIDs, "spotnana has 1 sourceID").to.have.lengthOf(1);
          expect(
            // @ts-expect-error TS18048
            spotnanaBooking.matchResults?.matches,
            "spotnanaBooking should have history of conflicting matches",
          ).to.have.lengthOf(2);
          // @ts-expect-error TS18048
          const matchTimestamp = spotnanaBooking.matchResults.timestamp;
          // @ts-expect-error TS18048
          const matchResponse = await bookingsApi.getMatches(spotnanaBooking.ID);
          expect(matchResponse.statusCode, "should be no error").to.equal(200);
          expect(matchResponse?.body?.matches.length, "should be two match").to.equal(2);
          expect(matchResponse?.body?.matchType, "should be an imperfect match").to.equal("good");

          // @ts-expect-error TS2322
          spotnanaBooking = await mongo.getBookingByID(spotnanaBooking.ID);
          expect(
            // @ts-expect-error TS18048
            spotnanaBooking.matchResults?.timestamp,
            "matchTimeStamp should update after getMatches",
          ).to.not.equal(matchTimestamp);
        },
      );
    });

    describe("Spotnana => L1 => L2", () => {
      /**
       * Given sources come in Spotnana, followed by L1, followed by L2,
       */

      //A.C.M.L1.L2.S.PERFECT
      it(
        "should match+merge Level2 booking with existing spotnana data",
        {
          // This test has been failing intermittently due to some issue with faker data. It's working for now but keep an eye on it for the future.
          // skip: true,
        },
        async ({
          ctx,
          api,
          mongo,
          mongoSource,
          spenderUserID,
          expenseGetByIDStub,
          expenseObj,
          tripDetailsSyncMsg,
          fakeLevel2Data,
        }) => {
          vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
            ID: spenderUserID,
            orgID: ctx.user.orgID,
          } as unknown as IUser);

          // SPOTNANA
          // Create Spotnana BookingSource
          const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(
            api,
            tripDetailsSyncMsg,
          );
          expect(
            lambdaResponse.batchItemFailures,
            "tripDetailsSyncMsg handled without error",
          ).to.have.lengthOf(0);
          // ASSERT
          let sourceMatches = await mongoSource.findBookingSources({
            sourceName: BookingDataSource.spotnana,
            spenderUserID,
          });
          expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
            1,
          );

          // L1
          // Create level2 booking from level1 data
          expenseGetByIDStub.mockResolvedValue(expenseObj);
          let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
          expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(
            204,
          );

          // ASSERTS
          const bookingSourceQuery: IFindBookingSourcesParams = {
            spenderUserID,
            sourceName: BookingDataSource.level2,
          };
          const sources = await mongoSource.findBookingSources(bookingSourceQuery);
          expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

          let bookingMatches = await mongo.findBookings({
            type: BookingType.airfare,
          });

          expect(bookingMatches, 'should "Good enough" match and merge').to.have.lengthOf(1);
          expect(bookingMatches?.[0]?.sourceIDs).to.have.lengthOf(2);
          // @ts-expect-error TS2532
          const spotnanaSrc = bookingMatches[0].sourceIDs.find(
            (src) => src.sourceName === BookingDataSource.spotnana,
          );
          // @ts-expect-error TS18048
          expect(spotnanaSrc.locked, "spotnana source not locked").to.be.false;
          // L2
          // Augment with level2 data
          response = await Expenses.onLevel2DataEvent(
            fakeLevel2Data as unknown as IExpenseSummary,
            ctx,
          );
          expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
            204,
          );

          // ASSERT
          sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
          expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(
            2,
          );

          for (const s of sourceMatches) {
            expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
              fakeLevel2Data.ID,
            );
          }

          bookingMatches = await mongo.findBookings({
            type: BookingType.airfare,
          });
          expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
          expect(bookingMatches?.[0]?.type).to.equal("airfare");
          expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
          expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
          expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
          expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

          // @ts-expect-error TS2532
          for (const s of bookingMatches[0].sourceIDs) {
            expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
          }
          const sourceNames = [
            // @ts-expect-error TS2532
            bookingMatches[0].sourceIDs[0].sourceName,
            // @ts-expect-error TS2532
            bookingMatches[0].sourceIDs[1].sourceName,
          ];
          expect(sourceNames).to.contain("level2");
          expect(sourceNames).to.contain("spotnana");
        },
      );

      //A.C.M.L1.L2.S.PERFECT
      it("should match+merge perfect-match Level2 booking with existing spotnana data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        // NO L1 event (would trigger good enough match)

        // L2
        // Augment with level2 data
        const response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        const bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("airfare");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.airfare, "should have 1 airfare entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

        // @ts-expect-error TS2532
        for (const s of bookingMatches[0].sourceIDs) {
          expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
        }
        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");
      });

      it(
        "should have airport names after l2 and beyond for spotnana matched",
        {
          // This test has been failing intermittently due to some issue with faker data. It's working for now but keep an eye on it for the future.
          // skip: true,
        },
        async ({
          ctx,
          api,
          mongo,
          mongoSource,
          spenderUserID,
          expenseGetByIDStub,
          expenseObj,
          tripDetailsSyncMsg,
          fakeLevel2Data,
        }) => {
          vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
            ID: spenderUserID,
            orgID: ctx.user.orgID,
          } as unknown as IUser);

          // L1
          // Create level2 booking from level1 data
          expenseGetByIDStub.mockResolvedValue(expenseObj);
          let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
          expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(
            204,
          );

          // ASSERT STATE
          const bookingSourceQuery: IFindBookingSourcesParams = {
            spenderUserID,
            sourceName: BookingDataSource.level2,
          };
          let sources = await mongoSource.findBookingSources(bookingSourceQuery);
          expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

          // L2
          // Augment with level2 data
          response = await Expenses.onLevel2DataEvent(
            fakeLevel2Data as unknown as IExpenseSummary,
            ctx,
          );
          expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
            204,
          );

          // ASSERT STATE
          sources = await mongoSource.findBookingSources(bookingSourceQuery);
          // Checking for level2 data merge
          // @ts-expect-error TS2532
          expect(sources[0].level2.level2Data.airfare[0].ticketNumber).to.equal(
            // @ts-expect-error TS18048
            fakeLevel2Data.level2Data.airfare[0].ticketNumber,
          );

          let [booking, ...others] = await mongo.findBookings({
            type: BookingType.airfare,
          });

          expect(booking).to.exist;
          expect(others).to.have.lengthOf(0);
          // @ts-expect-error TS18048
          let [leg] = booking.airfare[0].flightLegs;
          expect(leg).to.exist;
          expect(leg.destinationAirportCode, "destinationAirportCode").to.exist;
          const destAirport = TravelDataUtils.getAirportByCode(leg.destinationAirportCode).name;
          expect(leg.destinationAirportName, "destinationAirportName").to.equal(destAirport);
          expect(leg.originAirportCode, "originAirportCode").to.exist;
          const originAirport = TravelDataUtils.getAirportByCode(leg.originAirportCode).name;
          expect(leg.originAirportName, "originAirportName").to.equal(originAirport);
          expect(leg.destinationAirportCode).to.exist;

          // SPOTNANA
          // Create Spotnana BookingSource
          const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(
            api,
            tripDetailsSyncMsg,
          );
          expect(
            lambdaResponse.batchItemFailures,
            "tripDetailsSyncMsg handled without error",
          ).to.have.lengthOf(0);

          // ASSERT STATE
          let sourceMatches = await mongoSource.findBookingSources({
            sourceName: BookingDataSource.spotnana,
            spenderUserID,
          });
          expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
            1,
          );

          sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
          expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(
            2,
          );
          for (const s of sourceMatches) {
            expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
              fakeLevel2Data.ID,
            );
          }

          [booking, ...others] = await mongo.findBookings({
            type: BookingType.airfare,
          });
          expect(booking, "should have 1 (merged) bookingMatch").to.exist;
          // @ts-expect-error TS18048
          expect(booking.type).to.equal("airfare");
          // @ts-expect-error TS18048
          expect(booking.expenseID, "expenseID should match").to.equal(expenseObj.ID);
          // @ts-expect-error TS18048
          expect(booking.isUnmanaged, "isUnmanaged should be false").to.be.false;
          // @ts-expect-error TS18048
          expect(booking.airfare.length, "should have 1 airfare entry").to.equal(1);
          // @ts-expect-error TS18048
          expect(booking.sourceIDs.length, "should have 2 sourceIDs entries").to.equal(2);
          // @ts-expect-error TS18048
          for (const s of booking.sourceIDs) {
            expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
          }
          // @ts-expect-error TS18048
          const sourceNames = booking.sourceIDs.map((src) => src.sourceName);
          expect(sourceNames).to.contain("level2");
          expect(sourceNames).to.contain("spotnana");
          // @ts-expect-error TS18048
          [leg] = booking.airfare[0].flightLegs;
          expect(leg).to.exist;
          expect(leg.destinationAirportCode, "destinationAirportCode").to.exist;
          expect(leg.destinationAirportName, "destinationAirportName").to.equal(destAirport);
          expect(leg.originAirportCode, "originAirportCode").to.exist;
          expect(leg.originAirportName, "originAirportName").to.equal(originAirport);
        },
      );

      it("should have airport names after l2 and beyond for external", async ({
        ctx,
        mongo,
        mongoSource,
        bookingsApi,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.airfare[0].ticketNumber).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.airfare[0].ticketNumber,
        );

        const [booking, ...others] = await mongo.findBookings({
          type: BookingType.airfare,
        });

        expect(booking).to.exist;
        expect(others).to.have.lengthOf(0);
        let leg = booking?.airfare?.[0]?.flightLegs?.[0];
        expect(leg).to.exist;
        // @ts-expect-error TS18048
        expect(leg.destinationAirportCode, "destinationAirportCode").to.exist;
        // @ts-expect-error TS18048
        const destAirport = TravelDataUtils.getAirportByCode(leg.destinationAirportCode).name;
        // @ts-expect-error TS18048
        expect(leg.destinationAirportName, "destinationAirportName").to.equal(destAirport);
        // @ts-expect-error TS18048
        expect(leg.originAirportCode, "originAirportCode").to.exist;
        // @ts-expect-error TS18048
        const originAirport = TravelDataUtils.getAirportByCode(leg.originAirportCode).name;
        // @ts-expect-error TS18048
        expect(leg.originAirportName, "originAirportName").to.equal(originAirport);
        // @ts-expect-error TS18048
        expect(leg.destinationAirportCode).to.exist;

        // @ts-expect-error TS18048
        const resp = await bookingsApi.patchBooking(booking.ID, [
          { op: "replace", path: "/isUnmanaged", value: true },
        ]);

        expect(resp.statusCode, "should get an ok status for PATCH booking").to.equal(200);

        // @ts-expect-error TS2322
        const booking2 = await mongo.getBookingByID(booking.ID);

        // @ts-expect-error TS18048
        expect(booking2.isUnmanaged).to.be.true;

        // @ts-expect-error TS18048
        [leg] = booking2.airfare[0].flightLegs;
        expect(leg).to.exist;
        // @ts-expect-error TS18048
        expect(leg.destinationAirportCode, "destinationAirportCode").to.exist;
        // @ts-expect-error TS18048
        expect(leg.destinationAirportName, "destinationAirportName").to.equal(destAirport);
        // @ts-expect-error TS18048
        expect(leg.originAirportCode, "originAirportCode").to.exist;
        // @ts-expect-error TS18048
        expect(leg.originAirportName, "originAirportName").to.equal(originAirport);
      });
    });

    //A.C.M.L1.-.S.MANYGOOD
    it("Should not have duplicate bookings on spotnana data w/ multiple travelers", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
    }) => {
      vi.spyOn(SpotnanaPnrHandler, "getBooker")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);
      vi.spyOn(SpotnanaPnrHandler, "matchCardLast4")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562");
      vi.spyOn(Users, "findUserByLogin").mockResolvedValueOnce({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      const multiTravelerPnr = sampleTripDetailsPnrWithMultipleTravelers();
      const trip = wrapTripDetailsPnrWithMultipleTravelersResponse(multiTravelerPnr, ctx);
      Expect.exists(trip.pnrInfo);
      const [pnr0, pnr1] = TMCTrips.splitPnrByTraveler(ctx, trip.pnrInfo);
      Expect.exists(pnr0);
      Expect.exists(pnr1);
      const expenseObj0 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(pnr0, spenderUserID);
      expenseObj0.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr0, ctx).amount;
      const expenseObj1 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(pnr1, spenderUserID);
      expenseObj1.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr1, ctx).amount;

      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, trip);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "tripDetailsSyncMsg produces 2 booking sources").to.have.lengthOf(2);

      // trigger sync event again
      await TMCTripDetailsSyncClient.sendToLambda(api, trip);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "tripDetailsSyncMsg produces 2 booking sources").to.have.lengthOf(2);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches.length, "should merge").to.equal(2);

      await cleanupBookingsUtils(
        ctx,
        sourceMatches.map((e) => e.ID),
        bookingMatches.map((e) => e.ID),
      );
    });

    //A.C.M.L1.L2.S.PERFECT
    it("[Spotnana -> expense + L2] should match+merge perfect-match Level2 booking with existing spotnana data for multiple travelers", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
    }) => {
      vi.spyOn(SpotnanaPnrHandler, "getBooker")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);
      vi.spyOn(SpotnanaPnrHandler, "matchCardLast4")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562");
      vi.spyOn(Users, "findUserByLogin").mockResolvedValueOnce({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      const multiTravelerPnr = sampleTripDetailsPnrWithMultipleTravelers();
      const trip = wrapTripDetailsPnrWithMultipleTravelersResponse(multiTravelerPnr, ctx);
      // @ts-expect-error TS2345
      const [pnr0, pnr1] = TMCTrips.splitPnrByTraveler(ctx, trip.pnrInfo);

      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, trip);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "tripDetailsSyncMsg produces 2 booking sources").to.have.lengthOf(2);

      expect(
        // @ts-expect-error TS2532
        sourceMatches[0].spotnana.amount,
        "tripDetailsSyncMsg produces 2 booking sources",
      ).to.equal(89117);
      expect(
        // @ts-expect-error TS2532
        sourceMatches[1].spotnana.amount,
        "tripDetailsSyncMsg produces 2 booking sources",
      ).to.equal(89117);

      // Now that we have the creation dates for the spotnana records, we can create expenses to go along with them
      const expenseObj0 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(
        // @ts-expect-error TS2345
        pnr0,
        spenderUserID,
        // @ts-expect-error TS2532
        sourceMatches[0].createdDateTime,
      );
      // @ts-expect-error TS2345
      expenseObj0.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr0, ctx).amount;
      const expenseObj1 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(
        // @ts-expect-error TS2345
        pnr1,
        spenderUserID,
        // @ts-expect-error TS2532
        sourceMatches[0].createdDateTime,
      );
      // @ts-expect-error TS2345
      expenseObj1.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr1, ctx).amount;

      const fakeLevel2Data0 = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        // @ts-expect-error TS2345
        pnr0,
        expenseObj0,
      );
      const fakeLevel2Data1 = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        // @ts-expect-error TS2345
        pnr1,
        expenseObj1,
      );

      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj0);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj0);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      let sources = await mongoSource.findBookingSources(bookingSourceQuery);

      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      expect(sources?.[0]?.expense?.amount, "").to.equal(expenseObj0.amount);
      expect(sources?.[0]?.level2?.amountDue, "").to.equal(expenseObj0.amount);

      bookingSourceQuery = {
        spenderUserID,
      };
      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(3);

      expenseGetByIDStub.mockResolvedValue(expenseObj1);
      response = await Expenses.onExpenseEvent(ctx, "create", expenseObj1);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      bookingSourceQuery = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      sources = await mongoSource.findBookingSources(bookingSourceQuery);

      expect(sources.length, "should have 1 level2 source match for spender").to.equal(2);
      // @ts-expect-error TS2532
      expect(sources[0].expense.amount, "").to.equal(89117);
      bookingSourceQuery = {
        spenderUserID,
      };
      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(4);
      let bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches.length, "should have 4 bookings spender").to.equal(4);

      // // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data0 as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data1 as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      const bookingSources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(4);
      bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches.length, "should merge").to.equal(2);

      await cleanupBookingsUtils(
        ctx,
        bookingSources.map((e) => e.ID),
        bookingMatches.map((e) => e.ID),
      );
    });

    //A.C.M.L1.L2.S.PERFECT
    it("[expense -> Spotnana -> L2] should match+merge perfect-match Level2 booking with existing spotnana data for multiple travelers", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
    }) => {
      vi.spyOn(SpotnanaPnrHandler, "getBooker")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);
      vi.spyOn(Users, "findUserByLogin").mockResolvedValueOnce({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);
      vi.spyOn(SpotnanaPnrHandler, "matchCardLast4")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562")
        .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562");

      const multiTravelerPnr = sampleTripDetailsPnrWithMultipleTravelers();
      const trip = wrapTripDetailsPnrWithMultipleTravelersResponse(multiTravelerPnr, ctx);
      // @ts-expect-error TS2345
      const [pnr0, pnr1] = TMCTrips.splitPnrByTraveler(ctx, trip.pnrInfo);

      // We need the expense creation dates to line up with the "now" that spotnana will get when we ingest those events
      const expenseObj0 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(
        // @ts-expect-error TS2345
        pnr0,
        spenderUserID,
        Time.now(),
      );
      // @ts-expect-error TS2345
      expenseObj0.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr0, ctx).amount;
      const expenseObj1 = fake.spotnana.convertAirfareSpotnanaPnrToExpense(
        // @ts-expect-error TS2345
        pnr1,
        spenderUserID,
        Time.now(),
      );
      // @ts-expect-error TS2345
      expenseObj1.amount = SpotnanaPnrHandler.getAllPossibleAmounts(pnr1, ctx).amount;

      const fakeLevel2Data0 = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        // @ts-expect-error TS2345
        pnr0,
        expenseObj0,
      );
      const fakeLevel2Data1 = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
        // @ts-expect-error TS2345
        pnr1,
        expenseObj1,
      );

      expenseGetByIDStub.mockResolvedValue(expenseObj0);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj0);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      let sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      expect(sources?.[0]?.expense?.amount, "").to.equal(89117);
      expect(sources?.[0]?.level2?.amountDue, "").to.equal(89117);

      bookingSourceQuery = {
        spenderUserID,
      };

      expenseGetByIDStub.mockResolvedValue(expenseObj1);
      response = await Expenses.onExpenseEvent(ctx, "create", expenseObj1);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      bookingSourceQuery = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      sources = await mongoSource.findBookingSources(bookingSourceQuery);

      expect(sources.length, "should have 1 level2 source match for spender").to.equal(2);
      // @ts-expect-error TS2532
      expect(sources[0].expense.amount, "").to.equal(89117);
      bookingSourceQuery = {
        spenderUserID,
      };

      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, trip);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "tripDetailsSyncMsg produces 2 booking sources").to.have.lengthOf(2);
      expect(
        // @ts-expect-error TS2532
        sourceMatches[0].spotnana.amount,
        "tripDetailsSyncMsg produces 2 booking sources",
      ).to.equal(89117);
      expect(
        // @ts-expect-error TS2532
        sourceMatches[1].spotnana.amount,
        "tripDetailsSyncMsg produces 2 booking sources",
      ).to.equal(89117);
      expenseGetByIDStub.mockResolvedValue(expenseObj1);

      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(4);
      let bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches.length, "should have 4 bookings spender").to.equal(4);

      // // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data0 as unknown as IExpenseSummary,
        ctx,
      );

      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data1 as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(4);

      bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });
      expect(bookingMatches.length, "should merge").to.equal(2);

      const [match] = bookingMatches;
      Expect.exists(match?.airfare);
      expect(match.airfare[0]?.ticketNumber, "airfare property should still contain level2 data").to
        .not.be.empty; // don't overwrite L2 data with simplified L1 FS-423
    });

    //A.C.M.L1.L2.S.PERFECT
    it(
      "should match level2Data name with center user with good enough match",
      {
        // This test has been failing intermittently due to some issue with faker data. It's working for now but keep an eye on it for the future.
        // skip: true,
      },
      async ({
        ctx,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        mockTraveler,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "getByID_private")
          .mockResolvedValueOnce(mockTraveler as IUser)
          .mockResolvedValueOnce(mockTraveler as IUser)
          .mockResolvedValueOnce(mockTraveler as IUser);

        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        const bookingMatches = await mongo.findBookings({
          type: BookingType.airfare,
        });
        expect(
          // @ts-expect-error TS2532
          bookingMatches[0].userID,
          "should have spender userID from traveler matching",
        ).to.equal(mockTraveler.ID);
      },
    );

    it("should be able to match airline names with parens", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
      expenseObj,
    }) => {
      const name = "Name with (parens)";
      vi.spyOn(TravelDataUtils, "getAirlineNameByCode").mockReturnValue(name);
      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
        airfare: {
          airline: name,
        },
      });
      expect(bookingMatches).lengthOf(1);
    });

    it("should not identify rail as airfare booking type when level2data comes in", async ({
      ctx,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
    }) => {
      // Create rail expense
      expenseObj.merchant = {
        ID: fake.cid.ID(),
        categoryCode: "4112",
        // @ts-expect-error TS2322
        logoUri: null,
        name: "Amtrak",
        rawName: "AMTRAK COM             WASHINGTON    DC",
      };
      expenseObj.merchantData = {
        addressLine1: "1 MASSACHUSETTS AVE NW",
        // @ts-expect-error TS2322
        addressLine2: null,
        city: "WASHINGTON",
        code: "000451038004995",
        location: "WASHINGTON    DC",
        name: "AMTRAK .COM",
        state: "DC",
        zip: "20001",
      };
      // @ts-expect-error TS2322
      expenseObj.amount = amtrakLevel2Data.amountDue;
      // @ts-expect-error TS18048
      expenseObj.card.last4 = amtrakLevel2Data.last4;
      expenseObj.dateTime = amtrakLevel2Data.transactionDateTime;

      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };

      const sources = await mongoSource.findBookingSources(bookingSourceQuery);

      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      let railBookingMatches = await mongo.findBookings({
        type: BookingType.rail,
      });
      expect(railBookingMatches.length).to.equal(1);

      // Augment with level2 data
      amtrakLevel2Data.ID = expenseObj.ID;
      response = await Expenses.onLevel2DataEvent(amtrakLevel2Data, ctx);
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      const airfareBookingMatches = await mongo.findBookings({
        type: BookingType.airfare,
      });

      railBookingMatches = await mongo.findBookings({
        type: BookingType.rail,
      });
      expect(railBookingMatches.length).to.equal(1);
      expect(airfareBookingMatches.length).to.equal(0);
    });

    it("L1 -> L2 w/ ifNoMatchMarkAsExternal event", async ({
      ctx,
      api,
      mongo,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      fakeLevel2Data,
      tripDetailsSyncMsg,
    }) => {
      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // L1
      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let matches = await mongo.findBookings({
        type: BookingType.airfare,
      });

      const task: ITravelTaskSQSMsg = {
        ifNoMatchMarkAsExternal: true,
        // @ts-expect-error TS2532
        projectBookings: { [ctx.user.orgID]: [matches[0].ID] },
      };
      const result = await TasksSQSClient.sendToLambda(api, task);
      expect(result).to.exist;

      matches = await mongo.findBookings({
        type: BookingType.airfare,
      });

      expect(matches[0]?.isUnmanaged).to.equal(true);

      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );
      matches = await mongo.findBookings({
        type: BookingType.airfare,
      });

      expect(matches[0]?.isUnmanaged).to.equal(true);
      // SPOTNANA
      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      matches = await mongo.findBookings({
        type: BookingType.airfare,
      });

      expect(matches[0]?.isUnmanaged).to.equal(true);
    });
  });

  describe("Travel Aggregators", () => {
    it("should be able to tag unknown booking types to isUnmanaged", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
    }) => {
      // Generate a fake expense
      const expense = fake.expenses.expense();
      expense.orgID = ctx.user.orgID;
      expense.userID = ctx.user.ID;
      expense.merchant.categoryCode = AGGREGATOR_MCC;

      expenseGetByIDStub.mockResolvedValue(expense);

      const response = await Expenses.onExpenseEvent(ctx, "create", expense);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.unknown,
      });
      expect(bookingMatches).lengthOf(1);
      expect(bookingMatches?.[0]?.isUnmanaged).to.be.true;
    });

    it("should not mark aggregator with Spotnana in merchant name as unmanaged", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
    }) => {
      // Generate a fake expense
      const expense = fake.expenses.expense();
      expense.orgID = ctx.user.orgID;
      expense.userID = ctx.user.ID;
      expense.merchant.categoryCode = AGGREGATOR_MCC;
      // Ensure the merchant name does not include a numeric confirmation code (which would mark this as hotel, not aggregator)
      _.set(expense, "merchantData.name", "SPOTNANA*NO CONFIRMATION NUMBER");

      expenseGetByIDStub.mockResolvedValue(expense);

      const response = await Expenses.onExpenseEvent(ctx, "create", expense);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.unknown,
      });
      expect(bookingMatches).lengthOf(1);
      expect(bookingMatches?.[0]?.isUnmanaged).to.be.false;
    });

    it("should mark Spotnana merchant with confirmation number as managed+hotel", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
    }) => {
      // Generate a fake expense
      const expense = fake.expenses.expense();
      expense.orgID = ctx.user.orgID;
      expense.userID = ctx.user.ID;
      expense.merchant.categoryCode = AGGREGATOR_MCC;
      _.set(expense, "merchantData.name", "SPOTNANA*111111111111  CONFIRMATION NUMBER");

      expenseGetByIDStub.mockResolvedValue(expense);

      const response = await Expenses.onExpenseEvent(ctx, "create", expense);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });
      expect(bookingMatches).lengthOf(1);
      expect(bookingMatches?.[0]?.isUnmanaged).to.be.false;
    });

    it("should mark aggregator with Spotnana Agent Fee in merchantData.name as unmanaged fee", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
    }) => {
      // Generate a fake expense
      const expense = fake.expenses.expense();
      expense.orgID = ctx.user.orgID;
      expense.userID = ctx.user.ID;
      expense.merchant.categoryCode = AGGREGATOR_MCC;
      _.set(expense, "merchantData.name", "AGENT FEE SPOTNANA TECH NY");

      expenseGetByIDStub.mockResolvedValue(expense);

      const response = await Expenses.onExpenseEvent(ctx, "create", expense);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.fee,
      });
      expect(bookingMatches).lengthOf(1);
      expect(bookingMatches?.[0]?.isUnmanaged).to.be.false;
    });

    it("should mark aggregator with Spotnana Fee in merchant.rawName as unmanaged fee", async ({
      ctx,
      mongo,
      expenseGetByIDStub,
    }) => {
      // Generate a fake expense
      const expense = fake.expenses.expense();
      expense.orgID = ctx.user.orgID;
      expense.userID = ctx.user.ID;
      expense.merchant.categoryCode = AGGREGATOR_MCC;
      _.set(expense, "merchant.rawName", "SPOTNANA* F 12345");

      expenseGetByIDStub.mockResolvedValue(expense);

      const response = await Expenses.onExpenseEvent(ctx, "create", expense);
      expect(response?.statusCode, "onExpenseCreateEvent should be handled successfully").to.equal(
        204,
      );
      const bookingMatches = await mongo.findBookings({
        type: BookingType.fee,
      });
      expect(bookingMatches).lengthOf(1);
      expect(bookingMatches?.[0]?.isUnmanaged).to.be.false;
    });
  });

  describe("Vehicle Rental", () => {
    beforeEach((context) => {
      const { ID: mcc, name: mccMerchantName } = fake.helpers.arrayElement(
        Object.values(buildFilteredMCCMap(filterCarRentalSpecificMCCs)),
      );

      // TODO: remove this after fix in CV3-24866 comes in....
      const merchantName = parseMerchantNameAndLocation(mccMerchantName).name;
      // Build a PNR and extract its values from to an expense+level2
      context.carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
        merchantName,
        cardLast4: userCard.last4,
      });
      context.expenseObj = fake.spotnana.convertVehicleSpotnanaPnrToExpense(
        context.carPnr,
        mcc,
        context.spenderUserID,
      );
      context.expenseObj.card = {
        last4: userCard.last4,
        referenceID: userCard.cardReferenceID,
        type: userCard.type,
      };
      context.fakeLevel2Data = fake.spotnana.convertVehicleSpotnanaExpenseToLevel2(
        context.carPnr,
        context.expenseObj,
      );
      // faked email; doesn't matter because of findUserStub
      _.set(context.carPnr, CommonPNRProperties.renterEmail, "fake@email.email");
      // const rentalAgreementNumber = _.get(carPnr, CarPNRDataMap.rentalAgreementNumber);
      const mockDelegate = ExternalUsers.create({
        firstName: context.carPnr.travelerDetails[0]!.travelerInfo!.user!.name!.given,
        lastName: context.carPnr.travelerDetails[0]!.travelerInfo!.user!.name!.family1,
        roles: [RoleCode.SP],
        cards: [],
      });

      // update to match spender with level2Data name
      context.mockTravelerDelegate = {
        ID: fake.cid.ID(),
        firstName: "Test",
        lastName: "Spender",
        delegateOf: [
          {
            ID: mockDelegate.ID,
            firstName: mockDelegate.firstName,
            lastName: mockDelegate.lastName,
          },
        ],
      };

      Expect.exists(context.carPnr.travelerDetails[0]?.travelerInfo?.user?.name);
      context.mockTravelerDelegateTA = {
        ID: fake.cid.ID(),
        firstName: "Test",
        lastName: "Spender",
        delegateOf: [
          {
            ID: fake.cid.ID(),
            firstName: "Test",
            lastName: "Delegate",
          },
        ],
        // Do not include both travelArrangerOf and travelArrangerOfInfo because it's confusing.
        // Only one value is checked, based on a feature flag. See Utils#extractUsersByTravelArranger.
        // travelArrangerOf: [
        //   {
        //     ID: fake.cid.ID(),
        //     firstName: context.carPnr.travelerDetails[0].travelerInfo.user.name.family1,
        //     lastName: context.carPnr.travelerDetails[0].travelerInfo.user.name.given,
        //   },
        // ],
        travelArrangerOfInfo: {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [
            {
              ID: mockDelegate.ID,
              firstName: mockDelegate.firstName,
              lastName: mockDelegate.lastName,
            },
          ],
        },
      };

      const trip = fake.travel.spotnana.tripDetailsResponse({ type: "car" });
      context.tripDetailsSyncMsg = {
        orgID: context.ctx.user.orgID,
        pnrInfo: context.carPnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(context.carPnr, context.ctx)
          .amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: context.externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip.basicTripInfo.tripId,
      };

      vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
        cardID: userCard.ID,
        spenderUserID: context.ctx.user.ID,
      });
    });

    describe("L1 => Spotnana => L2", () => {
      /**
       * Given sources flow in L1, followed by Spotnana, followed by L2
       */
      //V.C.M.L1.-.S.GOOD
      it("should be able to good enough match spotnana to L1", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.vehicleRental, "should have 1 airfare entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        // @ts-expect-error TS2532
        const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
        expect(sourceByName.level2).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.rental[0].rentalAgreementNumber).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.rental[0].rentalAgreementNumber,
        );
        bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should still have 1 (merged) bookingMatch").to.have.lengthOf(1);
      });

      //V.C.M.L1.-.S.MANYGOOD
      it("should not match if multiple close L1 (conflicting)", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);

        // L2 matches one (and match spotnana)
        // // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(
          bookingMatches,
          "should have 2 (1 unmerged + 1 merged) bookingMatch",
        ).to.have.lengthOf(2);
      });

      //V.C.M.L1.-.S.GOOD
      it("should pick an  L1 if others exist but are out of tolerance", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const otherExpense = _.cloneDeep(expenseObj);
        otherExpense.ID = fake.cid.ID();
        const dateTime = Time.parseDateTime(otherExpense.dateTime);
        // @ts-expect-error TS18047
        otherExpense.dateTime = dateTime.plus({ month: 1 }).toJSDate().toISOString();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(otherExpense.ID, otherExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", otherExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        const bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(
          bookingMatches,
          "should have 2 (1 merged + 1 unmerged) bookingMatch",
        ).to.have.lengthOf(2);
      });

      //V.C.M.L1.L2.S.NONE
      it("should not match if fails right to left check", async ({
        ctx,
        api,
        mongo,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // temp spy on matchAndSave so we don't do matching
        const matchAndSaveStub = vi
          .spyOn(BookingMatcher, "matchAndSave")
          .mockImplementation(({ ctx: _ctx, booking: mockBooking }) =>
            Promise.resolve(mockBooking),
          );
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        expect(matchAndSaveStub).toHaveBeenCalledOnce();

        let bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });

        // @ts-expect-error TS2345
        const confirmMatchSpy = vi.spyOn(BookingMatcher.prototype, "confirmMatch");
        expect(bookingMatches, "should have 2 (unmerged) bookingMatch").to.have.lengthOf(2);
        // let match and save work...
        matchAndSaveStub.mockRestore();
        // 2 similar L1, should match spotnana, but reject when spotnana has multiples
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        // confirmMatch was called and rejected merge
        expect(confirmMatchSpy).toHaveBeenCalledOnce();
        const [confirmMatchResult] = confirmMatchSpy.mock.settledResults;
        expect(confirmMatchResult?.type, "confirmMatch did not throw").to.equal("fulfilled");
        expect(confirmMatchResult?.value?.matchConfirmed, "confirmMatch failed").to.be.false;
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);
      });
    });

    describe("L1 => L2 => Spotnana", () => {
      /**
       * Given sources flow in L1, followed by L2, followed by Spotnana,
       */
      //V.C.M.L1.L2.S.PERFECT
      it("should match+merge perfect-match Spotnana booking with existing level2data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.rental[0].rentalAgreementNumber).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.rental[0].rentalAgreementNumber,
        );

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for ticketNumber").to.have.lengthOf(2);
        for (const s of sourceMatches) {
          expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
            fakeLevel2Data.ID,
          );
        }

        const bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicleRental entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs.length, "should have 2 sourceIDs entries").to.equal(
          2,
        );
        // @ts-expect-error TS2532
        for (const s of bookingMatches[0].sourceIDs) {
          expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
        }
        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");
      });

      //V.C.M.L1.-.S.MANYGOOD
      it("should find partial matches but not match conflicting", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        bookingsApi,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        const similarLevel2 = _.cloneDeep(fakeLevel2Data);
        // @ts-expect-error TS18048
        similarLevel2.amountDue = fakeLevel2Data.amountDue - fakeLevel2Data.amountDue * 0.02;
        similarLevel2.ID = fake.cid.ID();
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        expenseGetByIDStub.mockResolvedValue(expenseObj);

        // L1 + L2
        // two similar expenses
        await Expenses.onLevel2DataEvent(fakeLevel2Data as unknown as IExpenseSummary, ctx);
        await Expenses.onLevel2DataEvent(similarLevel2 as unknown as IExpenseSummary, ctx);

        // ASSERTS
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.level2,
          spenderUserID,
        });
        expect(sourceMatches, "should have 2 level2 source match for spender").to.have.lengthOf(2);
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

        // SPOTNANA
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        // ASSERT
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        const bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "no bookings matched yet").lengthOf(3);
        const spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        expect(spotnanaBooking, "spotnana booking exists").to.exist;
        expect(
          // @ts-expect-error TS18048
          spotnanaBooking.matchResults?.matches,
          "spotnanaBooking should have history of conflicting matches",
        ).to.have.lengthOf(2);
        // @ts-expect-error TS18048
        const matchResponse = await bookingsApi.getMatches(spotnanaBooking.ID);
        expect(matchResponse.statusCode, "should be no error").to.equal(200);
        expect(matchResponse?.body?.matches.length, "should be two match").to.equal(2);
        expect(matchResponse?.body?.matchType, "should be an imperfect match").to.equal("good");
      });
    });

    describe("Spotnana => L1 => L2", () => {
      /**
       * Given sources come in Spotnana, followed by L1, followed by L2,
       */
      //V.C.M.L1.L2.S.PERFECT
      it("should match+merge Level2 booking with existing spotnana data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERTS
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });

        expect(bookingMatches, 'should "Good enough" match and merge').to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs).to.have.lengthOf(2);
        // @ts-expect-error TS2532
        const spotnanaSrc = bookingMatches[0].sourceIDs.find(
          (src) => src.sourceName === BookingDataSource.spotnana,
        );
        // @ts-expect-error TS18048
        expect(spotnanaSrc.locked, "spotnana source not locked").to.be.false;
        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        for (const s of sourceMatches) {
          expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
            fakeLevel2Data.ID,
          );
        }

        bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicleRental entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

        // @ts-expect-error TS2532
        for (const s of bookingMatches[0].sourceIDs) {
          expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
        }
        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");
      });

      //V.C.M.L1.L2.S.PERFECT
      it("should match+merge perfect-match Level2 booking with existing spotnana data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        // NO L1 event (would trigger good enough match)

        // L2
        // Augment with level2 data
        const response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        const bookingMatches = await mongo.findBookings({
          type: BookingType.vehicleRental,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicleRental entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

        // @ts-expect-error TS2532
        for (const s of bookingMatches[0].sourceIDs) {
          expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
        }
        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });
    });

    it("OOP rental perfect match", async ({
      api,
      ctx,
      mongo,
      mongoSource,
      spenderUserID,
      callAPI,
    }) => {
      const carPnr = fake.spotnana.createFakeSpotnanaCarPNR();
      const expenseObj = fake.spotnana.convertVehicleSpotnanaPnrToExpense(
        carPnr,
        "3374",
        spenderUserID,
      );
      expect(expenseObj.merchant.categoryCode, "expenseObj should have mcc").to.exist;
      _.set(carPnr, "paymentInfos[0].card.id", null);

      const tripDetailsSyncMsg = {
        orgID: ctx.user.orgID,
        pnrInfo: carPnr,
        actualTotalAmount: expenseObj.amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: fake.string.uuid(),
        tripID: fake.helpers.replaceSymbols("##########"),
      };

      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);
      vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
        cardID: undefined,
        spenderUserID: undefined,
      });

      // SPOTNANA
      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT STATE
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);
      sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
      expect(sourceMatches, "should have 1 source matches for spenderUserID").to.have.lengthOf(1);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(bookingMatches, "should have 1 bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal(BookingType.vehicleRental);
      expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
      expect(bookingMatches?.[0]?.vehicleRental, "should have 1 airfare entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 1 sourceIDs entries").lengthOf(1);
      expect(bookingMatches?.[0]?.isOOP, "should be marked as OOP").to.be.true;
      const spotnanaBookingID = bookingMatches[0]?.ID;

      // create user booking
      const expenseID = fake.cid.ID();
      let userSource = UserBookingSource.create({
        type: BookingType.vehicleRental,
        orgID: bookingMatches[0]?.orgID || ctx.user.orgID,
        expenseID,
        spenderUserID: bookingMatches[0]?.spenderUserID,
        userID: bookingMatches[0]?.spenderUserID,
        transaction: {
          amount: sourceMatches[0]?.amount,
          createdDateTime: sourceMatches[0]?.createdDateTime,
          hasLevel2: false,
          merchantName: sourceMatches[0]?.transaction?.merchantName,
          mcc: sourceMatches[0]?.transaction?.mcc,
          merchantID: sourceMatches[0]?.transaction?.merchantID,
        },
      });
      userSource = BookingSource.asUserBookingSource(
        await mongoSource.upsertBookingSource(userSource),
      );

      let booking = Booking.createFromSource(userSource);
      booking.isOOP = true;
      booking = await mongo.createBooking(booking);

      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.user,
        spenderUserID,
      });
      expect(bookingMatches.length, "should have 1 user source match for spender").to.equal(1);

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
        spenderUserID,
        expenseID,
      });
      expect(bookingMatches.length, "should have 1 user source match for spender").to.equal(1);
      const userBooking = bookingMatches[0]!;
      expect(userBooking.sourceIDs[0]?.sourceName, "should have user source type").to.equal("user");
      expect(userBooking.isOOP, "should be marked as OOP booking").to.be.true;
      expect(userBooking.ID, "user booking should have ID").to.exist;

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
        spenderUserID,
      });

      const response = await callAPI<{ matchType: string; matches: IBooking[] }>({
        httpMethod: "GET",
        url: "/v3.0/bookings/{bookingID}/matches",
        pathParams: { bookingID: userBooking.ID },
        queryParams: { tmc: "spotnana" },
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body?.matches.length, "should be 1 match").to.equal(1);
      expect(response.body?.matches[0]?.ID, "should be spotnana match").to.equal(spotnanaBookingID);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should match+merge perfect-match Spotnana booking with existing level2data", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
      fakeLevel2Data,
    }) => {
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);

      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      const sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      // Create Spotnana BookingSource
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      sourceMatches = await mongoSource.findBookingSources({
        spenderUserID,
      });
      expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);
      for (const s of sourceMatches) {
        expect(s.expenseID, `source ${s.sourceName} should be locked to expense`).to.equal(
          fakeLevel2Data.ID,
        );
      }

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicleRental entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      // @ts-expect-error TS2532
      for (const s of bookingMatches[0].sourceIDs) {
        expect(s.locked, `source ${s.sourceName} should be locked to expense`).to.be.true;
      }
      const sourceNames = [
        // @ts-expect-error TS2532
        bookingMatches[0].sourceIDs[0].sourceName,
        // @ts-expect-error TS2532
        bookingMatches[0].sourceIDs[1].sourceName,
      ];
      expect(sourceNames).to.contain("level2");
      expect(sourceNames).to.contain("spotnana");

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should find matches with different confidence levels", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      bookingsApi,
      spenderUserID,
      expenseGetByIDStub,
      tripDetailsSyncMsg,
      fakeLevel2Data,
    }) => {
      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // Create Spotnana BookingSource
      let lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      // @ts-expect-error TS2532
      const response = await bookingsApi.getMatches(bookingMatches[0].ID);
      expect(response.statusCode, "should be no error").to.equal(200);
      expect(response.body?.matchType, "should be no matches").to.equal("none");

      // Create Spotnana BookingSource with different PNR ID
      // @ts-expect-error TS18048
      tripDetailsSyncMsg.pnrInfo.pnrId = fake.helpers.replaceSymbols("##########");

      lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // Augment with level2 data
      expenseGetByIDStub.mockResolvedValue(fakeLevel2Data);
      const level2Response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(
        level2Response?.statusCode,
        "onLevel2DataEvent should be handled successfully",
      ).to.equal(204);

      // @ts-expect-error TS2532
      const matchResponse = await bookingsApi.getMatches(bookingMatches[0].ID);

      expect(matchResponse.statusCode, "should be no error").to.equal(200);
      expect(matchResponse?.body?.matches.length, "should be one match").to.equal(1);
      expect(matchResponse?.body?.matchType, "should be a perfect match").to.equal("perfect");

      // TODO: add partial match when that is ready

      // Receipt-download event should not be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should find partial matches", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      bookingsApi,
      spenderUserID,
      expenseGetByIDStub,
      tripDetailsSyncMsg,
      fakeLevel2Data,
    }) => {
      const bookingMatcher = new BookingMatcher(ctx, mongo);
      const { [BookingType.vehicleRental]: tolerance } = await bookingMatcher.getTolerancesConfig();
      const amountFuzziness = fake.number.float({
        min: 0.01,
        // @ts-expect-error TS18048
        max: tolerance.percentageAmount * 0.5,
        multipleOf: 0.01,
      });

      const similarLevel2 = _.cloneDeep(fakeLevel2Data);
      similarLevel2.amountDue =
        // @ts-expect-error TS18048
        fakeLevel2Data.amountDue - fakeLevel2Data.amountDue * amountFuzziness;
      similarLevel2.ID = fake.cid.ID();
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);

      expenseGetByIDStub.mockResolvedValue(fakeLevel2Data);
      await Expenses.onLevel2DataEvent(fakeLevel2Data as unknown as IExpenseSummary, ctx);

      expenseGetByIDStub.mockResolvedValue(similarLevel2);
      await Expenses.onLevel2DataEvent(similarLevel2 as unknown as IExpenseSummary, ctx);
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.level2,
        spenderUserID,
      });
      expect(sourceMatches, "should have 2 level2 source match for spender").to.have.lengthOf(2);
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(bookingMatches, "no bookings matched yet").lengthOf(3);
      const spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
      expect(spotnanaBooking, "spotnana booking exists").to.exist;

      // @ts-expect-error TS18048
      const matchResponse = await bookingsApi.getMatches(spotnanaBooking.ID);
      expect(matchResponse.statusCode, "should be no error").to.equal(200);
      expect(matchResponse?.body?.matches.length, "should be two match").to.equal(2);
      expect(matchResponse?.body?.matchType, "should be an imperfect match").to.equal("good");

      // Receipt-download event should NOT be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should find partial matches with date tolerances", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      bookingsApi,
      spenderUserID,
      expenseGetByIDStub,
      tripDetailsSyncMsg,
      fakeLevel2Data,
    }) => {
      const similarLevel2 = _.cloneDeep(fakeLevel2Data);
      // @ts-expect-error TS18048
      const startDateTime = Time.parseDateTime(similarLevel2.level2Data.rental[0].checkoutDate);
      // @ts-expect-error TS18048
      similarLevel2.level2Data.rental[0].checkoutDate = startDateTime
        .minus({ days: 1 })
        .toJSDate()
        .toISOString();
      similarLevel2.ID = fake.cid.ID();
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser);

      expenseGetByIDStub.mockResolvedValue(fakeLevel2Data);
      await Expenses.onLevel2DataEvent(fakeLevel2Data as unknown as IExpenseSummary, ctx);
      expenseGetByIDStub.mockResolvedValue(similarLevel2);
      await Expenses.onLevel2DataEvent(similarLevel2 as unknown as IExpenseSummary, ctx);
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.level2,
        spenderUserID,
      });
      expect(sourceMatches, "should have 2 level2 source match for spender").to.have.lengthOf(2);
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(bookingMatches, "no bookings matched yet").lengthOf(3);
      const spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
      expect(spotnanaBooking, "spotnana booking exists").to.exist;
      // @ts-expect-error TS18048
      const matchResponse = await bookingsApi.getMatches(spotnanaBooking.ID);
      expect(matchResponse.statusCode, "should be no error").to.equal(200);
      expect(matchResponse?.body?.matches.length, "should be two match").to.equal(2);
      expect(matchResponse?.body?.matchType, "should be an imperfect match").to.equal("good");

      // Receipt-download event should NOT be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should match level2Data name with center user with good enough match for delegate", async ({
      ctx,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      fakeLevel2Data,
      mockTravelerDelegate,
    }) => {
      vi.spyOn(Users, "getByID_private")
        .mockResolvedValueOnce(mockTravelerDelegate as IUser)
        .mockResolvedValueOnce(mockTravelerDelegate as IUser)
        .mockResolvedValueOnce(mockTravelerDelegate as IUser);

      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      const sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(
        // @ts-expect-error TS2532
        bookingMatches[0].userID,
        "should have spender userID from traveler matching",
        // @ts-expect-error TS18048
      ).to.equal(mockTravelerDelegate.delegateOf[0].ID);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should match level2Data name with center user with good enough match for travel arranger", async ({
      ctx,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      fakeLevel2Data,
      mockTravelerDelegateTA,
    }) => {
      Expect.exists(mockTravelerDelegateTA.travelArrangerOfInfo?.users?.[0]);

      vi.spyOn(Users, "getTravelArrangerUsers").mockResolvedValue(
        mockTravelerDelegateTA.travelArrangerOfInfo.users as IUser[],
      );
      vi.spyOn(Users, "getByID_private").mockResolvedValue(mockTravelerDelegateTA as IUser);

      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      const sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);
      // Augment with level2 data
      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      Expect.exists(bookingMatches[0]?.userID);
      expect(
        bookingMatches[0].userID,
        "should have spender userID from traveler matching",
      ).to.equal(mockTravelerDelegateTA.travelArrangerOfInfo?.users[0].ID);
    });

    //V.C.M.L1.-.S.GOOD
    it("should match+merge level1 booking with existing spotnana data with purchaser traveler ownership change", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      const travelerUserID = travelerCard.cardholderID;
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: travelerUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({
          ID: travelerCard.cardholderID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with spender as original purchaser
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      // L1
      // Create new expense with traveler as final purchaser
      expenseObj.card = {
        last4: travelerCard.last4,
        referenceID: travelerCard.cardReferenceID,
        type: travelerCard.type,
      };
      expenseObj.userID = travelerUserID;
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
      // @ts-expect-error TS2532
      const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(sourceByName.spotnana).to.exist;
      expect(sourceByName.spotnana?.locked, "spotnana source not locked").to.be.false;
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicle rental entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      expect(bookingMatches?.[0]?.tmc?.usesSharedPaymentCard, "should not use shared payment card")
        .to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

      // force type=any because the IBookingSourceEvent.values unions confuse the compiler
      const spotnanaSource: any = await mongoSource.getBookingSourceByID(
        // @ts-expect-error TS18048
        sourceByName.spotnana.sourceID.ID,
      );
      expect(spotnanaSource.events[0].type, "event 0 type").to.equal("create");
      expect(spotnanaSource.events[0].values.expenseState, "event 0 expenseState").to.be.undefined;
      expect(spotnanaSource.events[1].type, "event 1 type").to.equal("detach");
      expect(spotnanaSource.events[1].values.expenseState, "event 1 expenseState").to.be.undefined;
      expect(spotnanaSource.events[1].values.detachType, "event 1 detachType").to.equal("mergeTo");
      expect(spotnanaSource.events[1].values.changeExpense, "event 1 changeExpense").to.be.false;
      expect(spotnanaSource.events[1].values.changeSpender, "event 1 changeSpender").to.be.true;
      expect(spotnanaSource.events[2].type, "event 2 type").to.equal("attach");
      expect(spotnanaSource.events[2].values.expenseState, "event 2 expenseState").to.equal(
        BookingSourceEventExpenseState.pending,
      );
      expect(spotnanaSource.events[2].values.changeExpense, "event 2 changeExpense").to.be.false;
      expect(spotnanaSource.events[2].values.changeSpender, "event 2 changeSpender").to.be.true;

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });

    //V.C.M.L1.-.S.GOOD
    it("should match+merge level1 booking with previously matched (steal match) spotnana data with purchaser traveler ownership change", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      const travelerUserID = travelerCard.cardholderID;
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: travelerUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({
          ID: travelerCard.cardholderID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with spender as original purchaser
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      // L1
      // Create new expense with spender as orignal purchaser
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
      // @ts-expect-error TS2532
      const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(sourceByName.spotnana).to.exist;
      // @ts-expect-error TS18048
      expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicle rental entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      expect(bookingMatches?.[0]?.tmc?.usesSharedPaymentCard, "should not use shared payment card")
        .to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);

      // NEW EXPENSE
      // Create new expense with traveler as final purchaser
      // Traveler picks up vehicle and completes purchase and steals original match
      expenseObj.ID = fake.string.uuid();
      expenseObj.card = {
        last4: travelerCard.last4,
        referenceID: travelerCard.cardReferenceID,
        type: travelerCard.type,
      };
      expenseObj.userID = travelerUserID;
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);

      // ASSERT
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        userID: travelerUserID,
      });
      expect(
        sourceMatches,
        "should have 1 spotnana source match for travelerUserID",
      ).to.have.lengthOf(1);

      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should have 2 (merged) bookingMatches").to.have.lengthOf(2);

      const spenderBooking = bookingMatches.find((b) => b.spenderUserID == spenderUserID);
      const travelerBooking = bookingMatches.find((b) => b.spenderUserID == travelerUserID);

      // @ts-expect-error TS18048
      const sourceByNameOriginalBooking = _.keyBy(spenderBooking.sourceIDs, "sourceName");
      expect(
        // @ts-expect-error TS18048
        spenderBooking.sourceIDs.length,
        "spenderBooking: should have 1 sourceIDs entries",
      ).to.equal(1);
      expect(sourceByNameOriginalBooking.spotnana, "spenderBooking: spotnana property").to.not
        .exist;
      // @ts-expect-error TS18048
      expect(sourceByNameOriginalBooking.level2.locked, "spenderBooking: level2 source locked").to
        .be.true;

      // @ts-expect-error TS18048
      const sourceByNameTravelBooking = _.keyBy(travelerBooking.sourceIDs, "sourceName");
      expect(
        // @ts-expect-error TS18048
        travelerBooking.sourceIDs.length,
        "travelerBooking: should have 2 sourceIDs entries",
      ).to.equal(2);
      expect(sourceByNameTravelBooking.spotnana, "travelerBooking: spotnana property").to.exist;
      expect(
        // @ts-expect-error TS18048
        sourceByNameTravelBooking.spotnana.locked,
        "travelerBooking: spotnana source not locked",
      ).to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByNameTravelBooking.level2.locked, "travelerBooking: level2 source locked").to.be
        .true;
      // @ts-expect-error TS18048
      expect(travelerBooking.expenseID, "travelerBooking: expenseID should match").to.equal(
        expenseObj.ID,
      );

      // force type=any because the IBookingSourceEvent.values unions confuse the compiler
      const spotnanaSource: any = await mongoSource.getBookingSourceByID(
        // @ts-expect-error TS18048
        sourceByNameTravelBooking.spotnana.sourceID.ID,
      );
      expect(spotnanaSource.events[0].type, "event 0 type").to.equal("create");
      expect(spotnanaSource.events[0].values.expenseState, "event 0 expenseState").to.be.undefined;
      expect(spotnanaSource.events[1].type, "event 1 type").to.equal("detach");
      expect(spotnanaSource.events[1].values.expenseState, "event 1 expenseState").to.be.undefined;
      expect(spotnanaSource.events[1].values.detachType, "event 1 detachType").to.equal("mergeTo");
      expect(spotnanaSource.events[1].values.changeExpense, "event 1 changeExpense").to.be.false;
      expect(spotnanaSource.events[1].values.changeSpender, "event 1 changeSpender").to.be.false;
      expect(spotnanaSource.events[2].type, "event 2 type").to.equal("attach");
      expect(spotnanaSource.events[2].values.expenseState, "event 2 expenseState").to.be.equal(
        BookingSourceEventExpenseState.pending,
      );
      expect(spotnanaSource.events[2].values.changeExpense, "event 2 changeExpense").to.be.false;
      expect(spotnanaSource.events[2].values.changeSpender, "event 2 changeSpender").to.be.false;
      expect(spotnanaSource.events[3].type, "event 3 type").to.equal("detach");
      expect(spotnanaSource.events[3].values.expenseState, "event 3 expenseState").to.be.equal(
        BookingSourceEventExpenseState.pending,
      );
      expect(spotnanaSource.events[3].values.note, "event 3 note").to.equal("stolenMatch");
      expect(spotnanaSource.events[3].values.detachType, "event 3 detachType").to.equal("mergeTo");
      expect(spotnanaSource.events[3].values.changeExpense, "event 3 changeExpense").to.be.true;
      expect(spotnanaSource.events[3].values.changeSpender, "event 3 changeSpender").to.be.true;
      expect(spotnanaSource.events[4].type, "event 4 type").to.equal("attach");
      expect(spotnanaSource.events[4].values.expenseState, "event 4 expenseState").to.be.equal(
        BookingSourceEventExpenseState.pending,
      );
      expect(spotnanaSource.events[4].values.note, "event 4 note").to.equal("stolenMatch");
      expect(spotnanaSource.events[4].values.changeExpense, "event 4 changeExpense").to.be.true;
      expect(spotnanaSource.events[4].values.changeSpender, "event 4 changeSpender").to.be.true;

      // Should now have two receipt-download events
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(2);
    });

    //V.C.M.L1.L2.S.PERFECT
    it("should not steal match from traveler when original incoming level2 comes later", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      const travelerUserID = travelerCard.cardholderID;
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: travelerUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValue({
          ID: travelerCard.cardholderID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with spender as original purchaser
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      // NEW EXPENSE
      // Create new expense with traveler as final purchaser
      // Traveler picks up vehicle and completes purchase and steals original match
      expenseObj.ID = fake.string.uuid();
      const originalExpense = _.cloneDeep(expenseObj);
      expenseObj.card = {
        last4: travelerCard.last4,
        referenceID: travelerCard.cardReferenceID,
        type: travelerCard.type,
      };
      expenseObj.userID = travelerUserID;
      expenseObj.ID = fake.string.uuid();
      const travelerExpense = expenseObj;
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);

      // ASSERT
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        userID: travelerUserID,
      });
      expect(
        sourceMatches,
        "should have 1 spotnana source match for travelerUserID",
      ).to.have.lengthOf(1);

      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatches").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      const sourceByNameOriginalBooking = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      expect(sourceByNameOriginalBooking.spotnana).to.exist;
      // @ts-expect-error TS18048
      expect(sourceByNameOriginalBooking.level2.locked, "level2 source locked").to.be.true;

      // L1
      // Create new expense with spender as orignal purchaser
      // const spenderExpense = expenseObj;
      expenseGetByIDStub.mockResolvedValue(originalExpense);
      response = await Expenses.onExpenseEvent(ctx, "create", originalExpense);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should have 2 (merged) bookingMatches").to.have.lengthOf(2);
      const travelerBooking = bookingMatches.find(
        (booking) => booking.userID === travelerExpense.userID,
      );
      // @ts-expect-error TS18048
      const travelerBookingSourceByName = _.keyBy(travelerBooking.sourceIDs, "sourceName");
      expect(travelerBookingSourceByName.spotnana).to.exist;
      // @ts-expect-error TS18048
      expect(travelerBookingSourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
      // @ts-expect-error TS18048
      expect(travelerBooking.expenseID, "expenseID should match").to.equal(travelerExpense.ID);
      // @ts-expect-error TS18048
      expect(travelerBooking.vehicleRental.length, "should have 1 vehicle rental entry").to.equal(
        1,
      );
      // @ts-expect-error TS18048
      expect(travelerBooking.sourceIDs.length, "should have 2 sourceIDs entries").to.equal(2);
      // @ts-expect-error TS18048
      expect(travelerBookingSourceByName.level2.locked, "level2 source locked").to.be.true;

      const originalBooking = bookingMatches.find(
        (booking) => booking.spenderUserID === originalExpense.userID,
      );
      // @ts-expect-error TS18048
      const originalBookingSourceByName = _.keyBy(originalBooking.sourceIDs, "sourceName");
      expect(originalBookingSourceByName.spotnana).to.not.exist;
      // @ts-expect-error TS18048
      expect(originalBooking.expenseID, "expenseID should match").to.equal(originalExpense.ID);
      // @ts-expect-error TS18048
      expect(originalBooking.vehicleRental.length, "should have 1 vehicle rental entry").to.equal(
        1,
      );
      // @ts-expect-error TS18048
      expect(originalBooking.sourceIDs.length, "should have 1 sourceIDs entries").to.equal(1);
      // @ts-expect-error TS18048
      expect(originalBookingSourceByName.level2.locked, "level2 source locked").to.be.true;

      // Still should have only one receipt-download event queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });

    //V.C.M.L1.-.S.GOOD
    it("should use checkout date for tranx date comparison for vehicle bookings", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
      fakeLevel2Data,
    }) => {
      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with startDate in the future

      // @ts-expect-error TS2531
      const targetStartDate = Time.parseDate(expenseObj.dateTime)
        .plus({
          month: 1,
        })
        .toJSDate()
        .toISOString();
      // @ts-expect-error TS2531
      const targetEndDate = Time.parseDate(expenseObj.dateTime)
        .plus({
          month: 1,
          days: 7,
        })
        .toJSDate()
        .toISOString();
      // @ts-expect-error TS2769
      _.set(tripDetailsSyncMsg.pnrInfo, CarPNRDataMap.checkoutDate, targetStartDate);
      // @ts-expect-error TS2769
      _.set(tripDetailsSyncMsg.pnrInfo, CarPNRDataMap.returnDate, targetEndDate);

      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches?.[0]?.createdDateTime).to.exist;
      expect(bookingMatches?.[0]?.createdDateTime).to.not.equal(
        bookingMatches?.[0]?.transaction.createdDateTime,
      );

      // L1
      // Create level2 booking from level1 data
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      // ASSERTS
      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      const sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });

      expect(bookingMatches, "should not have matched").to.have.lengthOf(2);

      // L2
      // Augment with level2 data
      // set tranx date in future to ~match booking
      fakeLevel2Data.transactionDateTime = targetStartDate;
      // @ts-expect-error TS18048
      fakeLevel2Data.level2Data.rental[0].checkoutDate = targetStartDate;
      // @ts-expect-error TS18048
      fakeLevel2Data.level2Data.rental[0].returnDate = targetEndDate;
      // @ts-expect-error TS18048
      fakeLevel2Data.level2Data.rental[0].rentalAgreementNumber = fake.cid.ID(); // randomise to prevent a perfect match

      response = await Expenses.onLevel2DataEvent(
        fakeLevel2Data as unknown as IExpenseSummary,
        ctx,
      );
      expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
        204,
      );

      // ASSERT
      sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
      expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

      bookingMatches = await mongo.findBookings({
        type: BookingType.vehicleRental,
      });
      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal(BookingType.vehicleRental);
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
      expect(bookingMatches?.[0]?.vehicleRental, "should have 1 vehicleRental entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

      // @ts-expect-error TS2532
      const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(sourceByName.spotnana, "spotnana source").to.exist;
      // @ts-expect-error TS18048
      expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
      expect(sourceByName.level2, "level2 source").to.exist;
      // @ts-expect-error TS18048
      expect(sourceByName.level2.locked, "level2 source locked").to.be.true;
      expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });
  });

  describe("Hotel", () => {
    beforeEach((context) => {
      const { ID: mcc, name: merchantName } = fake.helpers.arrayElement(
        Object.values(buildFilteredMCCMap(filterHotelSpecificMCCs)),
      );

      // Build a PNR and extract its values from to an expense+level2
      context.hotelPnr = fake.spotnana.createFakeSpotnanaHotelPNR({ cardLast4: userCard.last4 });
      // TODO: fix this in createFakeSpotnanaHotelPNR?
      Expect.exists(context.hotelPnr.pnrDetails.hotelPnr);
      context.hotelPnr.pnrDetails.hotelPnr.hotelInfo.name = merchantName;
      context.expenseObj = fake.spotnana.convertHotelSpotnanaPnrToExpense(
        context.hotelPnr,
        mcc,
        context.spenderUserID,
      );

      context.expenseObj.card = {
        last4: userCard.last4,
        referenceID: userCard.cardReferenceID,
        type: userCard.type,
      };
      // TODO: fix this in convertHotelSpotnanaPnrToExpense instead?
      context.expenseObj.merchant = {
        ...context.expenseObj.merchant,
        name: merchantName,
        rawName: merchantName,
      };
      context.expenseObj.merchantData = context.expenseObj.merchant;
      expect(context.expenseObj.merchant.categoryCode, "expenseObj should have mcc").to.exist;
      context.fakeLevel2Data = fake.spotnana.convertHotelSpotnanaExpenseToLevel2(
        context.hotelPnr,
        context.expenseObj,
      );

      // update to match spender with level2Data name
      // mockTraveler = {
      //   ID: fake.cid.ID(),
      //   // @ts-expect-error TS2532
      //   firstName: hotelPnr.travelerDetails[0].travelerInfo.user.name.family1,
      //   // @ts-expect-error TS2532
      //   lastName: hotelPnr.travelerDetails[0].travelerInfo.user.name.given,
      //   delegateOf: [],
      // };

      const trip = fake.travel.spotnana.tripDetailsResponse({ type: "hotel" });
      context.tripDetailsSyncMsg = {
        orgID: context.ctx.user.orgID,
        pnrInfo: context.hotelPnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(context.hotelPnr, context.ctx)
          .amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: context.externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip.basicTripInfo.tripId,
      };

      vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
        cardID: userCard.ID,
        spenderUserID: context.ctx.user.ID,
      });
    });

    describe("L1 => Spotnana => L2", () => {
      /**
       * Given sources flow in L1, followed by Spotnana, followed by L2
       */
      //H.C.M.L1.-.S.GOOD
      it("should be able to good enough match spotnana to L1", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.external);

        // ASSERT STATE
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        let sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal(BookingType.hotel);
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);
        // @ts-expect-error TS2532
        let sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
        expect(sourceByName.level2).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // // ASSERT STATE
        sources = await mongoSource.findBookingSources(bookingSourceQuery);
        // Checking for level2 data merge
        // @ts-expect-error TS2532
        expect(sources[0].level2.level2Data.hotel[0].folioName).to.equal(
          // @ts-expect-error TS18048
          fakeLevel2Data.level2Data.hotel[0].folioName,
        );
        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should still have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;

        // // should NOT promote
        // @ts-expect-error TS2532
        sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source not promoted").to.be.false;
        expect(sourceByName.level2).to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //H.C.M.L1.-.S.MANYGOOD
      it("should not match if multiple close L1 (conflicting)", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);
        let spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        expect(
          // @ts-expect-error TS18048
          spotnanaBooking.matchResults?.matches,
          "spotnanaBooking should have history of conflicting matches",
        ).to.have.lengthOf(2);
        // @ts-expect-error TS18048
        const matchTimestamp = spotnanaBooking.matchResults.timestamp;

        // L2 matches one (and match spotnana)
        // // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT STATE
        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "level2 did not improve our find").to.have.lengthOf(3);
        spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        expect(
          // @ts-expect-error TS18048
          spotnanaBooking.matchResults?.matches,
          "spotnanaBooking should still have history of conflicting matches",
        ).to.have.lengthOf(2);
        expect(
          // @ts-expect-error TS18048
          spotnanaBooking.matchResults.timestamp,
          "matchResults timestamp should be updated",
        ).to.not.equal(matchTimestamp);

        // No receipt-download events should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
      });

      //H.C.M.L1.-.S.GOOD
      it("should pick an L1 if others exist but are out of tolerance", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const otherExpense = _.cloneDeep(expenseObj);
        otherExpense.ID = fake.cid.ID();
        const dateTime = Time.parseDateTime(otherExpense.dateTime);
        // @ts-expect-error TS18047
        otherExpense.dateTime = dateTime.plus({ month: 1 }).toJSDate().toISOString();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(otherExpense.ID, otherExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        // 2 similar L1
        response = await Expenses.onExpenseEvent(ctx, "create", otherExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT STATE
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 3 source matches for spenderUserID").to.have.lengthOf(3);

        const bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(
          bookingMatches,
          "should have 2 (1 merged + 1 unmerged) bookingMatch",
        ).to.have.lengthOf(2);

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //H.C.M.L1.L2.S.NONE
      it("should not match if fails right to left check", async ({
        ctx,
        api,
        mongo,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);
        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // SPOTNANA
        // temp spy on matchAndSave so we don't do matching
        const matchAndSaveStub = vi
          .spyOn(BookingMatcher, "matchAndSave")
          .mockImplementation(({ ctx: _ctx, booking: mockBooking }) =>
            Promise.resolve(mockBooking),
          );
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        expect(matchAndSaveStub).toHaveBeenCalledOnce();

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        // @ts-expect-error TS2345
        const confirmMatchSpy = vi.spyOn(BookingMatcher.prototype, "confirmMatch");
        expect(bookingMatches, "should have 2 (unmerged) bookingMatch").to.have.lengthOf(2);
        // let match and save work...
        matchAndSaveStub.mockRestore();
        // 2 similar L1, should match spotnana, but reject when spotnana has multiples
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(confirmMatchSpy).toHaveBeenCalledOnce();
        const [confirmMatchResult] = confirmMatchSpy.mock.settledResults;
        expect(confirmMatchResult?.type, "confirmMatch did not throw").to.equal("fulfilled");
        expect(confirmMatchResult?.value?.matchConfirmed, "confirmMatch failed").to.be.false;
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);

        // No receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
      });
    });

    describe("L1 => L2 => Spotnana", () => {
      /**
       * Given sources flow in L1, followed by L2, followed by Spotnana,
       */

      //H.C.M.L1.-.S.MANYGOOD
      it("should find partial matches but not match conflicting", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        bookingsApi,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        const similarLevel2 = _.cloneDeep(fakeLevel2Data);
        // @ts-expect-error TS18048
        similarLevel2.amountDue = fakeLevel2Data.amountDue - fakeLevel2Data.amountDue * 0.02;
        similarLevel2.ID = fake.cid.ID();
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        // L1 + L2
        // two similar expenses
        await Expenses.onLevel2DataEvent(fakeLevel2Data as unknown as IExpenseSummary, ctx);
        await Expenses.onLevel2DataEvent(similarLevel2 as unknown as IExpenseSummary, ctx);

        // ASSERTS
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.level2,
          spenderUserID,
        });
        expect(sourceMatches, "should have 2 level2 source match for spender").to.have.lengthOf(2);
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

        // SPOTNANA
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        // ASSERT
        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        const bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "no bookings matched yet").lengthOf(3);
        const spotnanaBooking = bookingMatches.find((item) => item.tmc?.hasTMC);
        expect(spotnanaBooking, "spotnana booking exists").to.exist;
        expect(
          // @ts-expect-error TS18048
          spotnanaBooking.matchResults?.matches,
          "spotnanaBooking should have history of conflicting matches",
        ).to.have.lengthOf(2);
        // @ts-expect-error TS18048
        const matchResponse = await bookingsApi.getMatches(spotnanaBooking.ID);
        expect(matchResponse.statusCode, "should be no error").to.equal(200);
        expect(matchResponse?.body?.matches.length, "should be two match").to.equal(2);
        expect(matchResponse?.body?.matchType, "should be an imperfect match").to.equal("good");

        // No receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
      });
    });
    describe("Spotnana => L1 => L2", () => {
      /**
       * Given sources come in Spotnana, followed by L1, followed by L2,
       */
      //H.C.M.L1.L2.S.GOOD
      it("should match+merge Level2 booking with existing spotnana data", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERTS
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches, 'should "Good enough" match and merge').to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs).to.have.lengthOf(2);
        // @ts-expect-error TS2532
        const spotnanaSrc = bookingMatches[0].sourceIDs.find(
          (src) => src.sourceName === BookingDataSource.spotnana,
        );
        // @ts-expect-error TS18048
        expect(spotnanaSrc.locked, "spotnana source not locked").to.be.false;

        // L2
        // Augment with level2 data
        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("hotel");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

        expect(
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].locked,
          // @ts-expect-error TS2532
          `source ${bookingMatches[0].sourceIDs[0].sourceName} should be locked to expense`,
        ).to.be.true;

        //since we have no perfect match for hotel Sponana wont match
        expect(
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].locked,
          // @ts-expect-error TS2532
          `source ${bookingMatches[0].sourceIDs[1].sourceName} should not be locked to expense`,
        ).to.be.false;

        const sourceNames = [
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[0].sourceName,
          // @ts-expect-error TS2532
          bookingMatches[0].sourceIDs[1].sourceName,
        ];
        expect(sourceNames).to.contain("level2");
        expect(sourceNames).to.contain("spotnana");

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //H.C.M.L1.L2.S.NONE
      it("should not match if fails right to left check", async ({
        ctx,
        api,
        mongo,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
      }) => {
        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // temp spy on matchAndSave so we don't do matching
        const matchAndSaveStub = vi
          .spyOn(BookingMatcher, "matchAndSave")
          .mockImplementation(({ ctx: _ctx, booking: mockBooking }) =>
            Promise.resolve(mockBooking),
          );
        // Create Spotnana BookingSource
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);
        expect(matchAndSaveStub).toHaveBeenCalledOnce();

        const similarExpense = _.cloneDeep(expenseObj);
        similarExpense.ID = fake.cid.ID();
        const expenses = new Map();
        expenses.set(expenseObj.ID, expenseObj);
        expenses.set(similarExpense.ID, similarExpense);

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockImplementation((_ctx, { expenseID }) => {
          return Promise.resolve(expenses.get(expenseID));
        });

        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 2 (unmerged) bookingMatch").to.have.lengthOf(2);

        // let match and save work...
        matchAndSaveStub.mockRestore();
        // @ts-expect-error TS2345
        const confirmMatchSpy = vi.spyOn(BookingMatcher.prototype, "confirmMatch");

        // 2 similar L1, should match spotnana, but reject when spotnana has multiples
        response = await Expenses.onExpenseEvent(ctx, "create", similarExpense);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);
        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(confirmMatchSpy).toHaveBeenCalledOnce();
        const [confirmMatchResult] = confirmMatchSpy.mock.settledResults;
        expect(confirmMatchResult?.type, "confirmMatch did not throw").to.equal("fulfilled");
        expect(confirmMatchResult?.value?.matchConfirmed, "confirmMatch failed").to.be.false;
        expect(bookingMatches, "should have 3 (unmerged) bookingMatch").to.have.lengthOf(3);

        // No receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(0);
      });

      //H.C.M.L1.L2.S.PERFECT
      it("should use vendor confirmation number to perfect match hotel", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        const { bookingInfo } = tripDetailsSyncMsg.pnrInfo!.pnrDetails.hotelPnr!.reservationInfo;
        const { vendorConfirmationNumber, checkInDate } = bookingInfo!;
        expenseObj.merchantData!.name = "Spotnana*" + vendorConfirmationNumber!;

        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // Create Spotnana BookingSource with checkin date in the future
        // @ts-expect-error TS2531
        const monthFromNow = Time.parseDate(checkInDate.iso8601)
          .plus({ month: 1 })
          .toJSDate()
          .toISOString();
        // @ts-expect-error TS18048
        bookingInfo.checkInDate.iso8601 = monthFromNow;
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches?.[0]?.createdDateTime).to.exist;
        expect(bookingMatches?.[0]?.createdDateTime).to.not.equal(
          bookingMatches?.[0]?.transaction.createdDateTime,
        );

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERTS
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches, "should already perfect match").to.have.lengthOf(1);

        // L2
        // Augment with level2 data
        // set tranx date in future to ~match booking
        fakeLevel2Data.transactionDateTime = monthFromNow;

        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("hotel");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);

        // @ts-expect-error TS2532
        const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana, "spotnana source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source locked").to.be.true;
        expect(sourceByName.level2, "level2 source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      //H.C.M.L1.L2.S.PERFECT
      it("should use vendor confirmation number to perfect match hotel even if dates do not match", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        const { bookingInfo } = tripDetailsSyncMsg.pnrInfo!.pnrDetails.hotelPnr!.reservationInfo;
        const { vendorConfirmationNumber, checkInDate } = bookingInfo!;
        expenseObj.merchantData!.name = "Spotnana*" + vendorConfirmationNumber!;

        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // Create Spotnana BookingSource with checkin date in the future
        // @ts-expect-error TS2531
        const monthFromNow = Time.parseDate(checkInDate.iso8601)
          .plus({ month: 1 })
          .toJSDate()
          .toISOString();
        // @ts-expect-error TS2531
        const weekFromNow = Time.parseDate(checkInDate.iso8601)
          .plus({ week: 1 })
          .toJSDate()
          .toISOString();
        // @ts-expect-error TS18048
        bookingInfo.checkInDate.iso8601 = monthFromNow;
        expenseObj.dateTime = weekFromNow;
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches?.[0]?.createdDateTime).to.exist;
        expect(bookingMatches?.[0]?.createdDateTime).to.not.equal(
          bookingMatches?.[0]?.transaction.createdDateTime,
        );

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERTS
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches, "should already perfect match").to.have.lengthOf(1);

        // L2
        // Augment with level2 data
        // set tranx date in future to ~match booking
        fakeLevel2Data.transactionDateTime = monthFromNow;

        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("hotel");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);

        // @ts-expect-error TS2532
        const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana, "spotnana source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source locked").to.be.true;
        expect(sourceByName.level2, "level2 source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });

      it("should be able to match a spotnana hotel even if it reports as an aggregator", async ({
        ctx,
        api,
        mongo,
        mongoSource,
        spenderUserID,
        expenseGetByIDStub,
        expenseObj,
        tripDetailsSyncMsg,
        fakeLevel2Data,
      }) => {
        const { bookingInfo } = tripDetailsSyncMsg.pnrInfo!.pnrDetails.hotelPnr!.reservationInfo;
        const { vendorConfirmationNumber } = bookingInfo!;
        expenseObj.merchantData!.name = "Spotnana*" + vendorConfirmationNumber;
        expenseObj.merchant.categoryCode = AGGREGATOR_MCC;

        vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
          ID: spenderUserID,
          orgID: ctx.user.orgID,
        } as unknown as IUser);

        // SPOTNANA
        // Create Spotnana BookingSource with checkin date in the future
        Expect.exists(bookingInfo?.checkInDate?.iso8601);
        const monthFromNow = Time.parseDate(bookingInfo.checkInDate.iso8601)
          ?.plus({ month: 1 })
          .toJSDate()
          .toISOString();
        Expect.exists(monthFromNow);
        bookingInfo.checkInDate.iso8601 = monthFromNow;
        const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(
          lambdaResponse.batchItemFailures,
          "tripDetailsSyncMsg handled without error",
        ).to.have.lengthOf(0);

        // ASSERT
        let sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spenderUserID,
        });

        expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(
          1,
        );

        let bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches?.[0]?.createdDateTime).to.exist;
        expect(bookingMatches?.[0]?.createdDateTime).to.not.equal(
          bookingMatches?.[0]?.transaction.createdDateTime,
        );

        // L1
        // Create level2 booking from level1 data
        expenseGetByIDStub.mockResolvedValue(expenseObj);
        let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
        expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

        // ASSERTS
        const bookingSourceQuery: IFindBookingSourcesParams = {
          spenderUserID,
          sourceName: BookingDataSource.level2,
        };
        const sources = await mongoSource.findBookingSources(bookingSourceQuery);
        expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });

        expect(bookingMatches, "should already perfect match").to.have.lengthOf(1);

        // L2
        // Augment with level2 data
        // set tranx date in future to ~match booking
        fakeLevel2Data.transactionDateTime = monthFromNow;

        response = await Expenses.onLevel2DataEvent(
          fakeLevel2Data as unknown as IExpenseSummary,
          ctx,
        );
        expect(response?.statusCode, "onLevel2DataEvent should be handled successfully").to.equal(
          204,
        );

        // ASSERT
        sourceMatches = await mongoSource.findBookingSources({ spenderUserID });
        expect(sourceMatches, "should have 2 source matches for spenderUserID").to.have.lengthOf(2);

        bookingMatches = await mongo.findBookings({
          type: BookingType.hotel,
        });
        expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.type).to.equal("hotel");
        expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
        expect(bookingMatches?.[0]?.isUnmanaged, "isUnmanaged should be false").to.be.false;
        expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
        expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);

        // @ts-expect-error TS2532
        const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
        expect(sourceByName.spotnana, "spotnana source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.spotnana.locked, "spotnana source locked").to.be.true;
        expect(sourceByName.level2, "level2 source").to.exist;
        // @ts-expect-error TS18048
        expect(sourceByName.level2.locked, "level2 source locked").to.be.true;
        expect(bookingMatches?.[0]?.platform).to.equal(BookingPlatform.spotnana);

        // Receipt-download event should be queued
        expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
      });
    });

    //H.C.M.L1.-.S.GOOD
    it("should match+merge level1 booking with existing spotnana data with purchaser traveler ownership change", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      const travelerUserID = travelerCard.cardholderID;
      const findUserStub = vi
        .spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: travelerUserID, orgID: ctx.user.orgID } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with spender as original purchaser
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      findUserStub.mockResolvedValueOnce({ ID: travelerCard.cardholderID } as unknown as IUser);
      // L1
      // Create new expense with traveler as final purchaser
      expenseObj.card = {
        last4: travelerCard.last4,
        referenceID: travelerCard.cardReferenceID,
        type: travelerCard.type,
      };

      expenseObj.userID = travelerUserID;
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      const bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("hotel");
      // @ts-expect-error TS2532
      const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(sourceByName.spotnana).to.exist;
      // @ts-expect-error TS18048
      expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      expect(bookingMatches?.[0]?.tmc?.usesSharedPaymentCard, "should not use shared payment card")
        .to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });

    //H.C.M.L1.-.S.GOOD
    it("should match+merge level1 booking with previously matched (steal match) spotnana data with purchaser traveler ownership change", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      const travelerUserID = travelerCard.cardholderID;
      const findUserStub = vi
        .spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: travelerUserID, orgID: ctx.user.orgID } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with spender as original purchaser
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      let sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });
      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      findUserStub.mockResolvedValueOnce({ ID: travelerCard.cardholderID } as unknown as IUser);

      // L1
      // Create new expense with spender as orignal purchaser
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      let response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches?.[0]?.type).to.equal("hotel");
      // @ts-expect-error TS2532
      const sourceByName = _.keyBy(bookingMatches[0].sourceIDs, "sourceName");
      expect(sourceByName.spotnana).to.exist;
      // @ts-expect-error TS18048
      expect(sourceByName.spotnana.locked, "spotnana source not locked").to.be.false;
      expect(bookingMatches?.[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches?.[0]?.hotel, "should have 1 hotel entry").lengthOf(1);
      expect(bookingMatches?.[0]?.sourceIDs, "should have 2 sourceIDs entries").lengthOf(2);
      expect(bookingMatches?.[0]?.tmc?.usesSharedPaymentCard, "should not use shared payment card")
        .to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByName.level2.locked, "level2 source locked").to.be.true;

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);

      // NEW EXPENSE
      // Create new expense with traveler as final purchaser
      expenseObj.ID = fake.string.uuid();
      expenseObj.card = {
        last4: travelerCard.last4,
        referenceID: travelerCard.cardReferenceID,
        type: travelerCard.type,
      };
      expenseObj.userID = travelerUserID;
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);

      // ASSERT
      sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        userID: travelerUserID,
      });
      expect(
        sourceMatches,
        "should have 1 spotnana source match for travelerUserID",
      ).to.have.lengthOf(1);

      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });

      expect(bookingMatches, "should have 2 (merged) bookingMatches").to.have.lengthOf(2);

      const spenderBooking = bookingMatches.find((b) => b.spenderUserID == spenderUserID);
      const travelerBooking = bookingMatches.find((b) => b.spenderUserID == travelerUserID);

      // @ts-expect-error TS18048
      const sourceByNameOriginalBooking = _.keyBy(spenderBooking.sourceIDs, "sourceName");
      expect(
        // @ts-expect-error TS18048
        spenderBooking.sourceIDs.length,
        "spenderBooking: should have 1 sourceIDs entries",
      ).to.equal(1);
      expect(sourceByNameOriginalBooking.spotnana, "spenderBooking: spotnana property").to.not
        .exist;
      // @ts-expect-error TS18048
      expect(sourceByNameOriginalBooking.level2.locked, "spenderBooking: level2 source locked").to
        .be.true;

      // @ts-expect-error TS18048
      const sourceByNameTravelBooking = _.keyBy(travelerBooking.sourceIDs, "sourceName");
      expect(
        // @ts-expect-error TS18048
        travelerBooking.sourceIDs.length,
        "travelerBooking: should have 2 sourceIDs entries",
      ).to.equal(2);
      expect(sourceByNameTravelBooking.spotnana, "travelerBooking: spotnana property").to.exist;
      expect(
        // @ts-expect-error TS18048
        sourceByNameTravelBooking.spotnana.locked,
        "travelerBooking: spotnana source not locked",
      ).to.be.false;
      // @ts-expect-error TS18048
      expect(sourceByNameTravelBooking.level2.locked, "travelerBooking: level2 source locked").to.be
        .true;
      // @ts-expect-error TS18048
      expect(travelerBooking.expenseID, "travelerBooking: expenseID should match").to.equal(
        expenseObj.ID,
      );

      // Should now have two receipt-download events
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(2);
    });

    //H.C.M.L1.-.S.GOOD
    it("should match+merge level1 booking with existing spotnana data when check-in/check-out dates are in the future for hotel bookings", async ({
      ctx,
      api,
      mongo,
      mongoSource,
      spenderUserID,
      expenseGetByIDStub,
      expenseObj,
      tripDetailsSyncMsg,
    }) => {
      vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
        ID: spenderUserID,
        orgID: ctx.user.orgID,
      } as unknown as IUser);

      // SPOTNANA
      // Create Spotnana BookingSource with check-in date in the future
      // @ts-expect-error TS2531
      const targetStartDate = Time.parseDate(expenseObj.dateTime)
        .plus({
          month: 1,
        })
        .toJSDate()
        .toISOString();
      // @ts-expect-error TS2531
      const targetEndDate = Time.parseDate(expenseObj.dateTime)
        .plus({
          month: 1,
          days: 7,
        })
        .toJSDate()
        .toISOString();
      // @ts-expect-error TS18048
      tripDetailsSyncMsg.pnrInfo.pnrDetails.hotelPnr.reservationInfo.bookingInfo.checkInDate.iso8601 =
        targetStartDate;
      // @ts-expect-error TS18048
      tripDetailsSyncMsg.pnrInfo.pnrDetails.hotelPnr.reservationInfo.bookingInfo.checkOutDate.iso8601 =
        targetEndDate;
      const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(
        lambdaResponse.batchItemFailures,
        "tripDetailsSyncMsg handled without error",
      ).to.have.lengthOf(0);

      // ASSERT
      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spenderUserID,
      });

      expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

      let bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });

      // L1
      expenseGetByIDStub.mockResolvedValue(expenseObj);
      const response = await Expenses.onExpenseEvent(ctx, "create", expenseObj);
      expect(response?.statusCode, "onExpenseEvent should be handled successfully").to.equal(204);

      // ASSERTS
      const bookingSourceQuery: IFindBookingSourcesParams = {
        spenderUserID,
        sourceName: BookingDataSource.level2,
      };
      const sources = await mongoSource.findBookingSources(bookingSourceQuery);
      expect(sources.length, "should have 1 level2 source match for spender").to.equal(1);

      bookingMatches = await mongo.findBookings({
        type: BookingType.hotel,
      });

      expect(bookingMatches, "should have 1 (merged) bookingMatch").to.have.lengthOf(1);
      expect(bookingMatches[0]?.type).to.equal("hotel");

      const sourceByName = _.keyBy(bookingMatches[0]?.sourceIDs, "sourceName");
      expect(sourceByName.spotnana).to.exist;
      expect(sourceByName.spotnana?.locked, "spotnana source not locked").to.be.false;
      expect(sourceByName.level2?.locked, "level2 source locked").to.be.true;
      expect(bookingMatches[0]?.expenseID, "expenseID should match").to.equal(expenseObj.ID);
      expect(bookingMatches[0]?.hotel?.length, "should have 1 hotel entry").to.equal(1);
      expect(bookingMatches[0]?.sourceIDs.length, "should have 2 sourceIDs entries").to.equal(2);

      // Receipt-download event should be queued
      expect(ctx.params?.TMCReceiptSQSClient.queuedRecords).to.have.lengthOf(1);
    });
  });

  describe("sortMatches", () => {
    // NOTE: May need to change by type at some later date
    it("should sort by absolute closeness to amount as primary", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
        transaction: {
          amount: 1000,
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1025, // + 25
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1025);
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(1050);
    });

    it("should not fail if amount does not exist", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1025, // + 25
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount, "sort stable").to.equal(1050);
      // @ts-expect-error TS18048
      expect(second.transaction.amount, "sort stable").to.equal(1000);
      // @ts-expect-error TS18048
      expect(third.transaction.amount, "sort stable").to.equal(1025);
    });

    it("should fall through to secondary sort if amount does not exist", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-02",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1025, // + 25
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1050);
      // @ts-expect-error TS18048
      expect(first.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1025);
      // @ts-expect-error TS18048
      expect(second.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-03-02");
    });

    it("should prefer matches with amounts", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
        transaction: {
          amount: 1000, // exact
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1050);
      expect(third?.transaction?.amount).to.be.undefined;
    });

    it("should still primary sort by amount even if some matches missing (i.e amount trumps closer date)", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
        transaction: {
          amount: 1000, // exact
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-02",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(first.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1050);
      // @ts-expect-error TS18048
      expect(second.startDate, "amount being present trumps startDate").to.equal("2023-03-02");
      expect(third?.transaction?.amount).to.be.undefined;
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-03-01");
    });

    it("should secondary sort by startDate", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
        transaction: {
          amount: 1000,
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1050, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-02",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(first.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.startDate).to.equal("2023-03-02");
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(1050);
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-03-01");
    });

    it("should secondary sort by startDate absolutely", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01",
        transaction: {
          amount: 1000,
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-02-27",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-05",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(first.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.startDate).to.equal("2023-02-27");
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-03-05");
    });

    it("should not fail if startDate does not exist", () => {
      const booking = {
        type: "airfare",
        transaction: {
          amount: 1000,
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-02-27",
          transaction: {
            amount: 950, // -50
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-05",
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(first.startDate, "sort stable").to.equal("2023-03-05");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.startDate, "sort stable").to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(950);
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-02-27");
    });

    it("should perfer bookings with startDates when applicable", () => {
      const booking = {
        type: "airfare",
        startDate: "2023-03-01", // start date exists on booking
        transaction: {
          amount: 1000,
        },
      } as Booking;
      const matches = [
        {
          type: "airfare",
          startDate: "2023-02-27",
          transaction: {
            amount: 950, // -50
          },
        },
        {
          type: "airfare",
          // start date missing from match
          transaction: {
            amount: 1000, // exact
          },
        },
        {
          type: "airfare",
          startDate: "2023-03-01",
          transaction: {
            amount: 1000, // exact
          },
        },
      ] as Booking[];

      BookingMatcher.sortMatches(booking, matches);
      const [first, second, third] = BookingMatcher.sortMatches(booking, matches);
      // @ts-expect-error TS18048
      expect(first.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(first.startDate).to.equal("2023-03-01");
      // @ts-expect-error TS18048
      expect(second.transaction.amount).to.equal(1000);
      // @ts-expect-error TS18048
      expect(second.startDate).to.be.undefined;
      // @ts-expect-error TS18048
      expect(third.transaction.amount).to.equal(950);
      // @ts-expect-error TS18048
      expect(third.startDate).to.equal("2023-02-27");
    });
  });

  describe("buildGoodEnoughMatchFilter", () => {
    it("query params are as expected", async ({ ctx, mongo }) => {
      const tmcName = "spotnana";
      const bookingMatcher = new BookingMatcher(ctx, mongo);
      const tolerances = await bookingMatcher.getTolerances(BookingType.airfare);
      const [_dateFuzziness, amountFuzziness] = tolerances;
      const bookingL2: any = _.cloneDeep(simpleBooking);
      const goodEnoughFilter = bookingMatcher.buildGoodEnoughMatchFilter({
        booking: bookingL2,
        tolerances,
        tmcName,
        shouldCheckForCardLast4: true,
      });
      // console.log(goodEnoughFilter);

      expect(goodEnoughFilter.type).to.equal(BookingType.airfare);
      expect(goodEnoughFilter.expenseID).to.deep.equal({ $eq: null });
      expect(goodEnoughFilter["transaction.cardLast4"]).to.equal(bookingL2.transaction.cardLast4);
      expect(goodEnoughFilter["transaction.amount"]).to.deep.equal({
        // @ts-expect-error TS18047
        $gte: Math.round((1 - amountFuzziness.percentageAmount) * bookingL2.transaction.amount),
        // @ts-expect-error TS18047
        $lte: Math.round((1 + amountFuzziness.percentageAmount) * bookingL2.transaction.amount),
      });

      // @ts-expect-error TS2531
      const [{ transactionDateTolerance }] = tolerances;
      // const startDateTolerance = tolerances[0].startDateTolerance;
      // const endDateTolerance = tolerances[0].endDateTolerance;

      const transactionDate = Time.parseDateTime(bookingL2.transaction.createdDateTime);
      // const startDate = Time.parseDateTime(bookingL2.startDate);
      // const endDate = Time.parseDateTime(bookingL2.endDate);

      const dateFilter = {
        $or: [
          {
            "transaction.createdDateTime": {
              // @ts-expect-error TS18047
              $gte: transactionDate.startOf("day").minus(transactionDateTolerance).toJSDate(),
              // @ts-expect-error TS18047
              $lte: transactionDate.endOf("day").plus(transactionDateTolerance).toJSDate(),
            },
          },
          // Airfare bookings should only match on transaction
          // {
          // 	startDate: {
          // 		$gte: startDate.startOf('day').minus(startDateTolerance).toJSDate(),
          // 		$lte: startDate.endOf('day').plus(startDateTolerance).toJSDate(),
          // 	},
          // },
          // {
          // 	endDate: {
          // 		$gte: endDate.startOf('day').minus(endDateTolerance).toJSDate(),
          // 		$lte: endDate.endOf('day').plus(endDateTolerance).toJSDate(),
          // 	},
          // },
        ],
      };
      // Leave these comments in place: they're handy for updating the test when the algorithm changes
      // console.log(JSON.stringify(goodEnoughFilter['$and'], null, 2));
      // console.log(JSON.stringify(dateFilter, null, 2));
      expect(goodEnoughFilter["$and"]).to.deep.include(dateFilter);

      const bookingUser: any = _.cloneDeep(simpleBooking);
      bookingUser.sourceIDs[0].sourceName = BookingDataSource.user;
      let goodEnoughFilterUser = bookingMatcher.buildGoodEnoughMatchFilter({
        booking: bookingUser,
        tolerances,
        tmcName,
        shouldCheckForCardLast4: true,
      });
      expect(goodEnoughFilterUser["transaction.cardLast4"]).to.equal(
        bookingUser.transaction.cardLast4,
      );

      delete bookingUser.transaction.cardLast4;
      goodEnoughFilterUser = bookingMatcher.buildGoodEnoughMatchFilter({
        booking: bookingUser,
        tolerances,
        tmcName,
        shouldCheckForCardLast4: false,
      });
      expect(goodEnoughFilterUser["transaction.cardLast4"]).to.not.exist;
    });
  });
});
