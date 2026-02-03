import {
  afterAll,
  describe,
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type MockInstance,
} from "vitest";

import {
  BookingDataSource,
  BookingType,
  Expenses as ExpenseService,
  Merchants as MerchantsService,
  Receipts,
  TravelDataUtils,
  Users,
  type IMerchant,
} from "@core/center-sdk";
import {
  FeatureTogglesV2,
  Utils,
  type IContext,
  type IPaginatedResponse,
  type IUser,
} from "@core/common";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";
import { SpotnanaPnrHandler } from "@core/tmcs";

import { Booking } from "../Booking";
import { BookingMatcher } from "../BookingMatcher";
import { SpotnanaBookingSource } from "../bookingSource";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import {
  createExpenseWithMerchant,
  sampleTMCReceiptSyncSQSMsg,
  sampleTripDetailsSyncSQSMsg,
} from "./mocks";
import { AGGREGATOR_MCC, setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import { EventBus, TMCReceiptSQSClient, TMCTripDetailsSyncClient } from "./utils";

type LocalTestContext = {
  ctx: IContext;
  expenseGetByIDStub: MockInstance;
  matchAndSaveSpy: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe.sequential("Expense Association", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    // mock some common functionality
    context.expenseGetByIDStub = vi.spyOn(ExpenseService, "getByID");
    context.expenseGetByIDStub.mockImplementation(() => {
      throw new Error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
    });

    vi.spyOn(MerchantsService, "getMerchantByKeywords").mockImplementation(
      (_ctx: IContext, keywords: string[], bookingType?: BookingType) => {
        return Promise.resolve({
          items: [
            {
              ID: fake.cid.ID(),
              name: keywords[0],
              bookingType: bookingType ?? BookingType.none,
            },
          ],
        } as IPaginatedResponse<IMerchant>);
      },
    );

    const togglesStub = vi.spyOn(FeatureTogglesV2, "orgHasToggle");
    togglesStub.mockResolvedValue(true);

    context.ctx.user = context.testUsers.financeManager;

    // Ensure we don't try to actually get/upload a receipt; it just fills the console with errors
    vi.spyOn(TravelDataUtils, "getReceipt").mockResolvedValue(undefined as unknown as Buffer);
    vi.spyOn(Receipts, "uploadReceipt").mockResolvedValue();
    vi.spyOn(Receipts, "getUploadUrl").mockResolvedValue("");

    return runAfter;
  });

  it("should be able to attach a booking to an OOP expense", async ({
    api,
    bookingsApi,
    expenseGetByIDStub,
    ctx,
    expect,
    mongo,
    mongoSource,
  }) => {
    // Silence logged errors (value doesn't matter because other inner calls are also mocked)
    expenseGetByIDStub.mockResolvedValue("12345");

    const booking = Booking.createFromJson({
      userID: ctx.user.ID,
      orgID: ctx.user.orgID,
      type: BookingType.airfare,
      ID: Utils.newID(),
      sourceIDs: [],
      expenseID: null,
    } as unknown as Booking);

    await mongo.createBooking(booking);

    // Make sure the booking is valid and has at least one source (not level2, to be appropriate for this test)
    const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
      ctx.user.orgID,
      "externalOrgID",
      BookingType.airfare,
      {
        originatingAirline: "DL",
      },
    );
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    await spotnanaSource.mergeSpotnanaData(ctx, tripDetailsMsg);
    await mongo.attachSource(booking, await mongoSource.upsertBookingSource(spotnanaSource), false);

    const responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );
    expect(responseGetBookingByID.body?.sourceIDs, "should have 1 sourceID").to.have.lengthOf(1);
    Expect.exists(responseGetBookingByID?.body);

    let tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responseGetBookingByID?.body);
    let result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(
      1,
      "shouldn't process receipt if no expenseID provided",
    );

    const responsePatchBooking = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/expenseID", value: Utils.newID() },
    ]);
    expect(responsePatchBooking.statusCode, "should be able to patch a booking").to.equal(200);
    expect(responsePatchBooking.body?.expenseID, "should have an expenseID on a booking").to.exist;
    expect(responsePatchBooking.body?.sourceIDs, "should now have 2 sourceIDs").to.have.lengthOf(2);

    Expect.exists(responsePatchBooking.body);
    tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responsePatchBooking.body);
    result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");

    // TODO TRAV-1941 confirm everything attached and nothing left behind
    const allBookings = await mongo.getAllBookings();
    expect(allBookings, "should only have 1 booking").to.have.lengthOf(1);
    const allSources = await mongoSource.getAllBookingSources();
    expect(allSources, "should have two sources").to.have.lengthOf(2);
  });

  it("should be able to unmatch a booking from an OOP expense", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    mongo,
    mongoSource,
    bookingsApi,
    api,
  }) => {
    expenseGetByIDStub.mockResolvedValue(true);

    const booking = Booking.createFromJson({
      userID: ctx.user.ID,
      orgID: ctx.user.orgID,
      type: BookingType.airfare,
      ID: Utils.newID(),
      sourceIDs: [],
      expenseID: null,
    } as unknown as Booking);

    await mongo.createBooking(booking);

    // Make sure the booking is valid and has at least one source (not level2, to be appropriate for this test)
    const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
      ctx.user.orgID,
      "externalOrgID",
      BookingType.airfare,
      {
        originatingAirline: "DL",
      },
    );
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    await spotnanaSource.mergeSpotnanaData(ctx, tripDetailsMsg);
    await mongo.attachSource(booking, await mongoSource.upsertBookingSource(spotnanaSource), false);

    let responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );
    expect(responseGetBookingByID.body?.sourceIDs, "should have 1 sourceID").to.have.lengthOf(1);
    Expect.exists(responseGetBookingByID.body);

    const expenseID = fake.cid.ID();

    let tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responseGetBookingByID?.body);
    let result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(
      1,
      "shouldn't process receipt if no expenseID provided",
    );

    const responsePatchBooking = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/expenseID", value: expenseID },
    ]);

    expect(responsePatchBooking.statusCode, "should be able to patch a booking").to.equal(200);
    expect(responsePatchBooking.body?.expenseID, "should have an expenseID on a booking").to.equal(
      expenseID,
    );
    expect(responsePatchBooking.body?.sourceIDs, "should have 2 sourceIDs").to.have.lengthOf(2);

    Expect.exists(responsePatchBooking.body);
    tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responsePatchBooking.body);
    result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");

    let allBookings = await mongo.getAllBookings();
    expect(allBookings, "should only have 1 booking").to.have.lengthOf(1);
    let allSources = await mongoSource.getAllBookingSources();
    expect(allSources, "should have 2 sources").to.have.lengthOf(2);

    const responsePatchBookingAgain = await bookingsApi.patchBooking(booking.ID, [
      { op: "remove", path: "/expenseID" },
    ]);

    expect(
      responsePatchBookingAgain.statusCode,
      "should able to patch a booking that already has expense attached",
    ).to.equal(200);
    expect(
      responsePatchBookingAgain.body?.expenseID,
      "should still have an expenseID on the booking",
    ).to.equal(expenseID);
    expect(responsePatchBookingAgain.body?.sourceIDs, "should have 1 sourceID").to.have.lengthOf(1);
    expect(
      responsePatchBookingAgain.body?.sourceIDs?.[0]?.sourceName,
      "should have 1 user BookingSource",
    ).to.equal(BookingDataSource.user);

    // Double check
    responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );
    expect(
      responseGetBookingByID.body?.expenseID,
      "should still have an expenseID on the booking",
    ).to.equal(expenseID);
    expect(responseGetBookingByID.body?.sourceIDs, "should still have 1 sourceID").to.have.lengthOf(
      1,
    );
    expect(
      responseGetBookingByID.body?.sourceIDs?.[0]?.sourceName,
      "should still have 1 user BookingSource",
    ).to.equal(BookingDataSource.user);

    // TODO TRAV-1941 confirm everything attached and split into 2 bookings
    allBookings = await mongo.getAllBookings();
    expect(allBookings, "should now have 2 bookings").to.have.lengthOf(2);
    allSources = await mongoSource.getAllBookingSources();
    expect(allSources, "should have 2 sources (1 per booking)").to.have.lengthOf(2);
  });

  it("should be able to attach a booking to a card expense", async ({
    expect,
    ctx,
    api,
    expenseGetByIDStub,
    mongo,
    mongoSource,
    testUsers,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Travel Aggregator Inc",
        categoryCode: AGGREGATOR_MCC,
        rawName: "Travel Aggregator Inc",
      },
      expenseID,
      ctx.user.orgID,
    );
    expense.userID = testUsers.spender.ID;
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // SPOTNANA
    // Create Spotnana BookingSource
    vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
      ID: testUsers.spender.ID,
      orgID: ctx.user.orgID,
    } as IUser);
    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: "6e68c523-a0d3-405a-ad77-1d25b175b562",
      spenderUserID: testUsers.spender.ID,
    });
    vi.spyOn(SpotnanaPnrHandler, "matchCardLast4")
      .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562")
      .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562");

    const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
      ctx.user.orgID,
      "externalOrgID",
      BookingType.airfare,
      {
        originatingAirline: "DL",
      },
    );
    const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsMsg);
    expect(
      lambdaResponse.batchItemFailures,
      "tripDetailsSyncMsg handled without error",
    ).to.have.lengthOf(0);

    // ASSERT STATE
    const sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
    });
    expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

    const responseGetBooking = await bookingsApi.getBookings({});

    expect(responseGetBooking.statusCode, "should get an ok status for get booking").to.equal(200);
    expect(responseGetBooking.body?.items, "should have 2 bookings").to.have.lengthOf(2);
    Expect.exists(responseGetBooking.body?.items);
    const spotnanaBooking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.spotnana,
    );
    const level2Booking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.level2,
    );
    expect(spotnanaBooking?.ID, "should have spotnana booking").to.exist;
    Expect.exists(spotnanaBooking);
    expect(level2Booking?.ID, "should have level2 booking").to.exist;
    Expect.exists(level2Booking);
    expect(spotnanaBooking?.isOOP, "spotnana booking should not be OOP").to.equal(false);
    expect(level2Booking?.isOOP, "level2 booking should not be OOP").to.equal(false);

    let tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, spotnanaBooking);
    let result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(
      1,
      "shouldn't process receipt if no expenseID provided",
    );

    const responsePatchBooking = await bookingsApi.patchBooking(spotnanaBooking.ID, [
      { op: "add", path: "/expenseID", value: level2Booking.expenseID },
    ]);
    expect(responsePatchBooking.statusCode, "should be able to patch a booking").to.equal(200);
    expect(responsePatchBooking.body?.expenseID, "should have an expenseID on a booking").to.exist;
    expect(responsePatchBooking.body?.sourceIDs, "should now have 2 sourceIDs").to.have.lengthOf(2);

    Expect.exists(responsePatchBooking.body);
    tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responsePatchBooking.body);
    result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");

    const allBookings = await mongo.getAllBookings();
    expect(allBookings, "should only have 1 booking").to.have.lengthOf(1);
    const allSources = await mongoSource.getAllBookingSources();
    expect(allSources, "should have two sources").to.have.lengthOf(2);
  });

  it("should be able to unmatch a booking from a card expense", async ({
    expect,
    ctx,
    api,
    expenseGetByIDStub,
    mongo,
    mongoSource,
    testUsers,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Travel Aggregator Inc",
        categoryCode: AGGREGATOR_MCC,
        rawName: "Travel Aggregator Inc",
      },
      expenseID,
      ctx.user.orgID,
    );
    expense.userID = testUsers.spender.ID;
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // SPOTNANA
    // Create Spotnana BookingSource
    vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
      ID: testUsers.spender.ID,
      orgID: ctx.user.orgID,
    } as IUser);
    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: "6e68c523-a0d3-405a-ad77-1d25b175b562",
      spenderUserID: testUsers.spender.ID,
    });
    vi.spyOn(SpotnanaPnrHandler, "matchCardLast4")
      .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562")
      .mockResolvedValueOnce("6e68c523-a0d3-405a-ad77-1d25b175b562");

    const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
      ctx.user.orgID,
      "externalOrgID",
      BookingType.airfare,
      {
        originatingAirline: "DL",
      },
    );
    const lambdaResponse = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsMsg);
    expect(
      lambdaResponse.batchItemFailures,
      "tripDetailsSyncMsg handled without error",
    ).to.have.lengthOf(0);

    // ASSERT STATE
    const sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
    });
    expect(sourceMatches, "should have 1 spotnana source match for spender").to.have.lengthOf(1);

    let responseGetBooking = await bookingsApi.getBookings({});
    expect(responseGetBooking.statusCode, "should get an ok status for get booking").to.equal(200);
    expect(responseGetBooking.body?.items, "should have 2 bookings").to.have.lengthOf(2);
    Expect.exists(responseGetBooking.body?.items);
    let spotnanaBooking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.spotnana,
    );

    expect(spotnanaBooking, "should have spotnana booking").to.exist;
    Expect.exists(spotnanaBooking);
    expect(spotnanaBooking.isOOP, "spotnana booking should not be OOP").to.equal(false);

    let level2Booking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.level2,
    );
    expect(level2Booking, "should have level2 booking").to.exist;
    Expect.exists(level2Booking);
    expect(level2Booking.isOOP, "level2 booking should not be OOP").to.equal(false);

    let tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, spotnanaBooking);
    let result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(
      1,
      "shouldn't process receipt if no expenseID provided",
    );

    const responsePatchBooking = await bookingsApi.patchBooking(spotnanaBooking.ID, [
      { op: "add", path: "/expenseID", value: level2Booking.expenseID },
    ]);
    expect(responsePatchBooking.statusCode, "should be able to patch a booking").to.equal(200);
    expect(responsePatchBooking.body?.expenseID, "should have an expenseID on a booking").to.exist;
    expect(responsePatchBooking.body?.sourceIDs, "should now have 2 sourceIDs").to.have.lengthOf(2);

    Expect.exists(responsePatchBooking.body);
    tmcReceiptMsg = sampleTMCReceiptSyncSQSMsg(ctx.user.orgID, responsePatchBooking.body);
    result = await TMCReceiptSQSClient.sendToLambda(api, tmcReceiptMsg);
    expect(result.batchItemFailures).to.be.have.lengthOf(0, "all tasks should succeed");

    const allBookings = await mongo.getAllBookings();
    expect(allBookings, "should only have 1 booking").to.have.lengthOf(1);
    Expect.exists(allBookings[0]?.ID);

    const allSources = await mongoSource.getAllBookingSources();
    expect(allSources, "should have two sources").to.have.lengthOf(2);

    const responseDetachBooking = await bookingsApi.removeBookingSource(
      allBookings[0].ID,
      BookingDataSource.spotnana,
    );

    expect(
      responseDetachBooking.statusCode,
      "should able to patch a booking that already has expense attached",
    ).to.equal(200);

    responseGetBooking = await bookingsApi.getBookings({});
    expect(responseGetBooking.statusCode, "should get an ok status for get booking").to.equal(200);
    expect(responseGetBooking.body?.items, "should have 2 bookings").to.have.lengthOf(2);
    Expect.exists(responseGetBooking.body?.items);
    spotnanaBooking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.spotnana,
    );
    level2Booking = responseGetBooking.body.items.find(
      (booking) => booking?.sourceIDs?.[0]?.sourceName === BookingDataSource.level2,
    );
    expect(spotnanaBooking, "should have spotnana booking").to.exist;
    expect(level2Booking, "should have level2 booking").to.exist;
  });
});
