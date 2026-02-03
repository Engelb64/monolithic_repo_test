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
} from "@core/center-sdk";
import { ApiResponse, FeatureTogglesV2, ITravelArrangerUserTypes, Time, Utils } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect, type ILambdaErrorBody } from "@core/test-utils";

import { Booking } from "../Booking";
import { Level2BookingSource } from "../bookingSource";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import { basicAirfareLevel2Data } from "./mocks";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import { EventBus, travelerCard } from "./utils";

type LocalTestContext = {
  expenseGetByIDStub: MockInstance;
  getMerchantByKeywordsStub: MockInstance;
  matchAndSaveSpy: MockInstance;
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("API - CRUD Bookings", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    // mock some common functionality
    context.expenseGetByIDStub = vi.spyOn(ExpenseService, "getByID").mockImplementation(() => {
      console.error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
      throw new Error(`unit test failed to implement expenseGetByIDStub: ${context.task.name}`);
    });

    context.getMerchantByKeywordsStub = vi
      .spyOn(MerchantsService, "getMerchantByKeywords")
      .mockImplementation(() => {
        console.error(
          `unit test failed to implement getMerchantByKeywordsStub: ${context.task.name}`,
        );
        throw new Error(
          `unit test failed to implement getMerchantByKeywordsStub: ${context.task.name}`,
        );
      });

    vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);

    context.ctx.user = context.testUsers.financeManager;

    return runAfter;
  });

  describe("filter", () => {
    it("should able to filter bookings based on params", async ({
      expect,
      ctx,
      mongo,
      callAPI,
    }) => {
      // @ts-expect-error TS2352
      const booking = Booking.createFromJson({
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as Booking);
      await mongo.createBooking(booking);

      // 2nd booking acts as a control when isUnmanaged is undefined
      const booking2 = Booking.createFromJson({
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(booking2);

      let requestGetBookings: any = {
        httpMethod: "GET",
        url: "/v3.0/bookings",
        queryParams: {
          spenderUserID: ctx.user.ID,
        },
      };
      let response;
      // let response = await callAPI(requestGetBookings);
      // expect(response.body?.length, '2 bookings should exist for spenderUserID').to.equal(2);

      let requestPatchBookingWithIsUnmanaged: any = {
        httpMethod: "PATCH",
        url: "/v3.0/bookings/{bookingID}",
        pathParams: {
          bookingID: booking.ID,
        },
        body: [{ op: "add", path: "/isUnmanaged", value: true }],
      };
      response = await callAPI(requestPatchBookingWithIsUnmanaged);
      expect(response.statusCode).to.equal(200);

      requestGetBookings = {
        httpMethod: "GET",
        url: "/v3.0/bookings",
        queryParams: {
          spenderid: ctx.user.ID,
          managedonly: "true",
        },
      };

      // response = await callAPI(requestGetBookings);
      // expect(response.statusCode).to.equal(200);
      // expect(response.body?.length, '1 booking should update managedonly').to.equal(1);

      requestPatchBookingWithIsUnmanaged = {
        httpMethod: "PATCH",
        url: "/v3.0/bookings/{bookingID}",
        pathParams: {
          bookingID: booking.ID,
        },
        body: [{ op: "replace", path: "/isUnmanaged", value: false }],
      };
      response = await callAPI(requestPatchBookingWithIsUnmanaged);
      expect(response.statusCode).to.equal(200);

      requestGetBookings = {
        httpMethod: "GET",
        url: "/v3.0/bookings",
        queryParams: {
          spenderid: ctx.user.ID,
          managedonly: "true",
        },
      };
      response = await callAPI(requestGetBookings);
      expect(response.body?.items.length, "2 booking should exist again for managedonly").to.equal(
        2,
      );
    });
  });

  describe("get bookings", () => {
    it("should be able to get a booking by ID", async ({
      expect,
      ctx,
      expenseGetByIDStub,
      api,
      testUsers,
      bookingsApi,
    }) => {
      // Generate a fake expense, ensuring it has some booking data
      const expenseSummary = fake.level2data.expenseSummary();
      expenseSummary.orgID = ctx.user.orgID;
      expenseSummary.userID = ctx.user.ID;
      expenseSummary.level2Data = fake.level2data.airfare();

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
      ctx.user = testUsers.financeManager;
      const response = await bookingsApi.getBookings({
        expenseid: expenseSummary.ID,
      });
      expect(response.body?.items).to.have.length.greaterThan(0);
      const [booking] = response.body?.items ?? [];
      Expect.exists(booking);

      const responseGetBookingByID = await bookingsApi.getBookingByID(booking.ID);
      expect(
        responseGetBookingByID.statusCode,
        "should get an ok status for booking by ID",
      ).to.equal(200);
      expect(responseGetBookingByID.body?.ID, "should get a booking with requested ID").to.equal(
        response.body?.items?.[0]?.ID,
      );
    });

    it("should able to get bookings as an EA", async ({
      expect,
      ctx,
      mongo,
      bookingsApi,
      testUsers,
    }) => {
      const booking = Booking.createFromJson({
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(booking);

      const bookingWithTraveler = Booking.createFromJson({
        userID: travelerCard.cardholderID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(bookingWithTraveler);

      let responseGetBookings = await bookingsApi.getBookings({
        spenderid: ctx.user.ID,
      });
      expect(responseGetBookings?.body?.items).to.have.lengthOf(2);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.expenseApprover;
        responseGetBookings = await bookingsApi.getBookings({
          spenderid: origUser.ID,
        });
        expect(responseGetBookings?.body?.items).to.have.lengthOf(2);

        responseGetBookings = await bookingsApi.getBookings({
          spenderid: travelerCard.cardholderID,
        });
        expect(responseGetBookings?.body?.items).to.have.lengthOf(1);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should able to get bookings as a delegate", async ({
      expect,
      ctx,
      mongo,
      testUsers,
      bookingsApi,
    }) => {
      const booking = Booking.createFromJson({
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(booking);

      const bookingWithTraveler = Booking.createFromJson({
        userID: travelerCard.cardholderID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(bookingWithTraveler);

      let responseGetBookings = await bookingsApi.getBookings({
        spenderid: ctx.user.ID,
      });
      expect(responseGetBookings.body?.items).to.have.lengthOf(2);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.expenseDelegate;
        ctx.user.delegateOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
          {
            ID: travelerCard.cardholderID,
            firstName: "Traveler",
            lastName: "User",
          },
        ];

        responseGetBookings = await bookingsApi.getBookings({
          spenderid: origUser.ID,
        });
        expect(responseGetBookings.body?.items).to.have.lengthOf(2);

        responseGetBookings = await bookingsApi.getBookings({
          spenderid: travelerCard.cardholderID,
        });
        expect(responseGetBookings.body?.items).to.have.lengthOf(1);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should able to get bookings as a travel arranger", async ({
      expect,
      ctx,
      mongo,
      testUsers,
      bookingsApi,
    }) => {
      const booking = Booking.createFromJson({
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(booking);

      const bookingWithTraveler = Booking.createFromJson({
        userID: travelerCard.cardholderID,
        orgID: ctx.user.orgID,
        type: BookingType.airfare,
        ID: Utils.newID(),
        sourceIDs: [],
        expenseID: null,
        spenderUserID: ctx.user.ID,
      } as unknown as Booking);
      await mongo.createBooking(bookingWithTraveler);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.travelArranger;
        ctx.user.travelArrangerOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
          {
            ID: travelerCard.cardholderID,
            firstName: "Traveler",
            lastName: "User",
          },
        ];
        ctx.user.travelArrangerOfInfo = {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [
            {
              ID: origUser.ID,
              firstName: origUser.firstName,
              lastName: origUser.lastName,
            },
            {
              ID: travelerCard.cardholderID,
              firstName: "Traveler",
              lastName: "User",
            },
          ],
        };

        let responseGetBookings = await bookingsApi.getBookings({
          spenderid: origUser.ID,
        });
        expect(responseGetBookings.body?.items).to.have.lengthOf(2);

        responseGetBookings = await bookingsApi.getBookings({
          spenderid: travelerCard.cardholderID,
        });
        expect(responseGetBookings.body?.items).to.have.lengthOf(1);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should be able to get 404 on a booking by ID", async ({ expect, bookingsApi }) => {
      const responseGetBookingByID = await bookingsApi.getBookingByID<ILambdaErrorBody>(
        fake.cid.ID(),
      );
      expect(responseGetBookingByID.statusCode, "should get 404 status for booking by ID").to.equal(
        404,
      );
      expect(responseGetBookingByID.body?.errorMessage, "should not get a booking").to.equal(
        ApiResponse.notFound().body,
      );
    });
  });

  describe("read booking source", () => {
    it("should not report having level2 if does not has real level2", async ({
      expect,
      ctx,
      mongo,
      mongoSource,
    }) => {
      const { orgID } = ctx.user;
      const l2Source = Level2BookingSource.create({
        type: BookingType.airfare,
        orgID,
        expenseID: basicAirfareLevel2Data.ID,
        spenderUserID: basicAirfareLevel2Data.userID,
        userID: undefined,
      });

      const sourceJson = await mongoSource.upsertBookingSource(l2Source);
      expect(
        sourceJson.transaction?.hasLevel2,
        "booking source does not have hasLevel2 set pre-level2",
      ).not.to.be.true;

      let booking = Booking.createFromSource(new Level2BookingSource(sourceJson));
      expect(booking?.transaction.hasLevel2, "booking does not have hasLevel2 set pre-level2").to.be
        .false;

      booking = await mongo.upsertBooking(booking);
      expect(booking?.transaction.hasLevel2, "booking still does not have level2 after upsert").to
        .be.false;

      const booking2 = await mongo.getBookingByID(booking.ID);
      expect(
        booking2?.transaction.hasLevel2,
        "booking still does not have level2 after fetch from database",
      ).to.be.false;
    });
    it("should know if has true level2 data", async ({ expect, ctx, mongo, mongoSource }) => {
      const { orgID } = ctx.user;
      const l2Source = Level2BookingSource.create({
        type: BookingType.airfare,
        orgID,
        expenseID: basicAirfareLevel2Data.ID,
        spenderUserID: basicAirfareLevel2Data.userID,
        userID: undefined,
      });

      let sourceJson = await mongoSource.upsertBookingSource(l2Source);
      expect(
        sourceJson.transaction?.hasLevel2,
        "booking source does not have hasLevel2 set pre-level2",
      ).not.to.be.true;
      await l2Source.mergeLevel2Data({ ctx, expenseSummary: basicAirfareLevel2Data });
      sourceJson = await mongoSource.upsertBookingSource(l2Source);
      expect(
        sourceJson?.transaction?.hasLevel2,
        "booking source hasLevel2 set after merging level2 data",
      ).to.be.true;
      // fetch from DB
      // @ts-expect-error TS2322
      sourceJson = await mongoSource.getBookingSourceByID(sourceJson.ID);
      expect(sourceJson?.transaction?.hasLevel2, "booking source hasLevel2 set after load from DB")
        .to.be.true;

      let booking = Booking.createFromSource(new Level2BookingSource(sourceJson));
      expect(booking?.transaction.hasLevel2, "booking hasLevel2 set").to.be.true;

      booking = await mongo.upsertBooking(booking);
      expect(booking?.transaction.hasLevel2, "booking hasLevel2 set after upsert").to.be.true;

      // @ts-expect-error TS2322
      booking = await mongo.getBookingByID(booking.ID);
      expect(booking?.transaction.hasLevel2, "booking hasLevel2 set after load from DB").to.be.true;
    });
  });

  describe("create booking", () => {
    describe("POST /v3.0/bookings", () => {
      it("should return 200 and mcc", async ({ expect, ctx, mongo, mongoSource, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const body = {
          expenseID,
          mcc: "3000",
        };
        const response = await bookingsApi.createBooking(body);
        expect(response.body?.ID, "createBooking should return a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(
          response.body?.sourceIDs,
          "createBooking should return a valid booking",
        ).to.have.length.greaterThan(0);
        Expect.exists(response.body?.sourceIDs[0]);

        const userSource = await mongoSource.getBookingSourceByID(
          response.body.sourceIDs[0].sourceID.ID,
        );
        expect(userSource?.transaction?.mcc).to.equal(body.mcc);

        const booking = await mongo.getBookingByID(response.body.ID);
        expect(booking).to.exist;
        expect(response.statusCode).to.equal(200);
        expect(response.body?.expenseID).to.equal(expenseID);
        expect(response.body?.type).to.equal(BookingType.airfare);
        expect(response.body?.transaction.mcc).to.equal(body.mcc);
        expect(response.body?.transaction.amount).to.equal(null);
        expect(response.body?.transaction.createdDateTime).to.equal(null);
        expect(response.body?.airfare).to.exist;
        expect(response.body?.spenderUserID).to.equal(ctx.user.ID);
        expect(response.body?.userID).to.equal(ctx.user.ID);
      });

      it("should allow setting bookings user", async ({
        expect,
        mongo,
        mongoSource,
        bookingsApi,
      }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const spenderUserID = "637d588af2c01d64d7b47277";
        const body = {
          expenseID,
          mcc: "3000",
          spenderUserID,
        };
        const response = await bookingsApi.createBooking(body);
        expect(response.statusCode).to.equal(200);

        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(
          response.body?.sourceIDs,
          "createBooking should return a valid booking",
        ).to.have.length.greaterThan(0);
        Expect.exists(response.body?.sourceIDs[0]);

        expect(response.body.expenseID).to.equal(expenseID);
        expect(response.body.type).to.equal(BookingType.airfare);
        expect(response.body.transaction.mcc).to.equal(body.mcc);
        expect(response.body.transaction.amount).to.equal(null);
        expect(response.body.transaction.createdDateTime).to.equal(null);
        expect(response.body.airfare).to.exist;
        expect(response.body.spenderUserID).to.equal(spenderUserID);
        expect(response.body.userID).to.equal(spenderUserID);

        const booking = await mongo.getBookingByID(response.body.ID);
        expect(booking).to.exist;

        const userSource = await mongoSource.getBookingSourceByID(
          response.body.sourceIDs[0].sourceID.ID,
        );
        expect(userSource?.transaction?.mcc).to.equal(body.mcc);
      });

      it("should return 200 and amount", async ({ expect, mongo, mongoSource, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const body = {
          expenseID,
          mcc: "3000",
          amount: "1500.50",
        };
        const response = await bookingsApi.createBooking(body);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(
          response.body?.sourceIDs,
          "createBooking should return a valid booking",
        ).to.have.length.greaterThan(0);
        Expect.exists(response.body?.sourceIDs[0]);

        expect(response.body?.expenseID).to.equal(expenseID);
        expect(response.body?.type).to.equal(BookingType.airfare);
        expect(response.body?.transaction.mcc).to.equal(body.mcc);
        expect(response.body?.transaction.amount).to.equal(Number(body.amount));
        expect(response.body?.transaction.createdDateTime).to.equal(null);
        expect(response.body?.airfare).to.exist;

        const booking = await mongo.getBookingByID(response.body.ID);
        expect(booking?.ID).to.exist;

        const userSource = await mongoSource.getBookingSourceByID(
          response.body.sourceIDs[0].sourceID.ID,
        );
        expect(userSource?.transaction?.amount).to.equal(Number(body.amount));
      });

      it("should return 200 and transactionDateTime", async ({
        expect,
        mongo,
        mongoSource,
        bookingsApi,
      }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const body = {
          expenseID,
          mcc: "3000",
          transactionDateTime: Time.normalizeDateTime("2021-11-29 23:59:59"),
        };
        const response = await bookingsApi.createBooking(body);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(
          response.body?.sourceIDs,
          "createBooking should return a valid booking",
        ).to.have.length.greaterThan(0);
        Expect.exists(response.body?.sourceIDs[0]);

        expect(response.body?.expenseID).to.equal(expenseID);
        expect(response.body?.type).to.equal(BookingType.airfare);
        expect(response.body?.transaction.mcc).to.equal(body.mcc);
        expect(response.body?.transaction.amount).to.equal(null);
        expect(response.body?.transaction.createdDateTime).to.equal(body.transactionDateTime);
        expect(response.body?.airfare).to.exist;

        const booking = await mongo.getBookingByID(response.body.ID);
        expect(booking).to.exist;

        const userSource = await mongoSource.getBookingSourceByID(
          response.body.sourceIDs[0].sourceID.ID,
        );
        expect(userSource?.transaction?.createdDateTime).to.equal(body.transactionDateTime);
      });

      it("should return 200", async ({ expect, mongo, mongoSource, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const body = {
          expenseID,
          mcc: "3000",
          transactionDateTime: Time.normalizeDateTime("2021-11-29 23:59:59"),
          amount: "100500",
        };
        const response = await bookingsApi.createBooking(body);
        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.expenseID).to.equal(expenseID);
        expect(response.body?.type).to.equal(BookingType.airfare);
        expect(response.body?.transaction.amount).to.equal(Number(body.amount));
        expect(response.body?.transaction.createdDateTime).to.equal(body.transactionDateTime);
        expect(response.body?.transaction.mcc).to.equal(body.mcc);
        expect(response.body?.isOOP).to.be.true;
        expect(response.body?.airfare).to.exist;

        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);
        expect(
          response.body?.sourceIDs,
          "createBooking should return a valid booking",
        ).to.have.length.greaterThan(0);
        Expect.exists(response.body?.sourceIDs[0]);

        const booking = await mongo.getBookingByID(response.body.ID);
        const userSource = await mongoSource.getBookingSourceByID(
          response.body.sourceIDs[0].sourceID.ID,
        );

        expect(booking).to.exist;
        expect(userSource?.transaction?.createdDateTime).to.equal(body.transactionDateTime);
        expect(userSource?.transaction?.amount).to.equal(Number(body.amount));
      });

      it("should return 400 and amount is NaN", async ({ expect, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const body = {
          expenseID,
          mcc: "3000",
          amount: "test",
        };
        const response = await bookingsApi.createBooking<ILambdaErrorBody>(body);
        expect(response.statusCode).to.equal(400);
        expect(response?.body?.errorMessage).to.equal("Invalid request. Amount is NaN");
      });

      it("should return 400 if expenseID exist", async ({ expect, mongo, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const mcc = "3000";
        const response = await bookingsApi.createBooking({ expenseID, mcc });
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID).to.exist;
        expect(response.body?.expenseID).to.equal(expenseID);
        expect(response.body?.type).to.equal(BookingType.airfare);
        expect(response.body?.transaction.mcc).to.equal(mcc);
        expect(response.body?.isOOP).to.be.true;
        expect(response.body?.airfare).to.exist;
        const booking = await mongo.getBookingByID(response.body!.ID);
        expect(booking).to.exist;
        const errResponse = await bookingsApi.createBooking<ILambdaErrorBody>({ expenseID });
        expect(errResponse.statusCode).to.equal(400);
        expect(errResponse?.body?.errorMessage).to.equal(
          "Invalid request. Booking for expenseID already exist",
        );
      });

      it("should return 400 if no expenseID", async ({ expect, bookingsApi }) => {
        const mcc = "3000";
        const response = await bookingsApi.createBooking<ILambdaErrorBody>({ mcc });
        expect(response.statusCode).to.equal(400);
        expect(response?.body?.errorMessage).to.equal(
          'Invalid request. requires property "expenseID"',
        );
      });

      it("should return 200 if no mcc ", async ({ expect, mongo, bookingsApi }) => {
        const expenseID = "8af0cd97-1b0f-45f4-b045-bdfb5f354a41";
        const response = await bookingsApi.createBooking({ expenseID });
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID, "createBooking should create a valid booking").to.exist;
        Expect.exists(response.body?.ID);

        expect(response.body.expenseID).to.equal(expenseID);
        expect(response.body.type).to.equal(BookingType.none);
        expect(response.body.isOOP).to.be.true;
        expect(response.body.transaction.mcc).to.not.exist;

        const booking = await mongo.getBookingByID(response.body.ID);
        expect(booking?.ID).to.equal(response.body.ID);
      });
    });
  });
});
