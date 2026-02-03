import _ from "lodash";
import {
  afterAll,
  describe,
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type MockInstance,
} from "vitest";

import {
  BookingType,
  Expenses as ExpenseService,
  Merchants as MerchantsService,
  type IBooking,
} from "@core/center-sdk";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";
import type { MockEventStoreV1 } from "@core/test-utils/src/Mocks";

import { Booking } from "../Booking";
import { BookingMatcher } from "../BookingMatcher";
import { BookingProjector } from "../BookingProjector";
import { Level2BookingSource, SpotnanaBookingSource } from "../bookingSource";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import {
  automationTolerances,
  createExpenseWithMerchant,
  sampleTripDetailsSyncSQSMsg,
} from "./mocks";
import { AGGREGATOR_MCC, setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import spotnanaData from "./spotnanaData/pnrs.json";
import { EventBus } from "./utils";

type LocalTestContext = {
  expenseGetByIDStub: MockInstance;
  getMerchantByKeywordsStub: MockInstance;
  matchAndSaveSpy: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Expense event-handling tests", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    // mock some common functionality
    context.expenseGetByIDStub = vi.spyOn(ExpenseService, "getByID").mockImplementation(() => {
      throw new Error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
    });

    context.getMerchantByKeywordsStub = vi
      .spyOn(MerchantsService, "getMerchantByKeywords")
      .mockImplementation(() => {
        throw new Error(
          `unit test failed to implement getMerchantByKeywordsStub: ${context.task.name}`,
        );
      });

    context.matchAndSaveSpy = vi.spyOn(BookingMatcher, "matchAndSave");

    context.ctx.user = context.testUsers.financeManager;

    return runAfter;
  });

  it("Handling an expense-created message for non-travel MCC", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "0000"; // not real, but also not a travel-MCC

    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "no expense created for non-travel MCC").to.have.lengthOf(0);
  });

  it("Booking should denote if transaction is not settled (expense-update)", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.amount = expense.amount + automationTolerances.airfare.incidentalThresholdAmount;
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.isTransactionSettled = false;

    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "update", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const queryParams = {
      expenseid: expense.ID,
    };
    const response = await bookingsApi.getBookings(queryParams);
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body!.items;
    expect(booking?.transaction?.isSettled).to.be.false;
  });

  it("Booking should denote if transaction is settled (expense-batch:update)", async ({
    expect,
    ctx,
    api,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.amount = expense.amount + automationTolerances.airfare.incidentalThresholdAmount;
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.isTransactionSettled = true;

    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "batch", expense.orgID, {
      batch: { update: expense },
    });

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const queryParams = {
      expenseid: expense.ID,
    };
    const response = await bookingsApi.getBookings(queryParams);
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body!.items;
    expect(booking?.transaction.isSettled).to.be.true;
  });

  it("Booking should take merchant from expense in absense of other data", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    bookingsApi,
    testUsers,
    api,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.amount = expense.amount + automationTolerances.airfare.incidentalThresholdAmount;
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.isTransactionSettled = true;

    const expenseMerchant = expense.merchant;

    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body!.items;
    expect(booking?.transaction.isSettled).to.be.true;
    expect(booking?.transaction.merchantID).to.exist;
    expect(booking?.transaction.merchantID).to.equal(expenseMerchant.ID);
    expect(booking?.transaction.merchantName).to.exist;
    expect(booking?.transaction.merchantName).to.equal(expenseMerchant.name);
  });

  it("should look up merchant on merging spotnana data", async ({
    expect,
    ctx,
    mongoSource,
    getMerchantByKeywordsStub,
  }) => {
    const merchantID = fake.cid.ID();
    const merchantName = "merchantName";
    getMerchantByKeywordsStub.mockResolvedValue({
      items: [
        {
          ID: merchantID,
          name: merchantName,
        },
      ],
      pagination: {
        totalItems: 1,
      },
    });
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
    expect(getMerchantByKeywordsStub).toBeCalledTimes(1);

    await mongoSource.upsertBookingSource(spotnanaSource);
    expect(spotnanaSource?.transaction?.merchantID).to.equal(merchantID);
    expect(spotnanaSource?.transaction?.merchantName).to.equal(merchantName);
  });

  it("Booking should prefer merchant from expense if conflicts with spotnana", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    getMerchantByKeywordsStub,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    const merchantID = fake.cid.ID();
    const merchantName = "merchantName";
    const expenseMerchantID = fake.cid.ID();
    getMerchantByKeywordsStub.mockResolvedValue({
      items: [
        {
          ID: merchantID,
          name: merchantName,
        },
      ],
      pagination: {
        totalItems: 1,
      },
    });

    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Hilton",
        categoryCode: "3504",
        rawName: "Hilton",
        ID: expenseMerchantID,
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });

    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    let [booking] = response.body!.items;
    Expect.exists(booking);

    const tripDetailsMsg = sampleTripDetailsSyncSQSMsg(
      ctx.user.orgID,
      expense.orgID,
      BookingType.hotel,
      {
        originatingAirline: "DL",
      },
    );
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.hotel,
      orgID: ctx.user.orgID,
    });
    await spotnanaSource.mergeSpotnanaData(ctx, tripDetailsMsg);
    expect(getMerchantByKeywordsStub).toBeCalledTimes(1);

    expect(spotnanaSource.transaction?.merchantID).to.equal(merchantID);
    expect(spotnanaSource.transaction?.merchantName).to.equal(merchantName);
    //Attach spotnana src
    const upsertedSource = await mongoSource.upsertBookingSource(spotnanaSource);
    expect(upsertedSource?.ID).to.exist;

    const booking2 = await mongo.attachSource(booking as Booking, spotnanaSource, false);
    booking = await BookingProjector.projectAndSave({
      ctx,
      booking: booking2,
      eventType: undefined,
      mongo,
      mongoSource,
      forceNotify: true,
    });

    expect(booking2?.transaction.merchantName).to.equal("Hilton");
    expect(booking2?.transaction.merchantID).to.equal(expenseMerchantID);
  });

  it("Booking should tolerate failure to find merchant (error)", async ({
    expect,
    ctx,
    mongo,
    getMerchantByKeywordsStub,
  }) => {
    getMerchantByKeywordsStub.mockRejectedValue({ error: "Throw" });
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
    expect(getMerchantByKeywordsStub).toBeCalledTimes(1);

    expect(spotnanaSource.transaction?.merchantID).to.not.exist;
    expect(spotnanaSource.transaction?.merchantName).to.not.exist;

    let booking = Booking.createFromSource(spotnanaSource);
    expect(booking).to.exist;
    booking = await mongo.createBooking(booking);

    expect(booking.ID).to.exist;
    expect(booking?.transaction.merchantID).to.be.null;
    expect(booking?.transaction.merchantName).to.be.null;
  });

  it("Booking should tolerate failure to find merchant (no match)", async ({
    expect,
    ctx,
    mongo,
    getMerchantByKeywordsStub,
  }) => {
    getMerchantByKeywordsStub.mockResolvedValue({
      items: [],
      pagination: {
        totalItems: 0,
      },
    });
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
    expect(getMerchantByKeywordsStub).toBeCalledTimes(1);

    expect(spotnanaSource.transaction?.merchantID).to.not.exist;
    expect(spotnanaSource.transaction?.merchantName).to.not.exist;

    let booking = Booking.createFromSource(spotnanaSource);
    booking = await mongo.createBooking(booking);

    expect(booking).to.exist;
    expect(booking?.transaction.merchantID).to.be.null;
    expect(booking?.transaction.merchantName).to.be.null;
  });

  it("Should not try and disambiguate if too many merchants found", async ({
    expect,
    ctx,
    mongo,
    getMerchantByKeywordsStub,
  }) => {
    // NOTE: This covers scenario where keywords/mongo not supported and instead call looks like get all as well
    getMerchantByKeywordsStub.mockResolvedValue({
      items: [
        {
          ID: "id-0",
          name: "Merchant 0",
        },
        {
          ID: "id-1",
          name: "Merchant 1",
        },
      ],
      pagination: {
        totalItems: 2,
      },
    });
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
    expect(getMerchantByKeywordsStub).toBeCalledTimes(1);

    expect(spotnanaSource.transaction?.merchantID, "did not take a merchant").to.not.exist;
    expect(spotnanaSource.transaction?.merchantName).to.not.exist;

    let booking = Booking.createFromSource(spotnanaSource);
    booking = await mongo.createBooking(booking);

    expect(booking).to.exist;
    expect(booking?.transaction.merchantID).to.be.null;
    expect(booking?.transaction.merchantName).to.be.null;
  });

  it("Handling an expense-created message for an airfare MCC", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.amount = expense.amount + automationTolerances.airfare.incidentalThresholdAmount;
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air

    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const request: Record<string, string> = {
      expenseid: expense.ID,
    };
    let response = await bookingsApi.getBookings(request);
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body?.items as IBooking[];
    Expect.exists(booking);

    expect(booking.expenseID, "booking expenseID should match normalizedLevel2.ID").to.equal(
      expense.ID,
    );
    expect(booking?.spenderUserID, "expense userID should become spenderUserID").to.have.equal(
      expense.userID,
    );
    expect(booking?.airfare, "empty airfare data for expense-only booking").to.have.lengthOf(1);
    expect(booking?.airfare?.[0]?.issuingCarrierName).to.equal("Delta");
    expect(booking?.airfare?.[0]?.issuingCarrier).to.equal("DL");

    expect(booking?.startDate, "startDate should match transaction date").to.equal(
      booking.transaction.createdDateTime,
    );
    expect(booking?.endDate, "endDate should match startDate").to.equal(booking.startDate);

    // TRAV-1874: hasLevel2 should only be true if merged level2 event
    expect(booking?.transaction.hasLevel2, "hasLevel2 should be false").to.be.false;
    expect(booking?.transaction.amount, "amount should match expense").to.equal(expense.amount);
    // Do a little fudging to check for sourceName and locked status
    // without letting the unique ID values of the sources interfere
    const expected = booking.sourceIDs.map((s) => {
      return { [s.sourceName]: s.locked };
    });
    expect(booking?.sourceIDs, "should only have sourceID for level2").to.have.lengthOf(1);
    expect(expected).to.deep.include({ level2: true });

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    request.spenderid = testUsers.spender.ID;
    for (const user of [
      testUsers.travelArranger,
      testUsers.travelManager,
      testUsers.financeManager,
    ]) {
      ctx.user = user;
      response = await bookingsApi.getBookings(request);
      expect(response.statusCode).to.equal(
        200,
        `validating first event searching as ${user.firstName} ${user.lastName}`,
      );
      expect(
        response.body?.items,
        `one booking should match for ${user.firstName} ${user.lastName}`,
      ).to.have.lengthOf(1);
      expect(
        response.body?.items?.[0]?.expenseID,
        `booking expenseID should match expense.ID when searching as ${user.firstName} ${user.lastName}`,
      ).to.equal(expense.ID);
    }

    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events, "bookingCreated event was submitted").to.have.lengthOf(2); // booking+receipt
    const createdEvent = eventStore.events.find(
      (e) => e.entityType == "booking" && e.eventType == "created",
    );
    expect(createdEvent, "bookingCreated event was submitted").to.exist;

    // Let's submit the same event again to make sure that our load-existing-from-Mongo code works, too
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    const response2 = await bookingsApi.getBookings(request);
    expect(response2.statusCode).to.equal(200, "validating second event");
    expect(
      response2.body?.items,
      "only one booking exists after duplicate level2data event",
    ).to.have.lengthOf(1);
    const [booking2] = response2.body?.items ?? [];
    expect(booking2?.updatedDateTime).to.exist;
    expect(booking2?.updatedDateTime).to.not.equal(response.body?.items?.[0]?.updatedDateTime);
    // FIXME: find a better way to do "omit"
    expect(
      _.omit(booking2, ["updatedDateTime", "matchResults", "_meta"]),
      "booking2 should mostly deep match booking",
    ).to.deep.equal(_.omit(booking, ["updatedDateTime", "matchResults", "_meta"]));

    expect(eventStore.events, "bookingUpdated event was is submitted").to.have.lengthOf(4); // booking+receipt
    const updatedEvent = eventStore.events.find(
      (e) => e.entityType == "booking" && e.eventType == "updated",
    );
    expect(updatedEvent, "bookingUpdated event was submitted").to.exist;
  });

  it("should handle expenses with no MCC gracefully", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    delete expense.merchant.categoryCode;
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    const [booking] = response.body?.items ?? [];
    expect(booking).to.not.exist;
  });

  it("identify incidentals expenses based on amount on create & adjustAmount events", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.amount = automationTolerances.airfare.incidentalThresholdAmount - 10;

    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.

    const query = {
      expenseid: expense.ID,
    };
    let response = await bookingsApi.getBookings(query);
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    let [booking] = response.body?.items ?? [];
    expect(
      booking?.type,
      "booking type should be misc if an airfare MMC and below incidental threshold",
    ).to.equal(BookingType.misc);
    expense.amount = automationTolerances.airfare.incidentalThresholdAmount;
    await EventBus.mockEvent(api, "expense", "adjustAmount", expense.orgID, expense);
    response = await bookingsApi.getBookings(query);
    [booking] = response.body?.items ?? [];
    expect(booking?.type, "booking type should be airfare").to.equal(BookingType.airfare);
    expense.amount = automationTolerances.airfare.incidentalThresholdAmount - 1;
    await EventBus.mockEvent(api, "expense", "adjustAmount", expense.orgID, expense);
    response = await bookingsApi.getBookings(query);
    [booking] = response.body?.items ?? [];
    expect(
      booking?.type,
      "booking type should be misc if an airfare MMC and below incidental threshold",
    ).to.equal(BookingType.misc);
  });

  it("identify airfare incidentals based on amount; booking remains 'misc' on l2 event", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.amount = automationTolerances.airfare.incidentalThresholdAmount - 10;

    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    let [booking] = response.body?.items ?? [];
    expect(booking?.type, "booking type should be misc if an airfare MMC but below ").to.equal(
      BookingType.misc,
    );
    expect(
      booking?.allowedTypes.includes(BookingType.airfare),
      "allowedTypes should include raw booking type of airfare",
    ).to.be.true;
    expect(booking?.allowedTypes.includes(BookingType.misc), "allowedTypes should include misc").to
      .be.true;

    ctx.user = testUsers.spender;

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.amountDue = expense.amount;
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.airfare();

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );

    response = await bookingsApi.getBookings({
      expenseID: expenseSummary.ID,
    });
    expect(response.statusCode).to.equal(200, "validating first event");
    [booking] = response.body?.items ?? [];
    expect(
      booking?.type,
      "booking type should be misc if an airfare MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);
  });

  it("identify airfare incidentals based on l2 contents", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3058"; // Delta air
    expense.amount = automationTolerances.airfare.incidentalThresholdAmount - 10;
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    let [booking] = response.body?.items ?? [];
    expect(
      booking?.type,
      "booking type should be misc if an airfare MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);

    ctx.user = testUsers.spender;

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.amountDue = expense.amount;
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.airfare();
    _.set(expenseSummary, "level2Data.airfare[0].flightLegs[0].destinationAirportCode", "FEE");

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    response = await bookingsApi.getBookings({
      expenseid: expenseSummary.ID,
    });
    expect(response.statusCode).to.equal(200, "validating first event");
    [booking] = response.body?.items ?? [];
    expect(booking?.type, "booking type should be misc if an airfare MMC but below ").to.equal(
      BookingType.misc,
    );
  });

  it("should create booking for new card transaction message with vehicle related merchant", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Hertz",
        categoryCode: "3357",
        rawName: "Hertz",
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body!.items;
    expect(booking?.expenseID).to.equal(expenseID);
    expect(booking?.transaction.cardLast4).to.equal(expense.card.last4);
    expect(booking?.transaction.mcc).to.equal(expense.merchant.categoryCode);

    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events).to.have.lengthOf(2); // booking+receipt
    const lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");
    expect(lastEvent?.data?.expenseID).to.equal(expenseID);
  });

  it("identify carRental incidentals based on amount; booking remains 'misc' on l2 event", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3357"; // Hertz
    expense.amount = automationTolerances.vehicleRental.incidentalThresholdAmount - 10;
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    let [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(
      booking?.type,
      "booking type should be misc if an vehicleRental MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);
    expect(
      booking?.allowedTypes.includes(BookingType.vehicleRental),
      "allowedTypes should include raw booking type of vehicleRental",
    ).to.be.true;
    expect(booking?.allowedTypes.includes(BookingType.misc), "allowedTypes should include misc").to
      .be.true;

    ctx.user = testUsers.spender;

    // Generate a fake level2 event, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.rental();

    // Make sure the amountDue is above tolerance (but don't change the expense amount)
    // We want to make sure that the expense amount is the value used to check for incidental.
    expenseSummary.amountDue =
      expense.amount + automationTolerances.vehicleRental.incidentalThresholdAmount;

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );

    response = await bookingsApi.getBookings({
      expenseid: expenseSummary.ID,
    });
    expect(response.statusCode).to.equal(200, "validating first event");
    [booking] = response.body?.items ?? [];
    expect(response.body?.items).to.have.length.greaterThan(0);
    Expect.exists(booking);
    expect(
      booking.type,
      "booking type should remain misc after L2 event and prefer amount from expense, not level2Data",
    ).to.equal(BookingType.misc);
  });

  it("should not identify carRental incidentals based on l2 rentalRate", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3357"; // Hertz
    expense.amount =
      automationTolerances.vehicleRental.incidentalThresholdAmount -
      fake.number.int({ min: 1, max: 100 });
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    let [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(
      booking.type,
      "booking type should be misc if an vehicleRental MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);

    ctx.user = testUsers.spender;

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.rental();
    expenseSummary.amountDue = expense.amount;

    // CV3-22782: No longer use rentalRate to detect incidental
    _.set(expenseSummary, "level2Data.rental.0.rentalRate", 0);
    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    response = await bookingsApi.getBookings({
      expenseid: expenseSummary.ID,
    });
    expect(response.statusCode).to.equal(200, "validating first event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(
      booking.type,
      "booking type remains misc if amount is below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);
  });

  it("should create booking for new card transaction message with hotel related merchant", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Hilton",
        categoryCode: "3504",
        rawName: "Hilton",
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(booking.expenseID).to.equal(expenseID);
    expect(booking.transaction.cardLast4).to.equal(expense.card.last4);
    expect(booking.transaction.mcc).to.equal(expense.merchant.categoryCode);

    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events).to.have.lengthOf(2); // booking+receipt
    const lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");

    expect(lastEvent?.data?.expenseID).to.equal(expenseID);
  });

  it("should notify expense on level2 of hotel expense", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Hilton",
        categoryCode: "3504",
        rawName: "Hilton",
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);

    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(booking.expenseID).to.equal(expenseID);
    expect(booking.transaction.cardLast4).to.equal(expense.card.last4);
    expect(booking.transaction.mcc).to.equal(expense.merchant.categoryCode);

    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events).to.have.lengthOf(2); // booking+receipt
    let lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");

    expect(lastEvent?.data.expenseID).to.equal(expenseID);

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.hotel();
    expenseSummary.amountDue = expense.amount;

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    expect(eventStore.events).to.have.lengthOf(4); // booking+receipt
    lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("updated");

    expect(lastEvent?.data.expenseID).to.equal(expenseID);
  });

  it("identify hotel incidentals based on amount; booking remains 'misc' on l2 event", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3640"; // Hyatt
    expense.amount = automationTolerances.hotel.incidentalThresholdAmount - 10;
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    let [booking] = response.body?.items ?? [];
    Expect.exists(booking);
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

    ctx.user = testUsers.spender;

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.hotel();
    expenseSummary.amountDue = expense.amount;

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    response = await bookingsApi.getBookings({
      expenseid: expenseSummary.ID,
    });
    expect(response.body?.items).to.have.length.greaterThan(0);
    [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(
      booking.type,
      "booking type should remain misc after valid L2 is processed as long as amount is below threshold",
    ).to.equal(BookingType.misc);
  });

  it("identify hotel incidentals based on amount; don't recategorize on l2 event with incomplete data", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "3640"; // Hyatt
    expense.amount = automationTolerances.hotel.incidentalThresholdAmount - 10;
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    let response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    let [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(
      booking.type,
      "booking type should be misc if an hotel MMC but below incidentalThresholdAmount",
    ).to.equal(BookingType.misc);
    expect(
      booking.allowedTypes.includes(BookingType.hotel),
      "allowedTypes should include raw booking type of hotel",
    ).to.be.true;
    expect(booking.allowedTypes.includes(BookingType.misc), "allowedTypes should include misc").to
      .be.true;

    ctx.user = testUsers.spender;

    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary();
    expenseSummary.ID = expense.ID;
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.hotel();
    expenseSummary.amountDue = expense.amount;

    // We often see incidental data here with everything set to null
    // @ts-expect-error TS18048
    Object.keys(expenseSummary.level2Data.hotel[0]).forEach(
      // @ts-expect-error TS18048
      (i) => (expenseSummary.level2Data.hotel[0][i] = null),
    );

    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    response = await bookingsApi.getBookings({ expenseid: expenseSummary.ID });
    expect(response.body?.items).to.have.length.greaterThan(0);
    [booking] = response.body?.items ?? [];
    Expect.exists(booking);

    expect(
      booking.type,
      "booking type should remain misc after incidental-type L2 data is processed",
    ).to.equal(BookingType.misc);
  });

  it("identify laundry-related incidentals based on MCC; adds hotel in allowedTypes", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    ctx.user = testUsers.spender;

    // Generate a fake expense
    const expense = fake.expenses.expense();
    expense.orgID = ctx.user.orgID;
    expense.userID = ctx.user.ID;
    expense.merchant.categoryCode = "7216"; // 'DRY CLEANERS'
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);
    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const response = await bookingsApi.getBookings({
      expenseid: expense.ID,
    });
    expect(response.statusCode).to.equal(200, "validating expense-create event");
    expect(response.body?.items).to.have.length.greaterThan(0);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(booking.type, "booking type should be misc if it's a laundry-MMC").to.equal(
      BookingType.misc,
    );
    expect(
      booking.allowedTypes.includes(BookingType.hotel),
      "allowedTypes should include raw booking type of hotel",
    ).to.be.true;
    expect(booking.allowedTypes.includes(BookingType.misc), "allowedTypes should include misc").to
      .be.true;
  });

  // TRAV-962 disable creating bookings for new card transaction
  it("should create booking for new card transaction message with airfare related merchant", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "United Airlines",
        categoryCode: "3000",
        rawName: "United",
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    expect(response.body?.items).to.have.length.greaterThan(0);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(booking.expenseID).to.equal(expenseID);
    expect(booking.transaction.cardLast4).to.equal(expense.card.last4);
    expect(booking.transaction.mcc).to.equal(expense.merchant.categoryCode);

    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events).to.have.lengthOf(2); // booking+receipt
    const lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");

    expect(lastEvent?.data.expenseID).to.equal(expenseID);
  });

  it("should not create a booking for new card transaction with non-booking merchant", async ({
    expect,
    ctx,
    testUsers,
    expenseGetByIDStub,
    bookingsApi,
    api,
  }) => {
    const expenseID = fake.cid.ID();
    const expense = createExpenseWithMerchant(
      {
        name: "Not Travel",
        categoryCode: "0000", // Not real, so definitely not travel-related.
        rawName: "Definitely Not Travel",
      },
      expenseID,
      ctx.user.orgID,
    );
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({ expenseid: expenseID });

    // it should not have created a booking
    expect(response.statusCode, "should get an ok status for empty list").to.equal(200);
    expect(response.body?.items, "should not create a booking").to.be.empty;
  });

  it("should create a booking for new card transaction with aggregator merchant", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    api,
    testUsers,
    bookingsApi,
  }) => {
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
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({
      expenseid: expenseID,
    });

    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    expect(response.body?.items).to.have.length.greaterThan(0);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);

    expect(booking.expenseID).to.equal(expenseID);
    expect(booking.type).to.equal(BookingType.unknown);
    expect(booking.transaction.cardLast4).to.equal(expense.card.last4);
    expect(booking.transaction.mcc).to.equal(expense.merchant.categoryCode);

    // TODO: TRAV-1527 check for both booking-created and the isTravelRelated SQS message
    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(
      eventStore.events,
      "after TRAV-1527, two notifications should be created (booking+receipt)",
    ).to.have.lengthOf(2); // booking+receipt
    const lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");
    expect(lastEvent?.data.expenseID).to.equal(expenseID);
  });

  it("Handling a level2datamatched message", async ({
    expect,
    ctx,
    expenseGetByIDStub,
    testUsers,
    bookingsApi,
    api,
  }) => {
    ctx.user = testUsers.spender;
    // Generate a fake expense, ensuring it has some booking data
    const expenseSummary = fake.level2data.expenseSummary({
      minAmount: automationTolerances.airfare.incidentalThresholdAmount + 1,
    });
    expenseSummary.orgID = ctx.user.orgID;
    expenseSummary.userID = ctx.user.ID;
    expenseSummary.level2Data = fake.level2data.airfare();
    const normalizedLevel2 = Level2BookingSource.normalizeLevel2Data(_.cloneDeep(expenseSummary));

    expenseGetByIDStub.mockResolvedValue(expenseSummary);
    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    const request: Record<string, string> = {
      expenseid: expenseSummary.ID,
    };
    let response = await bookingsApi.getBookings(request);
    expect(response.statusCode).to.equal(200, "validating first event");
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    const [booking] = response.body?.items ?? [];
    Expect.exists(booking);
    expect(booking.expenseID, "booking expenseID should match normalizedLevel2.ID").to.equal(
      normalizedLevel2.ID,
    );
    expect(booking.spenderUserID, "level2 userID should become spenderUserID").to.have.equal(
      expenseSummary.userID,
    );
    expect(booking.sourceIDs, "should have sourceIDs for level2").to.have.lengthOf(1); // level2 (center source now inlined)
    Expect.exists(booking.airfare);
    expect(booking.airfare).to.have.lengthOf(1);
    expect(booking.startDate, "startDate should have a value").to.not.be.null; // actual value depends on random input
    expect(booking.endDate, "endDate should not be null").to.not.be.null; // approx, as used for matching
    expect(booking.transaction.hasLevel2, "hasLevel2 should be false").to.be.true;
    expect(booking.transaction.cardLast4, "cardLast4 should match expense").to.equal(
      expenseSummary.last4,
    );
    expect(booking?.transaction.amount, "amount should match expense").to.equal(
      expenseSummary.amountDue,
    );
    // Do a little fudging to check for sourceName and locked status
    // without letting the unique ID values of the sources interfere
    const expected = booking.sourceIDs.map((s) => {
      return { [s.sourceName]: s.locked };
    });
    expect(expected).to.deep.include({ level2: true });
    // expect(response.body?.source?.level2).to.deep.equal(normalizedLevel2);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    request.spenderid = testUsers.spender.ID;
    for (const user of [
      testUsers.travelArranger,
      testUsers.travelManager,
      testUsers.financeManager,
    ]) {
      ctx.user = user;
      response = await bookingsApi.getBookings(request);
      expect(response.statusCode).to.equal(200, "validating first event");
      expect(
        response.body?.items,
        `one booking should match for ${user.firstName} ${user.lastName}`,
      ).to.have.lengthOf(1);
      expect(
        response.body?.items?.[0]?.expenseID,
        `booking expenseID should match normalizedLevel2.ID when searching as ${user.firstName} ${user.lastName}`,
      ).to.equal(normalizedLevel2.ID);
    }

    // And also verify that the level2datamatched event handler
    // "submitted" a bookingCreated event to the event bus
    const eventStore = ctx.params?.eventStoreClient as unknown as MockEventStoreV1;
    expect(eventStore.events, "bookingCreated event was submitted").to.have.lengthOf(2); // booking+receipt
    let lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("created");
    expect(lastEvent?.data.expenseID).to.equal(normalizedLevel2.ID);

    // Let's submit the same event again to make sure that our load-existing-from-Mongo code works, too
    expenseGetByIDStub.mockResolvedValue(expenseSummary);
    await EventBus.mockEvent(
      api,
      "expense",
      "level2datamatched",
      expenseSummary.orgID,
      expenseSummary,
    );
    const response2 = await bookingsApi.getBookings(request);
    expect(response2.statusCode).to.equal(200, "validating second event");
    expect(
      response2.body?.items,
      "only one booking exists after duplicate level2data event",
    ).to.have.lengthOf(1);
    const [booking2] = response2.body?.items ?? [];
    Expect.exists(booking2);
    expect(booking2.updatedDateTime).to.not.equal(response.body?.[0]?.updatedDateTime);
    // FIXME find a better way to do 'omit'
    expect(
      _.omit(booking2, ["updatedDateTime", "matchResults", "_meta"]),
      "booking2 should mostly deep match booking",
    ).to.deep.equal(_.omit(booking, ["updatedDateTime", "matchResults", "_meta"]));

    // And also verify that the level2datamatched event handler
    // "submitted" a bookingUpdated event to the event bus
    expect(eventStore.events, "bookingUpdated event was also submitted").to.have.lengthOf(4); // booking+receipt
    lastEvent = eventStore.events.at(-2);
    expect(lastEvent?.entityType).to.equal("booking");
    expect(lastEvent?.eventType).to.equal("updated"); // note: this is now not "created"
    expect(lastEvent?.data?.expenseID).to.equal(normalizedLevel2.ID);
  });

  it("Handling expense-delete event, should be able to delete a booking", async ({
    expect,
    ctx,
    api,
    mongo,
    mongoSource,
  }) => {
    const expenseID = fake.cid.ID();
    // Build ourselves a fake Booking and sources
    const level2Source = Level2BookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
      expenseID,
      spenderUserID: ctx.user.ID,
      userID: ctx.user.ID,
    });
    const bookingSource = await mongoSource.upsertBookingSource(level2Source);
    expect(bookingSource).to.exist;

    let booking = Booking.createFromSource(level2Source);
    booking = await mongo.createBooking(booking);

    await EventBus.mockEvent(api, "expense", "delete", ctx.user.orgID, {
      ID: expenseID,
      orgID: ctx.user.orgID,
    });

    const bookingSource2 = await mongoSource.getBookingSourceByID(bookingSource.ID);
    expect(bookingSource2).to.be.null;

    const booking2 = await mongo.getBookingByID(booking.ID);
    expect(booking2).to.be.null;
  });

  it("Handling expense-delete event, should be able to delete one booking source", async ({
    expect,
    ctx,
    api,
    mongo,
    mongoSource,
  }) => {
    const expenseID = fake.cid.ID();
    // Build ourselves a fake Booking and sources
    const level2Source = Level2BookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
      expenseID,
      spenderUserID: ctx.user.ID,
      userID: ctx.user.ID,
    });
    const bookingSource = await mongoSource.upsertBookingSource(level2Source);
    expect(bookingSource).to.exist;

    let booking = Booking.createFromSource(level2Source);
    booking = await mongo.createBooking(booking);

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

    await EventBus.mockEvent(api, "expense", "delete", ctx.user.orgID, {
      ID: expenseID,
      orgID: ctx.user.orgID,
    });

    const bookingSource2 = await mongoSource.getBookingSourceByID(bookingSource.ID);
    expect(bookingSource2).to.be.null;

    const booking2 = await mongo.getBookingByID(booking.ID);
    expect(booking2?.sourceIDs).to.have.lengthOf(1);
  });

  it("Handling tmc.policies event", async ({
    expect,
    ctx,
    mongo,
    mongoSource,
    expenseGetByIDStub,
    testUsers,
    api,
    bookingsApi,
  }) => {
    //Create expense with Booking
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
    expenseGetByIDStub.mockResolvedValue(expense);
    await EventBus.mockEvent(api, "expense", "create", expense.orgID, expense);

    // Verify that the raw booking data returned from the API matches
    // what we sent in.
    ctx.user = testUsers.financeManager;
    const response = await bookingsApi.getBookings({ expenseid: expenseID });

    expect(response.statusCode).to.equal(200);
    expect(response.body?.items, "one booking should be created").to.have.lengthOf(1);
    let [booking] = response.body?.items ?? [];
    Expect.exists(booking);

    //Create Source
    const spotnanaSource = SpotnanaBookingSource.create({
      type: BookingType.airfare,
      orgID: ctx.user.orgID,
    });
    _.set(spotnanaSource, "spotnana", spotnanaData);
    //Attach spotnana src
    await mongoSource.upsertBookingSource(spotnanaSource);
    booking = await mongo.attachSource(booking as Booking, spotnanaSource, false);
    booking = await BookingProjector.projectAndSave({
      ctx,
      // @ts-expect-error TS2345
      booking,
      eventType: undefined,
      mongo,
      mongoSource,
      forceNotify: true,
    });

    // Mock Policies event to check is it work
    await EventBus.mockEvent(api, "tmc", "policies", ctx.user.orgID, booking);
  });
});
