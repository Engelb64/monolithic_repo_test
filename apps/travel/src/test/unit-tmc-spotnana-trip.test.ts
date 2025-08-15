import _ from "lodash";
import { afterAll, describe, vi, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import {
  BookingDataSource,
  BookingType,
  CarPNRDataMap,
  CommonPNRProperties,
  EntityType,
  TMCName,
  Users,
  type IVehicleDetails,
} from "@core/center-sdk";
import { ApiResponse, Time, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoWrapper } from "@core/mongo";
import { Expect } from "@core/test-utils";
import { SpotnanaPnrHandler } from "@core/tmcs";

import { BookingMatcher } from "../BookingMatcher";
import { SpotnanaBookingSource } from "../bookingSource/SpotnanaBookingSource";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";
import { carPnr, hotelPnr } from "./mocks";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";
import { TMCTripDetailsSyncClient, userCard } from "./utils";

type LocalTestContext = {
  mongo: MongoBooking;
  mongoSource: MongoBookingSource;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Spotnana Trip Details", function () {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.mongo = new MongoBooking(context.ctx);
    context.mongoSource = new MongoBookingSource(context.ctx);

    return runAfter;
  });

  it("TRAV-1176 should process Spotnana tripDetails sync", async ({
    expect,
    api,
    ctx,
    mongo,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();

    const mockIdentifySpenderCard = vi.spyOn(BookingMatcher, "identifySpenderCard");

    // Loop twice to exercise interactions between different bookings
    const numALoops = 2;
    for (let loopA = 1; loopA <= numALoops; loopA++) {
      const cardID = fake.cid.ID();
      const userID = fake.cid.ID();
      const spenderUserID = fake.cid.ID();
      // const searchCardsStub = vi.spyOn(Card, 'search');
      mockIdentifySpenderCard.mockReset();
      mockIdentifySpenderCard.mockResolvedValue({
        cardID,
        spenderUserID,
      });

      // Called twice in API.matchSpotnanaBooking, booker/spender first
      const findUserStub = vi
        .spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);

      const trip = fake.travel.spotnana.tripDetailsResponse({ cardLast4: userCard.last4 });

      const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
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

      // Loop twice so we can ensure idempotency and that only one set of booking entries will be created/updated.
      for (let loopB = 1; loopB <= 2; loopB++) {
        const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
        expect(result).to.not.be.null;
        expect(result.batchItemFailures).to.have.lengthOf(0);

        const sourceMatches = await mongoSource.findBookingSources({
          sourceName: BookingDataSource.spotnana,
          spotnana: {
            // (unused for now) tripID: trip.basicTripInfo.tripId,
            // @ts-expect-error TS2532
            pnrID: trip.pnrs[0].pnrId,
          },
          spenderUserID,
          userID,
        });
        expect(
          sourceMatches,
          `should be one bookingSource for loopA=${loopA}, loopB=${loopB}`,
        ).to.have.lengthOf(1);

        const bookingMatches = await mongo.findBookings({
          spenderUserID,
          travelerUserID: userID,
        });
        expect(
          bookingMatches,
          `should be one booking for loopA=${loopA}, loopB=${loopB}`,
        ).to.have.lengthOf(1);
        expect(bookingMatches?.[0]?.isOOP, "isOOP should be false").to.be.false;
        expect(bookingMatches?.[0]?.transaction?.cardID, "cardID should match").to.equal(cardID);
        expect(bookingMatches?.[0]?.transaction?.cardLast4, "cardLast4 should match").to.equal(
          userCard.last4,
        );
      }

      findUserStub.mockRestore();
    }

    const sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
    });
    expect(
      sourceMatches,
      `should find ${numALoops} bookingSources after ${numALoops} loops`,
    ).to.have.lengthOf(numALoops);

    const bookingMatches = await mongo.findBookings({ tmcName: TMCName.spotnana });
    expect(
      bookingMatches,
      `should find ${numALoops} bookings after ${numALoops} loops`,
    ).to.have.lengthOf(numALoops);
  });

  it("should make actualTotalAmount searchable", async ({ expect, api, ctx, mongo }) => {
    const externalOrgID = fake.string.uuid();
    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    // Called twice in API.matchSpotnanaBooking, booker/spender first
    vi.spyOn(Users, "findUserByLogin")
      .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
      .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);

    const trip = fake.travel.spotnana.tripDetailsResponse();
    // @ts-expect-error TS2345
    const pnrAmount = SpotnanaPnrHandler.getAllPossibleAmounts(trip.pnrs[0], ctx).amount;
    const actualTotalAmount = pnrAmount * 1.5; // Adjusted to simulate being part of a larger booking
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo: trip.pnrs[0],
      actualTotalAmount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID, // I think/hope this doesn't matter (at least for this test)
      tripID: trip.basicTripInfo.tripId,
    };

    const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
    expect(result).to.not.be.null;
    expect(result.batchItemFailures).to.have.lengthOf(0);

    // Stub MongoWrapper so it doesn't strip off hidden fields like _search
    // @ts-expect-error TS2345
    vi.spyOn(MongoWrapper, "excludeProtectedFields").mockImplementation((options) => options);

    const bookingMatches = await mongo.findBookings({
      spenderUserID,
      travelerUserID: userID,
    });
    expect(bookingMatches, "should be one booking").to.have.lengthOf(1);
    expect(
      bookingMatches[0]?.transaction?.amount,
      "should have correct single-PNR transaction amount",
    ).to.equal(pnrAmount);
    expect(bookingMatches[0]?._search?.otherAmounts, "_search should contain both amounts")
      .to.have.lengthOf(2)
      .and.have.members([actualTotalAmount, pnrAmount]);
  });

  it("should be able to process sync of hotel PNR", async ({ expect, api, ctx }) => {
    const externalOrgID = fake.string.uuid();

    const matchStub = vi.spyOn(BookingMatcher, "matchSpotnanaBooking");
    // matchStub.callThrough();
    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    // Called twice in API.matchSpotnanaBooking, booker/spender first
    vi.spyOn(Users, "findUserByLogin")
      .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
      .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);

    const trip = fake.travel.spotnana.tripDetailsResponse();
    const pnrInfo = hotelPnr();
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      // TODO: add hotel to faker https://centerid.atlassian.net/browse/TRAV-1334
      pnrInfo,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID,
      tripID: trip.basicTripInfo.tripId,
    };
    const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
    expect(matchStub).toHaveBeenCalledOnce();
    expect(result.batchItemFailures).to.have.lengthOf(0);
  });

  it("should not create new hotel source if prnId and traveler match...", async ({
    expect,
    api,
    ctx,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();
    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    // Loop twice to exercise interactions between different bookings
    const numALoops = 2;
    for (let loopA = 1; loopA <= numALoops; loopA++) {
      // Called twice in API.matchSpotnanaBooking, booker/spender first
      vi.spyOn(Users, "findUserByLogin")
        .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
        .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);
      const pnrInfo = hotelPnr();

      const trip = fake.travel.spotnana.tripDetailsResponse();
      const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: ctx.user.orgID,
        pnrInfo,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount,
        lastSyncDateTime: Time.now(),
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID, // I think/hope this doesn't matter (at least for this test)
        tripID: trip.basicTripInfo.tripId,
      };

      const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
      expect(result).to.not.be.null;
      expect(result.batchItemFailures).to.have.lengthOf(0);

      const sourceMatches = await mongoSource.findBookingSources({
        sourceName: BookingDataSource.spotnana,
        spotnana: {
          // (unused for now) tripID: trip.basicTripInfo.tripId,
          pnrID: pnrInfo.pnrId,
        },
        spenderUserID,
        userID,
      });
      expect(sourceMatches, "should be one bookingSource").to.have.lengthOf(1);
    }
  });

  /**
   * Airfare bookings pre-ticket purchase shouldn't create bookings
   */
  it("should NOT create a new air source if no ticket number", async ({
    expect,
    api,
    ctx,
    mongo,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();

    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    vi.spyOn(Users, "findUserByLogin")
      .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
      .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);
    vi.spyOn(SpotnanaPnrHandler, "getTraveler").mockResolvedValueOnce({
      ID: userID,
    } as unknown as IUser);

    const trip = fake.travel.spotnana.tripDetailsResponse();
    const pnr = fake.spotnana.createFakeSpotnanaAirPNR({});
    // @ts-expect-error TS18048
    const { ticketInfos } = pnr.pnrDetails.airPnr;
    // @ts-expect-error TS18048
    pnr.pnrDetails.airPnr.ticketInfos = [];
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo: pnr,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID, // I think/hope this doesn't matter (at least for this test)
      tripID: trip.basicTripInfo.tripId,
    };
    Expect.exists(tripDetailsSyncMsg.pnrInfo);

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    let sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "airPnr without ticket info should not trigger booking").to.have.lengthOf(
      0,
    );

    let bookingMatches = await mongo.findBookings({
      spenderUserID,
    });

    expect(bookingMatches).to.have.lengthOf(0);
    // do trip that DOES create booking for control
    // @ts-expect-error TS18048
    pnr.pnrDetails.airPnr.ticketInfos = ticketInfos;
    tripDetailsSyncMsg.pnrInfo = pnr;

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "should create a booking source").to.have.lengthOf(1);

    bookingMatches = await mongo.findBookings({
      spenderUserID,
    });

    expect(bookingMatches, "should create a booking").to.have.lengthOf(1);
  });

  /**
   * Spotnana sourced airfare bookings should take ticket number into considering their identity
   */
  it("should match existing air source if pnrId, traveler and ticket number match", async ({
    expect,
    ctx,
    api,
    mongo,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();
    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    vi.spyOn(Users, "findUserByLogin").mockResolvedValue({
      ID: spenderUserID,
      orgID: ctx.user.orgID,
    } as unknown as IUser);
    vi.spyOn(SpotnanaPnrHandler, "getTraveler").mockResolvedValue({
      ID: userID,
      orgID: ctx.user.orgID,
    } as unknown as IUser);
    const trip = fake.travel.spotnana.tripDetailsResponse();
    const pnr = fake.spotnana.createFakeSpotnanaAirPNR({});

    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo: pnr,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID, // I think/hope this doesn't matter (at least for this test)
      tripID: trip.basicTripInfo.tripId,
    };

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    let sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        // @ts-expect-error TS18048
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "create a booking source").to.have.lengthOf(1);

    let bookingMatches = await mongo.findBookings({
      spenderUserID,
    });

    expect(bookingMatches, "create a booking").to.have.lengthOf(1);

    tripDetailsSyncMsg.pnrInfo = pnr;

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "should not create a new booking source").to.have.lengthOf(1);

    bookingMatches = await mongo.findBookings({
      spenderUserID,
    });

    expect(bookingMatches, "should not create a new booking").to.have.lengthOf(1);

    // change the ticket number
    const firstTicketNumber = pnr.pnrDetails.airPnr?.ticketInfos?.[0]?.ticketNumber;
    const secondTickNumber = "faketicket";
    expect(secondTickNumber).to.not.equal(firstTicketNumber);

    // @ts-expect-error TS18048
    pnr.pnrDetails.airPnr.ticketInfos[0].ticketNumber = secondTickNumber;

    tripDetailsSyncMsg.pnrInfo = pnr;
    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    // assert new source and new booking
    sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "should have booking source per ticketnumber").to.have.lengthOf(2);

    bookingMatches = await mongo.findBookings({
      spenderUserID,
    });

    expect(bookingMatches, "should have multiple bookings").to.have.lengthOf(2);
    const [b1, b2] = bookingMatches;

    // @ts-expect-error TS18048
    expect(b1.type).to.equal(BookingType.airfare);
    // @ts-expect-error TS18048
    expect(b2.type).to.equal(BookingType.airfare);

    // @ts-expect-error TS18048
    expect(b1.airfare?.[0]?.ticketNumber).to.exist;
    // @ts-expect-error TS18048
    expect(b2.airfare?.[0]?.ticketNumber).to.exist;
    // @ts-expect-error TS18048
    expect(b1.airfare[0].ticketNumber).to.not.equal(b2.airfare[0].ticketNumber);
  });

  // Some additional generic coverage
  it("should skip matching if unsupported type", async ({ expect, api, ctx }) => {
    const externalOrgID = fake.string.uuid();

    const findUserStub = vi.spyOn(Users, "findUserByLogin");
    vi.spyOn(BookingMatcher, "matchSpotnanaBooking"); // .callThrough();
    const getBookingTypeStub = vi
      .spyOn(SpotnanaBookingSource, "getBookingType")
      .mockReturnValue(BookingType.unknown);
    const responseStub = vi.spyOn(ApiResponse, "noContent"); //.callThrough();
    // TODO: add hotel to faker https://centerid.atlassian.net/browse/TRAV-1334
    const pnrInfo = hotelPnr();

    const trip = fake.travel.spotnana.tripDetailsResponse();
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID,
      tripID: trip.basicTripInfo.tripId,
    };
    const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
    // expect(matchStub).toHaveBeenCalledOnce()
    expect(getBookingTypeStub).toHaveBeenCalledOnce();
    expect(responseStub).toHaveBeenCalledTimes(2);
    expect(findUserStub).not.toHaveBeenCalled();
    expect(result.batchItemFailures).to.have.lengthOf(0);
  });

  it("should fast fail matching if no pnrId with a 404", async ({ expect, api, ctx }) => {
    const externalOrgID = fake.string.uuid();

    const findUserStub = vi.spyOn(Users, "findUserByLogin");
    const matchStub = vi.spyOn(BookingMatcher, "matchSpotnanaBooking"); //.callThrough();
    const notFoundStub = vi.spyOn(ApiResponse, "notFound"); //.callThrough();

    // TODO: add hotel to faker https://centerid.atlassian.net/browse/TRAV-1334
    const pnrInfo = hotelPnr();
    // @ts-expect-error TS2322
    pnrInfo.pnrId = null;

    const trip = fake.travel.spotnana.tripDetailsResponse();
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID,
      tripID: trip.basicTripInfo.tripId,
    };
    const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
    expect(matchStub).toHaveBeenCalledOnce();
    expect(findUserStub).not.toHaveBeenCalled();
    expect(notFoundStub).toHaveBeenCalledOnce();
    expect(result.batchItemFailures).to.have.lengthOf(0);
  });

  it("should skip processing if pnr does not have known type", async ({ expect, api, ctx }) => {
    const externalOrgID = fake.string.uuid();

    const findUserStub = vi.spyOn(Users, "findUserByLogin");
    vi.spyOn(BookingMatcher, "matchSpotnanaBooking"); //.callThrough();
    const responseStub = vi.spyOn(ApiResponse, "noContent"); //.callThrough();

    // TODO: add hotel to faker https://centerid.atlassian.net/browse/TRAV-1334
    const pnrInfo = hotelPnr();
    // clear known type, alternatively we could vi.spyOn API.matchSpotnanaBooking to return invalid
    // @ts-expect-error TS2322
    pnrInfo.pnrDetails.hotelPnr = null;

    const trip = fake.travel.spotnana.tripDetailsResponse();
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID,
      tripID: trip.basicTripInfo.tripId,
    };
    const result = await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);
    expect(findUserStub).not.toHaveBeenCalled();
    expect(responseStub).toHaveBeenCalledTimes(2);
    expect(result.batchItemFailures).to.have.lengthOf(0);
  });

  it("should process Spotnana carPnr bookings", async ({
    expect,
    api,
    ctx,
    mongo,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();

    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    vi.spyOn(Users, "findUserByLogin")
      .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
      .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);
    vi.spyOn(SpotnanaPnrHandler, "getTraveler").mockResolvedValueOnce({
      ID: userID,
    } as unknown as IUser);

    const trip = fake.travel.spotnana.tripDetailsResponse({ type: "car" });
    const pnr = fake.spotnana.createFakeSpotnanaCarPNR({});
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo: pnr,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID, // I think/hope this doesn't matter (at least for this test)
      tripID: trip.basicTripInfo.tripId,
    };
    Expect.exists(tripDetailsSyncMsg.pnrInfo);

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    const sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });
    expect(sourceMatches, "should find 1 source").to.have.lengthOf(1);

    const bookingMatches = await mongo.findBookings({
      spenderUserID,
    });
    expect(bookingMatches, "should find 1 booking").to.have.lengthOf(1);
    expect(bookingMatches?.[0]?.type).to.equal("vehicleRental");
    expect(bookingMatches?.[0]?.vehicleRental).to.have.lengthOf(1);
    const [normalizedPnr] = bookingMatches[0]!.vehicleRental as unknown as IVehicleDetails[];
    const pnrTestData = tripDetailsSyncMsg.pnrInfo;
    expect(normalizedPnr?.rentalAgreementNumber).to.equal(
      _.get(pnrTestData, CarPNRDataMap.rentalAgreementNumber),
    );
    expect(normalizedPnr?.checkoutDate).to.equal(
      _.get(pnrTestData, CarPNRDataMap.checkoutDate)?.slice(0, 10),
    );
    expect(normalizedPnr?.returnDate).to.equal(
      _.get(pnrTestData, CarPNRDataMap.returnDate)?.slice(0, 10),
    );
    expect(normalizedPnr?.rentalLocationCity).to.equal(
      _.get(pnrTestData, CarPNRDataMap.rentalLocationCity),
    );
    expect(normalizedPnr?.rentalLocationState).to.equal(
      _.get(pnrTestData, CarPNRDataMap.rentalLocationState),
    );
    expect(normalizedPnr?.rentalLocationCountry).to.equal(
      _.get(pnrTestData, CarPNRDataMap.rentalLocationCountry),
    );
    expect(normalizedPnr?.returnCity).to.equal(_.get(pnrTestData, CarPNRDataMap.returnCity));
    expect(normalizedPnr?.renterName).to.equal(
      `${_.get(pnrTestData, CommonPNRProperties.renterFirstName)} ${_.get(
        pnrTestData,
        CommonPNRProperties.renterLastName,
      )}`,
    );
    // This gets recalculated at BookingProjector.normalize(), but Spotnana does not have data for rentalClassID
    expect(normalizedPnr?.rentalClassName).to.equal(
      _.get(pnrTestData, CarPNRDataMap.rentalClassName),
    );
  });

  it("should match Spotnana carPnr bookings based on rentalAgreementNumber", async ({
    expect,
    api,
    ctx,
    mongo,
    mongoSource,
  }) => {
    const externalOrgID = fake.string.uuid();

    const userID = fake.cid.ID();
    const spenderUserID = fake.cid.ID();

    vi.spyOn(BookingMatcher, "identifySpenderCard").mockResolvedValue({
      cardID: fake.cid.ID(),
      spenderUserID,
    });

    vi.spyOn(Users, "findUserByLogin")
      .mockResolvedValueOnce({ ID: spenderUserID, orgID: ctx.user.orgID } as unknown as IUser)
      .mockResolvedValueOnce({ ID: userID, orgID: ctx.user.orgID } as unknown as IUser);

    // create Level2Data first
    const trip = fake.travel.spotnana.tripDetailsResponse({ type: "car" });
    const pnr = fake.spotnana.createFakeSpotnanaCarPNR({});
    const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
      orgID: ctx.user.orgID,
      pnrInfo: pnr,
      actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
      lastSyncDateTime: Time.now(),
      tmcName: TMCName.spotnana,
      entityType: EntityType.trips,
      externalOrgID, // I think/hope this doesn't matter (at least for this test)
      tripID: trip.basicTripInfo.tripId,
    };

    await TMCTripDetailsSyncClient.sendToLambda(api, tripDetailsSyncMsg);

    const sourceMatches = await mongoSource.findBookingSources({
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        // (unused for now) tripID: trip.basicTripInfo.tripId,
        // @ts-expect-error TS18048
        pnrID: tripDetailsSyncMsg.pnrInfo.pnrId,
      },
      spenderUserID,
    });

    expect(sourceMatches, "should find 1 source").to.have.lengthOf(1);

    const bookingMatches = await mongo.findBookings({
      spenderUserID,
    });
    expect(bookingMatches, "should find 1 booking").to.have.lengthOf(1);
    expect(bookingMatches[0]?.type).to.equal("vehicleRental");
    expect(bookingMatches[0]?.vehicleRental).to.have.lengthOf(1);
  });

  describe("Payment Data", () => {
    it("should get the card last4 digits", ({ expect }) => {
      let last4 = SpotnanaPnrHandler.getCardLast4(carPnr());
      let paymentCard = _.get(carPnr(), "paymentInfos[0].card.number");
      expect(last4[0]).to.be.equal(paymentCard.slice(-4));

      const newCarPnr = carPnr();
      newCarPnr.paymentInfos = [];
      last4 = SpotnanaPnrHandler.getCardLast4(newCarPnr);
      paymentCard = _.get(newCarPnr, "paymentInfos[0].card.number");
      expect(last4[0]).to.be.equal(undefined);
    });
  });
});
