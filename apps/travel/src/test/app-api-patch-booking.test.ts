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
  type IBooking,
} from "@core/center-sdk";
import { FeatureTogglesV2, Time } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect, type IApiRequest, type ILambdaErrorBody } from "@core/test-utils";

import { Booking } from "../Booking";
import { BookingMatcher } from "../BookingMatcher";
import { BookingProjector } from "../BookingProjector";
import {
  BookingSource,
  Level2BookingSource,
  SpotnanaBookingSource,
  UserBookingSource,
} from "../bookingSource";
import { EventStore } from "../EventStore";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import { automationTolerances, basicAirfareLevel2Data, sampleTripDetailsSyncSQSMsg } from "./mocks";
import { AGGREGATOR_MCC, setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import {
  EventBus,
  fakeAirfareCarrierCode,
  fakeAirfareMCC,
  fakeAirfareMerchantID,
  fakeHotelMCC,
  fakeHotelMerchantID,
} from "./utils";

type LocalTestContext = {
  expenseGetByIDStub: MockInstance;
  getMerchantByKeywordsStub: MockInstance;
  matchAndSaveSpy: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("API - Patch Booking", () => {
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

    context.getMerchantByKeywordsStub = vi.spyOn(MerchantsService, "getMerchantByKeywords");
    context.getMerchantByKeywordsStub.mockImplementation(() => {
      throw new Error(
        `unit test failed to implement getMerchantByKeywordsStub: ${context.task.name}`,
      );
    });

    context.matchAndSaveSpy = vi.spyOn(BookingMatcher, "matchAndSave");

    vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);

    // We should probably adjust the individual tests that don't need FM permissions
    context.ctx.user = context.testUsers.financeManager;

    return runAfter;
  });

  it("should be able to change set isOOP on UserBookingSource", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    // Build ourselves a fake Booking and sources
    const level2Source = Level2BookingSource.create({
      type: BookingType.unknown,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(level2Source);
    expect(written?.ID).to.equal(level2Source.ID);

    let userSource = UserBookingSource.create({
      type: BookingType.unknown,
      orgID: ctx.user.orgID,
      expenseID: level2Source.expenseID,
      spenderUserID: level2Source.spenderUserID,
      userID: level2Source.userID,
    });
    userSource = BookingSource.asUserBookingSource(
      await mongoSource.upsertBookingSource(userSource),
    );

    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);

    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be null").to.be.null;

    let patchResponse = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/isOOP", value: false },
    ]);
    expect(patchResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(patchResponse?.body?.isOOP, "isOOP should be false").to.be.false;

    // don't call on non-oop
    expect(matchAndSaveSpy).toBeCalledTimes(0);

    patchResponse = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/isOOP", value: true },
    ]);
    expect(patchResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(patchResponse?.body?.isOOP, "isOOP should be true").to.be.true;

    // patchBooking should look for matches if isOOP and not updating booking details
    // NOTE: asserting current behavior more than dictating behavior
    expect(matchAndSaveSpy).toBeCalledTimes(1);
    booking = await mongo.attachSource(booking, level2Source, true);
    booking = await BookingProjector.projectAndSave({
      ctx,
      booking,
      eventType: undefined,
      mongo,
      mongoSource,
      forceNotify: true,
    });

    expect(booking?.isOOP, "level2 source should override user-set isOOP").to.be.false;

    patchResponse = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/isUnmanged", value: true },
    ]);

    // patchBooking should not trigger matchAndSave for external bookings
    expect(matchAndSaveSpy).toBeCalledTimes(1); // still just called once
  });

  it("should be able to change unknown type to airfare", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    // Build ourselves a fake Booking and sources
    const level2Source = Level2BookingSource.create({
      type: BookingType.unknown,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(level2Source);
    expect(written?.ID).to.equal(level2Source.ID);

    let booking = Booking.createFromSource(level2Source);
    booking = await mongo.createBooking(booking);

    let userSource = UserBookingSource.create({
      type: BookingType.unknown,
      orgID: ctx.user.orgID,
      expenseID: booking.expenseID,
      spenderUserID: booking.spenderUserID,
      userID: booking.userID,
    });
    userSource = BookingSource.asUserBookingSource(
      await mongoSource.upsertBookingSource(userSource),
    );
    booking = await mongo.attachSource(booking, userSource, true);

    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: BookingType.airfare },
    ]);

    // patchBooking should not call matchAndSave on card expenses CV3-23200
    // NOTE: asserting current behavior to catch breaking changes more than dictating behavior
    expect(matchAndSaveSpy).toBeCalledTimes(0);

    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "type should match userSource").to.equal(BookingType.airfare);
    expect(response.body?.isOOP, "isOOP should be false").to.be.false;
  });

  it("should allow a hotel incidental (misc) to be changed to booking type hotel", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    bookingsApi,
    api,
  }) => {
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3640"; // Hyatt
    expense.amount = automationTolerances.hotel.incidentalThresholdAmount - 10;
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(
      api,
      "expense",
      "create",
      // for some reason this orgID gets double quoted and fails the conditional, so need to manually format it
      expense.orgID.replace(/“/g, "\\”"),
      expense,
    );
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);

    // confirm hotel incindental is still misc because it is below threshold
    expect(
      booking.type,
      "booking type should be misc if an hotel MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);
    expect(
      booking?.allowedTypes.includes(BookingType.hotel),
      "allowedTypes should include raw booking type of hotel",
    ).to.be.true;
    expect(booking?.allowedTypes.includes(BookingType.misc), "allowedTypes should include misc").to
      .be.true;

    expect(
      booking.type,
      "booking type should remain misc after valid L2 is processed as long as amount is below threshold",
    ).to.equal(BookingType.misc);

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: BookingType.hotel },
    ]);

    expect(
      response.statusCode,
      "should be able to patch a booking from misc to hotel type",
    ).to.equal(200);
  });

  it("should not be able to change hotel type to airfare", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    // Build ourselves a fake Booking and sources
    const level2Source = Level2BookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(level2Source);
    expect(written?.ID).to.equal(level2Source.ID);

    let booking = Booking.createFromSource(level2Source);
    booking = await mongo.createBooking(booking);
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: BookingType.airfare },
    ]);
    expect(response.statusCode, "should not be able to patch a booking").to.equal(400);
    expect(response.body?.isOOP, "isOOP should be undefined").to.be.undefined;
  });

  it("should be able to change hotel type to none", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    // Build ourselves a fake Booking and sources
    const level2Source: any = Level2BookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(level2Source);
    expect(written?.ID).to.equal(level2Source.ID);

    let booking = Booking.createFromSource(level2Source);
    booking = await mongo.createBooking(booking);
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: BookingType.none },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "type should match userSource").to.equal(BookingType.none);
    expect(response.body?.isOOP, "isOOP should be false").to.be.false;
  });

  describe.each([{ op: "add" }, { op: "replace" }])("", ({ op }) => {
    it("should be able to change type from $op mcc", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
      matchAndSaveSpy,
      bookingsApi,
    }) => {
      const userSource = UserBookingSource.create({
        type: BookingType.hotel,
        orgID: ctx.user.orgID,
        expenseID: fake.cid.ID(),
        spenderUserID: ctx.user.ID,
        userID: fake.cid.ID(),
      });
      const written = await mongoSource.upsertBookingSource(userSource);
      expect(written?.ID).to.equal(userSource.ID);

      let booking = Booking.createFromSource(userSource);
      booking = await mongo.createBooking(booking);
      expect(booking?.transaction.mcc).to.not.exist;
      expect(userSource.transaction?.mcc).to.not.exist;
      const response = await bookingsApi.patchBooking(booking.ID, [
        { op, path: "/transaction/mcc", value: "3000" },
      ]);
      expect(response.statusCode, "should be able to patch a booking").to.equal(200);
      expect(response.body?.transaction.mcc, "type should not match original booking").to.not.equal(
        booking.transaction.mcc,
      );
      expect(response.body?.transaction.mcc, "type should match userSource").to.equal("3000");
      expect(response.body?.type, "type should not match original booking").to.not.equal(
        booking.type,
      );
      expect(response.body?.type, "booking type should now be airfare").to.equal(
        BookingType.airfare,
      );
      expect(response.body?.[BookingType.hotel], "should not delete data type field").to.be.null;
      expect(response.body?.[BookingType.airfare], "should add field").to.exist;
      expect(response.body?.isOOP, "isOOP should be null").to.be.null;

      // patchBooking should call matchAndSave on ambigous oop status if updating transaction info
      // NOTE: asserting current behavior to catch breaking changes more than dictating behavior
      expect(matchAndSaveSpy).toBeCalledTimes(1);

      const userSource2 = await mongoSource.getBookingSourceByID(userSource.ID);
      expect(userSource2?.type, "userSource type updated to airfare").to.equal(BookingType.airfare);
      expect(userSource2?.transaction?.mcc).to.equal("3000");
    });

    it("should be able to change type from $op merchantID", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
      matchAndSaveSpy,
      bookingsApi,
    }) => {
      let userSource: any = UserBookingSource.create({
        type: BookingType.hotel,
        orgID: ctx.user.orgID,
        expenseID: fake.cid.ID(),
        spenderUserID: ctx.user.ID,
        userID: fake.cid.ID(),
      });
      const written = await mongoSource.upsertBookingSource(userSource);
      expect(written?.ID).to.equal(userSource.ID);

      let booking = Booking.createFromSource(userSource);
      booking = await mongo.createBooking(booking);
      expect(booking?.transaction.mcc).to.not.exist;
      expect(userSource.transaction?.mcc).to.not.exist;
      const response = await bookingsApi.patchBooking(booking.ID, [
        { op, path: "/transaction/merchantID", value: fakeAirfareMerchantID },
      ]);
      expect(response.statusCode, "should be able to patch a booking").to.equal(200);

      expect(response.body?.transaction.mcc, "type should not match original booking").to.not.equal(
        booking.transaction.mcc,
      );
      expect(response.body?.transaction.mcc, "should set mcc").to.equal(fakeAirfareMCC);
      expect(response.body?.transaction.merchantID, "should set merchantID").to.equal(
        fakeAirfareMerchantID,
      );
      expect(
        response.body?.airfare?.[0]?.issuingCarrier,
        "should set airfare carrierCode",
      ).to.equal(fakeAirfareCarrierCode);
      expect(response.body?.type, "type should not match original booking").to.not.equal(
        booking.type,
      );
      expect(response.body?.type, "booking type should now be airfare").to.equal(
        BookingType.airfare,
      );
      expect(response.body?.[BookingType.hotel], "should not delete data type field").to.be.null;
      expect(response.body?.[BookingType.airfare], "should add field").to.exist;
      expect(response.body?.isOOP, "isOOP should be null").to.be.null;

      userSource = await mongoSource.getBookingSourceByID(userSource.ID);
      expect(userSource.type, "userSource type updated to airfare").to.equal(BookingType.airfare);
      expect(userSource.transaction.mcc).to.equal(fakeAirfareMCC);
      expect(userSource.transaction.merchantID).to.equal(fakeAirfareMerchantID);

      // patchBooking should call matchAndSave on ambigous oop status if updating transaction info
      // NOTE: asserting current behavior to catch breaking changes more than dictating behavior
      expect(matchAndSaveSpy).toBeCalledTimes(1);
    });
  });

  it("should be able to change type to unknown by patching mcc", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    let userSource: any = UserBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);

    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;
    expect(userSource.transaction?.mcc).to.not.exist;
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/mcc", value: AGGREGATOR_MCC },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.unknown);
    expect(userSource.transaction.mcc).to.equal(AGGREGATOR_MCC);
    expect(response.body?.transaction.mcc, "type should match userSource").to.equal(AGGREGATOR_MCC);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "type should set type").to.equal(BookingType.unknown);
    expect(response.body?.[BookingType.hotel], "should not delete data type field").to.be.null;
    expect(response.body?.isOOP, "isOOP should be null").to.be.null;

    // patchBooking should call matchAndSave on ambigous oop status if updating transaction info
    // NOTE: asserting current behavior to catch breaking changes more than dictating behavior
    expect(matchAndSaveSpy).toBeCalledTimes(1);
  });

  it("should be able to change type none for userSource", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    const userSource = UserBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);

    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);
    let response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/airfare/0/passengerName", value: "Test" },
    ]);
    expect(response.body?.airfare?.[0]?.passengerName, "should to update the booking").to.equal(
      "Test",
    );
    let userSource2 = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource2?.user?.airfare?.[0]?.passengerName, "should to update the source").to.equal(
      "Test",
    );

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: "none" },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "type should match userSource").to.equal(BookingType.none);
    expect(response.body?.[BookingType.airfare], "should delete data type field").to.not.exist;
    expect(response.body?.isOOP, "isOOP should be null").to.be.null;

    userSource2 = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource2?.type, "should be set none type").to.equal(BookingType.none);
    expect(userSource2?.user, "should be set empty object if none type").to.deep.equal({});
  });

  it("should be able to change type unknown for userSource", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    let userSource: any = UserBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);

    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);
    let response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test" },
    ]);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel[0].renterName, "should to update the source").to.equal("Test");

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: "none" },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "should set type").to.equal(BookingType.none);
    expect(response.body?.transaction.mcc, "should not have mcc").to.not.exist;
    expect(response.body?.[BookingType.hotel], "should delete data type field").to.be.null;
    expect(response.body?.isOOP, "isOOP should be null").to.be.null;
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.none);
    expect(userSource.user, "should be set empty object").to.deep.equal({});
    expect(userSource.transaction?.mcc, "should not have mcc").to.not.exist;

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: "unknown" },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "should set type").to.equal(BookingType.unknown);
    expect(response.body?.transaction.mcc, "should not have mcc").to.not.exist;
    expect(response.body?.[BookingType.hotel], "should delete data type field").to.be.null;
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.unknown);
    expect(userSource.user, "should be set empty object").to.deep.equal({});

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/merchantID", value: fakeAirfareMerchantID },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "type should match userSource").to.equal(BookingType.airfare);
    expect(response.body?.transaction.mcc, "should set mcc").to.equal(fakeAirfareMCC);
    expect(response.body?.transaction.merchantID, "should set merchantID").to.equal(
      fakeAirfareMerchantID,
    );
    expect(
      response.body?.airfare?.[0]?.issuingCarrier,
      "should set airfare issuingCarrier",
    ).to.equal(fakeAirfareCarrierCode);

    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.airfare);
    expect(userSource.transaction.mcc).to.equal(fakeAirfareMCC);
    expect(userSource.transaction.merchantID).to.equal(fakeAirfareMerchantID);
    expect(userSource.user, "should have airfare carrierCode").to.deep.equal({
      airfare: [{ issuingCarrier: fakeAirfareCarrierCode }],
    });

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/airfare/0/passengerName", value: "Test" },
    ]);
    expect(response.body?.airfare?.[0]?.passengerName, "should to update the booking").to.equal(
      "Test",
    );
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.airfare[0].passengerName, "should to update the source").to.equal(
      "Test",
    );

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: "unknown" },
    ]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type, "type should not match original booking").to.not.equal(
      booking.type,
    );
    expect(response.body?.type, "should set type").to.equal(BookingType.unknown);
    expect(response.body?.transaction.mcc, "should set mcc").to.equal(fakeAirfareMCC);
    expect(response.body?.transaction.merchantID, "should set merchantID").to.equal(
      fakeAirfareMerchantID,
    );
    expect(response.body?.[BookingType.airfare], "should delete data type field").to.be.null;
    expect(response.body?.[BookingType.hotel], "should delete data type field").to.be.null;
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.unknown);
    expect(userSource.transaction.mcc).to.equal(fakeAirfareMCC);
    expect(userSource.transaction.merchantID).to.equal(fakeAirfareMerchantID);
    expect(userSource.user, "should be set empty object").to.deep.equal({});
  });

  it("should be able to change transaction", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    let userSource: any = UserBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);
    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);

    let response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test" },
    ]);

    // not called on BookingEntity updates
    expect(matchAndSaveSpy).toBeCalledTimes(0);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel?.[0]?.renterName, "should to update the source").to.equal("Test");

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/amount", value: "100500" },
    ]);

    // called when updating transaction details
    expect(matchAndSaveSpy).toBeCalledTimes(1);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.transaction.amount, "should to update the booking").to.equal(100500);
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.transaction.amount, "should to update the booking").to.equal(100500);
    expect(userSource.user, "should be set empty object").to.deep.equal({});
    expect(response.body?.[BookingType.hotel], "should add field").to.deep.equal([]);

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test" },
    ]);

    // stil not called on updating BookingEntity
    expect(matchAndSaveSpy).toBeCalledTimes(1);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel[0].renterName, "should to update the source").to.equal("Test");

    const date = Time.normalizeDateTime("2021-11-29 23:59:59");
    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/createdDateTime", value: date },
    ]);

    // called on update of transaction details
    expect(matchAndSaveSpy).toBeCalledTimes(2);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.transaction.createdDateTime, "should to update the booking").to.equal(
      date,
    );
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.transaction.createdDateTime, "should to update the booking").to.equal(date);
    expect(userSource.user, "should be set empty object").to.deep.equal({});
    expect(response.body?.[BookingType.hotel], "should add field").to.deep.equal([]);

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test" },
    ]);
    // stil not called on updating BookingEntity
    expect(matchAndSaveSpy).toBeCalledTimes(2);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel?.[0]?.renterName, "should to update the source").to.equal("Test");
  });

  it("should return 400 if amount is NaN", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    const userSource: any = UserBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);
    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);

    const response = await bookingsApi.patchBooking<ILambdaErrorBody>(booking.ID, [
      { op: "add", path: "/transaction/amount", value: "test" },
    ]);

    expect(response.statusCode, "should be able to patch a booking").to.equal(400);
    expect(response?.body?.errorMessage).to.equal("Invalid request. Amount is NaN");
    // no matching on failed patch
    expect(matchAndSaveSpy).toBeCalledTimes(0);
  });

  it("should be able to reset booking", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    let userSource: any = UserBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
      expenseID: fake.cid.ID(),
      spenderUserID: ctx.user.ID,
      userID: fake.cid.ID(),
    });
    const written = await mongoSource.upsertBookingSource(userSource);
    expect(written?.ID).to.equal(userSource.ID);

    let booking = Booking.createFromSource(userSource);
    booking = await mongo.createBooking(booking);
    let response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test" },
    ]);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel?.[0]?.renterName, "should to update the source").to.equal("Test");

    response = await bookingsApi.patchBooking(booking.ID, [{ op: "remove", path: "/hotel/0" }]);
    expect(response.statusCode, "should be able to patch a booking").to.equal(200);
    expect(response.body?.type).to.equal(BookingType.hotel);
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.type).to.equal(BookingType.hotel);
    expect(response.body?.hotel, "should be set empty object").to.deep.equal([]);
    expect(userSource.user.hotel, "should be set empty object").to.deep.equal([]);

    response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/hotel/0/renterName", value: "Test2" },
    ]);
    expect(response.body?.hotel?.[0]?.renterName, "should to update the booking").to.equal("Test2");
    userSource = await mongoSource.getBookingSourceByID(userSource.ID);
    expect(userSource.user.hotel?.[0]?.renterName, "should to update the source").to.equal("Test2");
  });

  it("should be able to change type after projection from source", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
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
    await mongoSource.upsertBookingSource(spotnanaSource);

    let booking = Booking.createFromSource(spotnanaSource);
    booking.isOOP = true;
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;

    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be true").to.be.true;
    expect(bookingResponse.body?.type, "should be as spotnana source type").to.equal(
      BookingType.airfare,
    );
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/type", value: "hotel" },
    ]);
    expect(response.statusCode).to.equal(200);
    expect(response.body?.type).to.equal(BookingType.hotel);
    expect(response.body?.sourceIDs).to.have.lengthOf(1);
    expect(response.body?.sourceIDs?.[0]?.sourceName).to.equal("user");
  });

  it("should be able to change amount after projection from source", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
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
    await mongoSource.upsertBookingSource(spotnanaSource);

    let booking = Booking.createFromSource(spotnanaSource);
    booking.isOOP = true;
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;

    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be true").to.be.true;
    expect(bookingResponse.body?.type, "should be as spotnana source type").to.equal(
      BookingType.airfare,
    );
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/amount", value: "100000" },
    ]);
    expect(response.statusCode).to.equal(200);
    expect(response.body?.type).to.equal(BookingType.airfare);
    expect(response.body?.transaction.amount).to.equal(100000);
    expect(response.body?.sourceIDs).to.have.lengthOf(1);
    expect(response.body?.sourceIDs?.[0]?.sourceName).to.equal("user");
  });

  it("should be able to change transactionDateTime after projection from source", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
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
    await mongoSource.upsertBookingSource(spotnanaSource);

    let booking = Booking.createFromSource(spotnanaSource);
    booking.isOOP = true;
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;
    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be true").to.be.true;
    expect(bookingResponse.body?.type, "should be as spotnana source type").to.equal(
      BookingType.airfare,
    );

    const date = Time.normalizeDateTime("2021-11-29 23:59:59");
    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/createdDateTime", value: date },
    ]);

    expect(response.statusCode).to.equal(200);
    expect(response.body?.type).to.equal(BookingType.airfare);
    expect(response.body?.transaction.createdDateTime).to.equal(date);
    expect(response.body?.sourceIDs).to.have.lengthOf(1);
    expect(response.body?.sourceIDs?.[0]?.sourceName).to.equal("user");
  });

  it("should be able to change mcc after projection from source", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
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
    await mongoSource.upsertBookingSource(spotnanaSource);

    let booking = Booking.createFromSource(spotnanaSource);
    booking.isOOP = true;
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;
    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be true").to.be.true;
    expect(bookingResponse.body?.type, "should be as spotnana source type").to.equal(
      BookingType.airfare,
    );

    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/mcc", value: "3800" },
    ]);

    expect(response.statusCode).to.equal(200);
    expect(response.body?.type).to.equal(BookingType.hotel);
    expect(response.body?.sourceIDs).to.have.lengthOf(1);
    expect(response.body?.sourceIDs?.[0]?.sourceName).to.equal("user");
  });

  it("should be able to change merchantID after projection from source", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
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
    await mongoSource.upsertBookingSource(spotnanaSource);

    let booking = Booking.createFromSource(spotnanaSource);
    booking.isOOP = true;
    booking = await mongo.createBooking(booking);
    expect(booking?.transaction.mcc).to.not.exist;

    const bookingResponse = await bookingsApi.getBookingByID(booking.ID);
    expect(bookingResponse.statusCode, "should be able to patch a booking").to.equal(200);
    expect(bookingResponse.body?.isOOP, "initial isOOP should be true").to.be.true;
    expect(bookingResponse.body?.type, "should be as spotnana source type").to.equal(
      BookingType.airfare,
    );

    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "add", path: "/transaction/merchantID", value: fakeHotelMerchantID },
    ]);

    expect(response.statusCode).to.equal(200);
    expect(response.body?.type).to.equal(BookingType.hotel);
    expect(response.body?.transaction.mcc).to.equal(fakeHotelMCC);
    expect(response.body?.transaction.merchantID).to.equal(fakeHotelMerchantID);
    expect(response.body?.sourceIDs).to.have.lengthOf(1);
    expect(response.body?.sourceIDs?.[0]?.sourceName).to.equal("user");
  });

  it('should detach tmc src on set "/isUnmanaged" as true', async ({
    expect,
    ctx,
    mongo,
    matchAndSaveSpy,
    bookingsApi,
  }) => {
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    let booking = Booking.createFromSource(spotnanaSource);
    expect(booking?.ID).to.exist;
    booking.isUnmanaged = false;
    booking.tmc = {
      tmcName: BookingDataSource.spotnana,
      hasTMC: true,
      isLocked: false,
    };
    booking = await mongo.createBooking(booking);

    let responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );
    expect(responseGetBookingByID.body?.sourceIDs, "should have 1 sourceID").to.have.lengthOf(1);
    expect(responseGetBookingByID.body?.isUnmanaged).to.equal(false);

    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/isUnmanaged", value: true },
    ]);

    // not matching for unmanaged expenses
    expect(matchAndSaveSpy).toBeCalledTimes(0);
    expect(response.statusCode, "should get an ok status for PATCH booking").to.equal(200);
    responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );

    //Check is spotnana booking source detached and property isUnmanaged set true (Revert to external action)
    expect(responseGetBookingByID.body?.sourceIDs, "should have 1 sourceID").to.have.lengthOf(1);
    expect(responseGetBookingByID.body?.isUnmanaged).to.equal(true);
    expect(responseGetBookingByID.body?.tmc?.hasTMC, "should not have tmc").to.equal(false);
  });

  it("should not be able detach Locked tmc src in PATCH method", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    const userSrc = UserBookingSource.create({ type: BookingType.airfare, orgID: ctx.user.orgID });
    let booking = Booking.createFromSource(userSrc);
    expect(booking?.ID).to.exist;
    booking.isUnmanaged = false;
    booking.tmc = {
      tmcName: BookingDataSource.spotnana,
      hasTMC: true,
    };

    booking = await mongo.createBooking(booking);
    await mongoSource.upsertBookingSource(spotnanaSource);
    booking = await mongo.attachSource(booking, spotnanaSource, true);

    booking = await BookingProjector.projectAndSave({
      ctx,
      booking,
      eventType: undefined,
      mongo,
      mongoSource,
      forceNotify: true,
    });

    const responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
    expect(responseGetBookingByID.statusCode, "should get an ok status for booking by ID").to.equal(
      200,
    );
    expect(responseGetBookingByID.body?.sourceIDs, "should have 2 sourceID").to.have.lengthOf(2);
    expect(responseGetBookingByID.body?.tmc.isLocked, "should be locked tmc src").to.equal(true);
    expect(responseGetBookingByID.body?.isUnmanaged).to.equal(false);

    const response = await bookingsApi.patchBooking(booking.ID, [
      { op: "replace", path: "/isUnmanaged", value: true },
    ]);

    expect(response.statusCode, "check error status code").to.equal(400);
  });

  it("should throw 400 if bad json-patch operations", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    bookingsApi,
  }) => {
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    const userSrc = UserBookingSource.create({ type: BookingType.airfare, orgID: ctx.user.orgID });
    let booking = Booking.createFromSource(userSrc);
    expect(booking?.ID).to.exist;
    booking.isUnmanaged = false;
    booking.tmc = {
      tmcName: BookingDataSource.spotnana,
      hasTMC: true,
    };

    booking = await mongo.createBooking(booking);
    await mongoSource.upsertBookingSource(spotnanaSource);
    booking = await mongo.attachSource(booking, spotnanaSource, false);

    booking = await BookingProjector.projectAndSave({
      ctx,
      booking,
      eventType: undefined,
      mongo,
      mongoSource,
      forceNotify: true,
    });
    let ops: any = [{}];
    let response = await bookingsApi.patchBooking(booking.ID, ops);

    expect(response.statusCode, "check error status, code no path").to.equal(400);

    ops = [];
    response = await bookingsApi.patchBooking(booking.ID, ops);

    expect(response.statusCode, "check error status code, empty ops").to.equal(400);

    ops = null;
    response = await bookingsApi.patchBooking(booking.ID, ops);

    expect(response.statusCode, "check error status code, null ops").to.equal(400);

    ops = "string ops";
    response = await bookingsApi.patchBooking(booking.ID, ops);

    expect(response.statusCode, "check error status code, string ops").to.equal(400);
  });

  describe("DELETE: /v3.0/bookings/{bookingID}/sourceIDs/{sourceName}", () => {
    let l2Source: Level2BookingSource, spotnanaSource: SpotnanaBookingSource, booking: Booking;

    beforeEach(async ({ ctx, mongo, mongoSource, testUsers }) => {
      ctx.user = testUsers.financeManager;
      const { orgID } = ctx.user;
      l2Source = Level2BookingSource.create({
        type: BookingType.airfare,
        orgID,
        expenseID: basicAirfareLevel2Data.ID,
        spenderUserID: basicAirfareLevel2Data.userID,
        userID: undefined,
      });
      await l2Source.mergeLevel2Data({ ctx, expenseSummary: basicAirfareLevel2Data });
      const sourceJson = await mongoSource.upsertBookingSource(l2Source);
      l2Source = new Level2BookingSource(sourceJson);

      // Create a new booking and attach the source
      booking = Booking.createFromSource(l2Source);
      booking = await mongo.createBooking(booking);

      const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
        orgID,
        "externalOrgID",
        BookingType.airfare,
        {
          originatingAirline: "DL",
        },
      );
      spotnanaSource = SpotnanaBookingSource.create({ type: BookingType.airfare, orgID });
      await spotnanaSource.mergeSpotnanaData(ctx, tripDetailsMsg);
      spotnanaSource = new SpotnanaBookingSource(
        await mongoSource.upsertBookingSource(spotnanaSource),
      );
      booking = await mongo.attachSource(booking, spotnanaSource, false);
    });

    it("should have a booking we can work with in DB", async ({ expect, bookingsApi }) => {
      const responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);

      expect(
        responseGetBookingByID.statusCode,
        "should get an ok status for booking by ID",
      ).to.equal(200);
      expect(responseGetBookingByID.body?.sourceIDs, "should have two sourceIDs").to.have.lengthOf(
        2,
      );
    });

    it("should not allow deleting of locked sources", async ({ expect, bookingsApi }) => {
      const response = await bookingsApi.removeBookingSource(booking.ID, l2Source.sourceName);
      expect(response.statusCode).to.equal(400);
    });

    it("should able to delete booking as a delegate", async ({
      expect,
      ctx,
      bookingsApi,
      testUsers,
    }) => {
      ctx.user = testUsers.expenseDelegate;
      ctx.user.delegateOf = [
        {
          ID: basicAirfareLevel2Data.userID,
          firstName: "test",
          lastName: "spender",
        },
      ];

      const response = await bookingsApi.removeBookingSource(booking.ID, l2Source.sourceName);
      expect(response.statusCode).to.equal(400);
    });

    it("should allow deleting of unlocked sources", async ({ expect, bookingsApi }) => {
      const eventStoreStub = vi.spyOn(EventStore, "writeEvent");

      const response = await bookingsApi.removeBookingSource(booking.ID, spotnanaSource.sourceName);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.sourceIDs).to.have.lengthOf(1);
      expect(response.body?.sourceIDs?.[0]?.sourceName).to.not.equal(spotnanaSource.sourceName);

      // assert we put an update booking on the event store
      expect(eventStoreStub).toHaveBeenCalledOnce();
      // writeEvent(orgID: string, eventType: string, data: IEventData, ctx: IContext)
      expect(eventStoreStub.mock.calls?.[0]?.[1]).to.equal("updated");
      // we sent booking with sourceIDs we expect
      const eventStoreBooking = eventStoreStub.mock.calls?.[0]?.[2] as IBooking;
      expect(eventStoreBooking?.sourceIDs).lengthOf(1);
      expect(eventStoreBooking?.sourceIDs?.[0]?.sourceName).not.to.equal("spotnana");
      expect(eventStoreBooking?.sourceIDs?.[0]?.sourceName).to.equal("level2");

      const responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);

      expect(
        responseGetBookingByID.statusCode,
        "should get an ok status for booking by ID",
      ).to.equal(200);
      expect(
        responseGetBookingByID.body?.sourceIDs,
        "should have persisted change to sourceIDs",
      ).to.have.lengthOf(1);
    });

    it("should respond with 400 if no bookingID", async ({ expect, callAPI }) => {
      const request: IApiRequest = {
        httpMethod: "DELETE",
        url: "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
        pathParams: {
          sourceName: l2Source.sourceName,
        },
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(400);
    });

    it("should respond with 400 if no sourceName", async ({ expect, callAPI }) => {
      const request: IApiRequest = {
        httpMethod: "DELETE",
        url: "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
        pathParams: {
          bookingID: booking.ID,
        },
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(400);
    });

    it("should forbid some access", async ({ expect, ctx, callAPI, testUsers }) => {
      ctx.user = testUsers.spender;
      const request: IApiRequest = {
        httpMethod: "DELETE",
        url: "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
        pathParams: {
          bookingID: booking.ID,
          sourceName: spotnanaSource.sourceName,
        },
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(403);
    });

    it("should return 404 if source does not exist", async ({ expect, callAPI }) => {
      const request: IApiRequest = {
        httpMethod: "DELETE",
        url: "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
        pathParams: {
          bookingID: booking.ID,
          sourceName: "gant",
        },
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });
  });
});
