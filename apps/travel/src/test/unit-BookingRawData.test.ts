import * as _ from "lodash";
import { describe, type ExpectStatic } from "vitest";

import {
  AirlineServiceClassMapper,
  BookingDataSource,
  BookingType,
  EntityType,
  RentalRateIndicator,
  TMCName,
  TravelDataUtils,
  type IExpenseSummary,
} from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";
import { SpotnanaPnrHandler, type DateTimeLocalWithZone, type PostalAddress } from "@core/tmcs";

import { Booking } from "../Booking";
import { BookingProjector } from "../BookingProjector";
import {
  AmadeusBookingSource,
  BookingSource,
  Level2BookingSource,
  type IBookingSource,
  type IProjectBooking,
} from "../bookingSource";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";
import { basicAirfareLevel2Data, basicAmadeus, hotelPnr } from "./mocks";
import { beforeEach, it, setup } from "./setup-unit-tests";

const spotnanaTripDetails = fake.travel.spotnana.tripDetailsResponse({});

// This is test data with all types of level2 travel data, so we can test
// data normalization.  An expense wouldn't normally contain more than one
// type of data, but that won't matter for these tests. These also contain
// malformed values to test normalization.
const travelLevel2Data: IExpenseSummary = {
  ID: fake.cid.ID(),
  userID: fake.cid.ID(),
  cardToken: "222U24J3X7",
  last4: "9856",
  controlNumber: 1234,
  idMatchNumber: "04C7HR8Y7Z",
  internalTransactionNumber: "T1234",
  approvalCode: 124846,
  transactionDateTime: "2019-12-03 09:20:45",
  postedDateTime: "2019-12-03 09:20:45",
  type: "Debit",
  product: [],
  level2Data: {
    airfare: _.cloneDeep(basicAirfareLevel2Data.level2Data.airfare),
    hotel: [
      {
        arrivalDate: "20211025",
        customerServiceNumber: "(304) 842-5200",
        departureDate: "2021-10-25",
        folioName: "M30635",
        propertyPhoneNumber: "304.842.5200",
      },
    ],
    rental: [
      {
        checkoutDate: "20211001",
        customerServiceNumber: "708.771.4004",
        rentalAgreementNumber: "2L01Z6",
        rentalClassID: "EC",
        rentalLocationCity: "BROOKFIELD",
        rentalLocationCountry: "USA",
        rentalLocationID: "18632",
        rentalLocationState: "IL",
        rentalRate: 4335,
        rentalRateIndicator: RentalRateIndicator.Daily,
        renterName: "JOE SMITH",
        returnCity: "BROOKFIELD",
        returnCountry: "USA",
        returnDate: "20211101",
        returnLocationID: "18632",
        returnState: "IL",
      },
    ],
    // rail: {
    // 	[
    //  We don't currently have any instances of rail data to use as a real example.
    //  Please add something here as soon as we do.
    // 	]
    // },
  },
};

// eslint-disable-next-line max-params
async function bootstrapProjectedBooking(
  ctx: IContext,
  level2Data: IExpenseSummary,
  extraSources: IProjectBooking[] = [],
  expect: ExpectStatic,
): Promise<Booking> {
  const bookingType = await Level2BookingSource.getBookingType({ ctx, expenseSummary: level2Data });
  Expect.exists(bookingType);

  const sourcesToProject: IProjectBooking[] = [];

  let level2Source = Level2BookingSource.create({
    type: bookingType,
    orgID: level2Data.orgID!,
    expenseID: level2Data.ID,
    spenderUserID: level2Data.userID,
    userID: undefined,
  });
  level2Source = await level2Source.mergeLevel2Data({ ctx, expenseSummary: level2Data });
  expect(level2Source).to.exist;
  sourcesToProject.push(level2Source);
  const booking = Booking.createFromSource(level2Source);

  expect(level2Source.spenderUserID).to.equal(level2Data.userID);
  expect(booking.spenderUserID).to.equal(level2Source.spenderUserID);

  for (const extraSource of extraSources) {
    booking.sourceIDs.push({
      sourceID: { ID: extraSource.ID, orgID: extraSource.orgID },
      sourceName: extraSource.sourceName,
      locked: true,
    });
    sourcesToProject.push(extraSource);
  }

  const projected = new BookingProjector(booking, sourcesToProject).project();
  expect(projected).to.exist;
  // @ts-expect-error TS18047
  expect(projected.transaction.hasLevel2, "hasLevel2").to.be.true;
  // @ts-expect-error TS18047
  expect(projected.isOOP, "isOOP should be false for card").to.be.false;
  // @ts-expect-error TS18047
  expect(projected.isCredit, "isCredit should be false").to.be.false;
  expect(booking.tmc.hasTMC, "hasTMC").to.be.false;
  // @ts-expect-error TS18047
  expect(projected.transaction.cardLast4).to.equal(level2Data.last4 ?? null);
  if (_.isNil(level2Data.amountDue)) {
    // @ts-expect-error TS18047
    expect(projected._search.otherAmounts, "otherAmounts should be empty").to.be.empty;
  } else {
    // @ts-expect-error TS18047
    expect(projected.transaction.amount, "level2 amountDue is projected").to.equal(
      level2Data.amountDue,
    );
    // @ts-expect-error TS18047
    expect(projected._search.otherAmounts, "should contain otherAmounts").to.contain(
      level2Data.amountDue,
    );
  }

  // @ts-expect-error TS2322
  return projected;
}

describe("Bookings and Sources", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context);

    return runAfter;
  });

  describe("Booking", () => {
    it("should have a create method", ({ expect }) => {
      expect(Booking.create).to.exist;
      expect(Booking.create).to.be.a("function");
    });
  });

  describe("BookingProjector", () => {
    it("normalize should not fail with empty airfare", ({ expect, ctx }) => {
      const booking = Booking.create({ type: BookingType.airfare, orgID: ctx.user.orgID });
      const projected = new BookingProjector(booking, [
        new Level2BookingSource({} as unknown as IBookingSource),
      ]).project();
      expect(projected).to.not.be.null;
    });
    it("normalize should not fail with empty hotel", ({ expect, ctx }) => {
      const booking = Booking.create({ type: BookingType.hotel, orgID: ctx.user.orgID });
      const projected = new BookingProjector(booking, [
        new Level2BookingSource({} as unknown as IBookingSource),
      ]).project();
      expect(projected).to.not.be.null;
    });
    it("normalize should not fail with empty rail", ({ expect, ctx }) => {
      const booking = Booking.create({ type: BookingType.rail, orgID: ctx.user.orgID });
      const projected = new BookingProjector(booking, [
        new Level2BookingSource({} as unknown as IBookingSource),
      ]).project();
      expect(projected).to.not.be.null;
    });
    it("normalize should not fail with empty airfare", ({ expect, ctx }) => {
      const booking = Booking.create({ type: BookingType.vehicleRental, orgID: ctx.user.orgID });
      const projected = new BookingProjector(booking, [
        new Level2BookingSource({} as unknown as IBookingSource),
      ]).project();
      expect(projected).to.not.be.null;
    });
  });

  describe("Level2BookingSource", () => {
    it("should have a create method", ({ expect }) => {
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(Level2BookingSource.create).to.exist;
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(Level2BookingSource.create).to.be.a("function");
    });

    it("should normalize level2Data", ({ expect }) => {
      const normalized = Level2BookingSource.normalizeLevel2Data(travelLevel2Data);

      // DateTime values should be normalized from ComData's Chicago timezone
      expect(normalized.postedDateTime).to.be.equal("2019-12-03T15:20:45.000Z");
      expect(normalized.transactionDateTime).to.be.equal("2019-12-03T15:20:45.000Z");

      // Formatted properly
      // @ts-expect-error TS18048
      expect(normalized.level2Data.airfare[0].issueDate).to.be.equal("2021-01-20");
      expect(
        // @ts-expect-error TS18048
        normalized.level2Data.airfare[0].flightLegs[0].arrivalTime,
        "normalized arrivalTime",
      ).to.be.equal("12:00");
      expect(
        // @ts-expect-error TS18048
        normalized.level2Data.airfare[0].flightLegs[0].departureTime,
        "normalized depatureTime",
      ).to.be.equal("23:00");

      // Malformed values converted to undefined
      expect(normalized.level2Data.airfare?.[0]?.flightLegs?.[1]?.arrivalTime).to.be.undefined;
      expect(normalized.level2Data.airfare?.[0]?.flightLegs?.[1]?.departureTime).to.be.undefined;
      expect(normalized.level2Data.airfare?.[0]?.flightLegs?.[1]?.travelDate).to.be.undefined;

      expect(normalized.level2Data.hotel?.[0]?.arrivalDate).to.be.equal("2021-10-25");
      expect(normalized.level2Data.hotel?.[0]?.departureDate).to.be.equal("2021-10-25");
      expect(normalized.level2Data.hotel?.[0]?.propertyPhoneNumber).to.be.equal("3048425200");
      expect(normalized.level2Data.hotel?.[0]?.customerServiceNumber).to.be.equal("3048425200");

      expect(normalized.level2Data.rental?.[0]?.checkoutDate).to.be.equal("2021-10-01");
      expect(normalized.level2Data.rental?.[0]?.returnDate).to.be.equal("2021-11-01");
      expect(normalized.level2Data.rental?.[0]?.customerServiceNumber).to.be.equal("7087714004");
    });

    it("should project level2Data card data", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(travelLevel2Data);
      const bookingType = await Level2BookingSource.getBookingType({
        ctx,
        expenseSummary: level2Data,
      });
      Expect.exists(bookingType);
      let level2Source = Level2BookingSource.create({
        type: bookingType,
        orgID: level2Data.orgID!,
        expenseID: level2Data.ID,
        spenderUserID: level2Data.userID,
        userID: undefined,
      });
      level2Source = await level2Source.mergeLevel2Data({ ctx, expenseSummary: level2Data });
      const projected = level2Source.project(fake.cid.ID());

      expect(projected?.transaction?.cardLast4, "cardLast4").to.equal(level2Data.last4);
      expect(projected?.isOOP, "isOOP").to.be.false;
      expect(projected?.isCredit, "isCredit should be false").to.be.false;
    });

    it("should project level2Data card data with negative amount as isCredit==true", async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(travelLevel2Data);
      level2Data.amountDue = -1000;
      const bookingType = await Level2BookingSource.getBookingType({
        ctx,
        expenseSummary: level2Data,
      });
      Expect.exists(bookingType);
      let level2Source = Level2BookingSource.create({
        type: bookingType,
        orgID: level2Data.orgID!,
        expenseID: level2Data.ID,
        spenderUserID: level2Data.userID,
        userID: undefined,
      });
      level2Source = await level2Source.mergeLevel2Data({ ctx, expenseSummary: level2Data });
      const projected = level2Source.project(fake.cid.ID());

      expect(projected?.transaction?.cardLast4, "cardLast4").to.equal(level2Data.last4);
      expect(projected?.isOOP, "isOOP").to.be.false;
      expect(projected?.isCredit, "isCredit should be true").to.be.true;
    });

    it("should be able to extract spotnana vendor confirmation numbers", ({ expect }) => {
      const tests = [
        ["SPOTNANA*9035802177690", "9035802177690"],
        ["SPOTNANA*9135510191608", "9135510191608"],
        // trim
        ["SPOTNANA*9135510191608    ", "9135510191608"],
        // SPTHOTEL* 
        ["SPTHOTEL*9070416285615", "9070416285615"],
        ["SPTHOTEL*9069373554721", "9069373554721"],
        // NOT valid
        ["GANT*9135510191608", undefined],
        // FEES
        ["SPOTNANA* F 4949289446", undefined],
        ["SPOTNANA* F 7452254789", undefined],
      ];

      for (const test of tests) {
        const [name, expected] = test;
        const extractedName = Level2BookingSource.extractVendorConfirmationNumberFromMerchantName(
          name!,
        );
        expect(extractedName).to.equal(expected);
      }
    });

    it("should project vendor confirmation number if appropriate", async ({ expect, ctx }) => {
      const confirmationNumber = "9035802177690";
      const expense = fake.expenses.expense();
      // @ts-expect-error TS18048
      expense.merchantData.name = ["SPOTNANA", confirmationNumber].join("*");

      const level2Source = Level2BookingSource.create({
        type: BookingType.hotel,
        orgID: "orgID",
        expenseID: "expenseID",
        spenderUserID: "userID",
        userID: undefined,
      });

      await level2Source.mergeExpenseData(ctx, expense);

      const booking = level2Source.project(fake.cid.ID());
      Expect.exists(booking);
      expect(booking.confirmationNumber).to.equal(confirmationNumber);
      expect(booking.tmc.hasTMC).to.be.true;
      expect(booking.tmc.tmcName).to.equal(BookingDataSource.spotnana);
    });

    it("should project vendor confirmation number and Spotnana TMC for SPTHOTEL* merchant (FIR-694)", async ({
      expect,
      ctx,
    }) => {
      const confirmationNumber = "9070416285615";
      const expense = fake.expenses.expense();
      // @ts-expect-error TS18048
      expense.merchantData.name = ["SPTHOTEL", confirmationNumber].join("*");

      const level2Source = Level2BookingSource.create({
        type: BookingType.hotel,
        orgID: "orgID",
        expenseID: "expenseID",
        spenderUserID: "userID",
        userID: undefined,
      });

      await level2Source.mergeExpenseData(ctx, expense);

      const booking = level2Source.project(fake.cid.ID());
      Expect.exists(booking);
      expect(booking.confirmationNumber).to.equal(confirmationNumber);
      expect(booking.tmc.hasTMC).to.be.true;
      expect(booking.tmc.tmcName).to.equal(BookingDataSource.spotnana);
    });
  });

  describe("Project Spotnana Data", () => {
    it("should project isOOP==false when booking has cardID", ({ expect, ctx }) => {
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: _.cloneDeep(spotnanaTripDetails.pnrs[0]),
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(
          // @ts-expect-error TS2345
          spotnanaTripDetails.pnrs[0],
          ctx,
        ).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.airfare,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      spotnanaSource.spotnana.cardID = fake.cid.ID();

      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.isOOP, "isOOP should be false").to.be.false;
    });

    it("should project isOOP==true when booking has no cardID", ({ expect, ctx }) => {
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: _.cloneDeep(spotnanaTripDetails.pnrs[0]),
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(
          // @ts-expect-error TS2345
          spotnanaTripDetails.pnrs[0],
          ctx,
        ).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.airfare,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      // do NOT set a cardID for this test:
      // spotnanaSource.spotnana.cardID = fake.cid.ID();

      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.isOOP, "isOOP should be true").to.be.true;
    });

    it("should project isOOP==null when there are no payments", ({ expect, ctx }) => {
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: _.cloneDeep(spotnanaTripDetails.pnrs[0]),
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(
          // @ts-expect-error TS2345
          spotnanaTripDetails.pnrs[0],
          ctx,
        ).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      // @ts-expect-error TS18048
      data.pnrInfo.paymentInfos = null;
      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.airfare,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
    });

    it("should project airPnr", ({ expect, ctx }) => {
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: _.cloneDeep(spotnanaTripDetails.pnrs[0]),
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(
          // @ts-expect-error TS2345
          spotnanaTripDetails.pnrs[0],
          ctx,
        ).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };
      // @ts-expect-error TS18048
      data.pnrInfo.paymentInfos = null;
      // @ts-expect-error TS18048
      const { airPnr } = data.pnrInfo.pnrDetails;

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.airfare,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.transaction.hasLevel2, "hasLevel2").to.be.false;
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
      expect(booking.tmc.hasTMC, "hasTMC").to.be.true;
      expect(booking.tmc.tmcName).to.equal("spotnana");
      expect(booking.tmc.tripID, "spotnana tripID matches").to.equal(
        spotnanaSource.spotnana.tripID,
      );
      expect(booking.tmc.bookingID, "spotnana bookingID matches").to.equal(
        // @ts-expect-error TS18048
        spotnanaSource.spotnana.pnrInfo.pnrId,
      );
      // @ts-expect-error TS2345
      const cardNumbers = SpotnanaPnrHandler.getCardLast4(source.spotnana.pnrInfo);
      expect(booking.transaction.cardLast4, "spotnana card last4 is projected").to.equal(
        cardNumbers[0],
      );

      // @ts-expect-error TS18048
      expect(booking.airfare[0]).to.exist;
      // @ts-expect-error TS18048
      const [airfareBooking] = booking.airfare;

      // Calculations copied from SpotnanaBookingSource#projectAirfare
      const expectedTotalFare = Math.round(
        // @ts-expect-error TS18048
        (airPnr.totalFareInfo.base.amount +
          // @ts-expect-error TS18048
          airPnr.totalFareInfo.tax.amount +
          // @ts-expect-error TS2532
          spotnanaTripDetails.pnrs[0].serviceFee.fare.base.amount +
          // @ts-expect-error TS2532
          spotnanaTripDetails.pnrs[0].serviceFee.fare.tax.amount) *
          100,
      );
      const expectedTotalTaxes = Math.round(
        // @ts-expect-error TS18048
        (airPnr.totalFareInfo.tax.amount + spotnanaTripDetails.pnrs[0].serviceFee.fare.tax.amount) *
          100,
      );

      expect(airfareBooking.totalFare, "totalFare").to.equal(expectedTotalFare);
      expect(airfareBooking.totalTaxes, "totalTaxes").to.equal(expectedTotalTaxes);
      expect(airfareBooking.issuingCarrierName, "issuingCarrierName").to.equal(
        TravelDataUtils.getAirlineNameByCode(
          // @ts-expect-error TS18048
          airPnr.ticketInfos[0].validatingAirlineCode,
        ),
      );
      expect(airfareBooking.ticketNumber, "ticketNumber").to.equal(
        // @ts-expect-error TS18048
        airPnr.ticketInfos[0].ticketNumber,
      );
      expect(airfareBooking.flightLegs.length, "flightLegs.length").to.equal(
        // @ts-expect-error TS18048
        airPnr.itineraryInfo.legs.length,
      );

      expect(airfareBooking.flightLegs[0].arrivalDate, "flightLegs[0].arrivalDate").to.equal(
        Time.normalizeDate(
          // @ts-expect-error TS18048
          airPnr.itineraryInfo.legs[0].flights[0].flightInfo.arrivalDateTime.iso8601,
        ),
      );
      expect(airfareBooking.flightLegs[0].departureDate, "flightLegs[0].departureDate").to.equal(
        Time.normalizeDate(
          // @ts-expect-error TS18048
          airPnr.itineraryInfo.legs[0].flights[0].flightInfo.departureDateTime.iso8601,
        ),
      );

      expect(airfareBooking.flightLegs[1].arrivalDate, "flightLegs[1].arrivalDate").to.equal(
        Time.normalizeDate(
          // @ts-expect-error TS18048
          airPnr.itineraryInfo.legs[1].flights[0].flightInfo.arrivalDateTime.iso8601,
        ),
      );
      expect(airfareBooking.flightLegs[1].departureDate, "flightLegs[1].departureDate").to.equal(
        Time.normalizeDate(
          // @ts-expect-error TS18048
          airPnr.itineraryInfo.legs[1].flights[0].flightInfo.departureDateTime.iso8601,
        ),
      );
    });

    it("should project hotelPnr data", ({ expect, ctx }) => {
      const pnr = hotelPnr();
      const hotel = pnr.pnrDetails.hotelPnr;
      // @ts-expect-error TS18048
      const { reservationInfo } = hotel;
      const { bookingInfo } = reservationInfo;
      const { checkInDate, checkInTime, checkOutDate, checkOutTime, vendorConfirmationNumber } =
        bookingInfo;
      checkInTime.iso8601 = checkInTime.iso8601 + ":00";
      // @ts-expect-error TS18048
      const { hotelInfo } = hotel;
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: pnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.hotel,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.transaction.hasLevel2, "hasLevel2").to.be.false;
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
      expect(booking.tmc.hasTMC, "hasTMC").to.be.true;
      expect(booking.tmc.tmcName).to.equal("spotnana");
      expect(booking.tmc.tripID, "spotnana tripID matches").to.equal(
        spotnanaSource.spotnana.tripID,
      );
      expect(booking.tmc.bookingID, "spotnana bookingID matches").to.equal(
        // @ts-expect-error TS18048
        spotnanaSource.spotnana.pnrInfo.pnrId,
      );
      // @ts-expect-error TS18048
      const [hotelBooking] = booking.hotel;

      expect(hotelBooking).to.exist;
      expect(hotelBooking.arrivalDate).to.equal(Time.normalizeDate(checkInDate.iso8601));
      expect(hotelBooking.departureDate).to.equal(Time.normalizeDate(checkOutDate.iso8601));
      expect(hotelBooking.checkInDate).to.equal(hotelBooking.arrivalDate);
      expect(hotelBooking.checkOutDate).to.equal(hotelBooking.departureDate);
      expect(hotelBooking.checkInTime).to.equal(Time.normalizeTime(checkInTime.iso8601, false));
      expect(hotelBooking.checkOutTime).to.equal(Time.normalizeTime(checkOutTime.iso8601, false));
      expect(hotelBooking.merchantName).to.equal(hotelInfo.name);
      expect(hotelBooking.folioName).to.equal(vendorConfirmationNumber);
      expect(hotelBooking.propertyPhoneNumber).to.equal(hotelInfo.phone[0]);
      // NOTE: customerServiceNumber may change
      expect(hotelBooking.customerServiceNumber).equal(hotelInfo.phone[0]);
    });

    it("should be able to handle null dates in hotelPnr", ({ expect, ctx }) => {
      const pnr = hotelPnr();
      const hotel = pnr.pnrDetails.hotelPnr;
      // @ts-expect-error TS18048
      const { reservationInfo } = hotel;
      const { bookingInfo } = reservationInfo;
      bookingInfo.checkInDate = {} as DateTimeLocalWithZone;
      bookingInfo.checkOutDate = {} as DateTimeLocalWithZone;
      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: pnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.hotel,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.transaction.hasLevel2, "hasLevel2").to.be.false;
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
      expect(booking.tmc.hasTMC, "hasTMC").to.be.true;
      expect(booking.tmc.tmcName).to.equal("spotnana");
      expect(booking.tmc.tripID, "spotnana tripID matches").to.equal(
        spotnanaSource.spotnana.tripID,
      );
      expect(booking.tmc.bookingID, "spotnana bookingID matches").to.equal(
        spotnanaSource?.spotnana?.pnrInfo?.pnrId,
      );

      const [hotelBooking] = booking.hotel!;
      expect(hotelBooking).to.exist;
      expect(hotelBooking!.arrivalDate).to.be.undefined;
      expect(hotelBooking!.checkInDate).to.be.undefined;
      expect(hotelBooking!.checkOutDate).to.be.undefined;
      expect(hotelBooking!.departureDate).to.be.undefined;
    });

    it("should project address in hotelPnr", ({ expect, ctx }) => {
      const pnr = hotelPnr();
      const hotel = pnr.pnrDetails.hotelPnr!;
      const { hotelInfo } = hotel!;
      const { address } = hotelInfo!;
      const [address1, address2, address3] = address.addressLines || [];
      const addr = {
        address1,
        address2,
        address3,
        city: address?.locality,
        state: address?.administrativeArea,
        postalCode: address?.postalCode,
        country: address?.regionCode,
      };

      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: pnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.hotel,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.transaction.hasLevel2, "hasLevel2").to.be.false;
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
      expect(booking.tmc.hasTMC, "hasTMC").to.be.true;
      expect(booking.tmc.tmcName).to.equal("spotnana");
      expect(booking.tmc.tripID, "spotnana tripID matches").to.equal(
        spotnanaSource.spotnana.tripID,
      );
      expect(booking.tmc.bookingID, "spotnana bookingID matches").to.equal(
        spotnanaSource.spotnana.pnrInfo?.pnrId,
      );
      const [hotelBooking] = booking.hotel!;
      expect(hotelBooking).to.exist;
      expect(hotelBooking!.address).to.deep.equal(addr);
    });

    it("should not throw if missing parts address in hotelPnr", ({ expect, ctx }) => {
      const pnr = hotelPnr();
      const hotel = pnr.pnrDetails.hotelPnr!;
      const { hotelInfo, reservationInfo } = hotel;
      const { vendorConfirmationNumber } = reservationInfo.bookingInfo!;
      hotelInfo.address = {} as PostalAddress;
      const { address } = hotelInfo;
      const [address1, address2, address3] = address.addressLines || [];
      const addr = {
        address1,
        address2,
        address3,
        city: address?.locality,
        state: address?.administrativeArea,
        postalCode: address?.postalCode,
        country: address?.regionCode,
      };

      const data: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: "testOrgID",
        pnrInfo: pnr,
        actualTotalAmount: SpotnanaPnrHandler.getAllPossibleAmounts(pnr, ctx).amount,
        lastSyncDateTime: "2019-12-03T15:20:45.000Z",
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: "externalOrgID",
        tripID: "someTripID",
      };

      const source = {
        ID: fake.cid.ID(),
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.spotnana,
        spotnana: data,
        type: BookingType.hotel,
      };

      const spotnanaSource = BookingSource.asSpotnanaBookingSource(source);
      const booking = spotnanaSource.project("testID");
      Expect.exists(booking);
      expect(booking.transaction.hasLevel2, "hasLevel2").to.be.false;
      expect(booking.isOOP, "isOOP should be null").to.not.exist; // no last4/cardID on this test data
      expect(booking.isCredit, "isCredit should be false").to.be.false;
      expect(booking.tmc.hasTMC, "hasTMC").to.be.true;
      expect(booking.tmc.tmcName).to.equal("spotnana");
      expect(booking.tmc.tripID, "spotnana tripID matches").to.equal(
        spotnanaSource.spotnana.tripID,
      );
      expect(booking.tmc.bookingID, "spotnana bookingID matches").to.equal(
        spotnanaSource.spotnana.pnrInfo?.pnrId,
      );
      const [hotelBooking] = booking.hotel!;
      expect(hotelBooking).to.exist;
      expect(hotelBooking!.address).to.deep.equal(addr);
      expect(booking.confirmationNumber).to.equal(vendorConfirmationNumber);
    });
  });

  describe("Project Data", () => {
    Expect.exists(basicAirfareLevel2Data.level2Data.airfare?.[0]?.issuingCarrier);
    const aaName = TravelDataUtils.getAirlineNameByCode(
      basicAirfareLevel2Data.level2Data.airfare[0].issuingCarrier,
    );
    Expect.exists(basicAirfareLevel2Data.level2Data.airfare[0].flightLegs?.[0]?.serviceClassCode);
    const serviceName = AirlineServiceClassMapper.getCabinClassName(
      basicAirfareLevel2Data.level2Data.airfare[0].flightLegs[0].serviceClassCode,
    );
    const name268 = TravelDataUtils.getAirlineNameByCode("268");

    it("should be able to project basic airfare extras; airline names", async ({ expect, ctx }) => {
      const projected = await bootstrapProjectedBooking(ctx, basicAirfareLevel2Data, [], expect);
      expect(projected.airfare?.[0]?.issuingCarrierName).to.be.equal(aaName);
      expect(projected.airfare?.[0]?.flightLegs?.[0]?.airlineName).to.be.equal(aaName);
      expect(projected.airfare?.[0]?.flightLegs?.[0]?.departureDate).to.be.equal(
        // @ts-expect-error TS18048
        basicAirfareLevel2Data.level2Data.airfare[0].flightLegs[0].travelDate,
        "travelDate is transposed to departureDate",
      );
    });

    it("should be able to project airline names when accountCode is used", async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].issuingCarrier = "268";
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].issuingCarrierName).to.be.equal(name268);
    });

    it("should be able to project airline names when valid carrierCode has 00 prefix", async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].issuingCarrier = "00AA";
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].issuingCarrierName).to.be.equal(aaName);
    });

    it('should be able to project "Unknown" airline name for invalid carrierCode', async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].issuingCarrier = "XX";
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].issuingCarrierName).to.be.equal("Unknown");
    });

    it('should be able to project "N/A" airline name for undefined carrierCode', async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      delete level2Data.level2Data.airfare[0].issuingCarrier;
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].issuingCarrierName).to.be.equal("N/A");
    });

    it("should be able to project 13-digit airfare ticket number for ticket number with check digit", async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      const ticketNumber = "12345678901234";
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].ticketNumber = ticketNumber;
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].ticketNumber).to.be.equal(ticketNumber.slice(0, -1));
    });

    it("should be able to project alphanumeric airfare ticket number without altering it", async ({
      expect,
      ctx,
    }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      const ticketNumber = "1234A67890123S";
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].ticketNumber = ticketNumber;
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.airfare[0].ticketNumber).to.be.equal(ticketNumber);
    });

    it("airfare without flight legs should be projected as misc", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      delete level2Data.level2Data.airfare[0].flightLegs;
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      expect(projected?.airfare).to.not.exist;
      expect(projected?.type).to.equal(BookingType.misc);
    });

    it("booking with no valid flightLegs should be valid projection", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].flightLegs = [
        {
          travelDate: "2022-01-30",
          fare: 0,
          fee: 0,
        },
      ];
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      expect(projected?.airfare?.length).to.be.greaterThan(0);
      expect(projected?.airfare?.[0]?.flightLegs).to.have.lengthOf(0);
    });

    it("should filter out invalid flightLegs", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      const numValidFlightLegs = level2Data.level2Data.airfare[0].flightLegs.length;
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].flightLegs.push({
        travelDate: "2022-01-30",
        fare: 0,
        fee: 0,
      });
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      expect(projected).to.exist;
      // @ts-expect-error TS18048
      expect(projected.airfare[0].flightLegs.length).to.equal(numValidFlightLegs);
    });

    it("should not throw if missing airport data", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      level2Data.level2Data.airfare[0].flightLegs = [
        {
          travelDate: "2022-01-30",
          fare: 0,
          fee: 0,
        },
      ];
      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      expect(projected).to.exist;
      expect(projected?.airfare?.length).to.be.greaterThan(0);
      expect(projected?.airfare?.[0]?.flightLegs).to.have.lengthOf(0);
    });

    it("should be able to project service class names", async ({ expect, ctx }) => {
      const projected = await bootstrapProjectedBooking(ctx, basicAirfareLevel2Data, [], expect);
      expect(projected.airfare?.[0]?.flightLegs?.[0]?.serviceClassName).to.be.equal(serviceName);
    });

    it("should project a startDate and endDate for level2 even if no arrival/depature times", async ({
      expect,
      ctx,
    }) => {
      const clone = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      clone.level2Data.airfare[0].flightLegs = [clone.level2Data.airfare[0].flightLegs[0]];
      // @ts-expect-error TS18048
      clone.level2Data.airfare[0].flightLegs.forEach((leg) => {
        // @ts-expect-error TS2322
        leg.departureTime = null;
        // @ts-expect-error TS2322
        leg.arrivalTime = null;
      });
      let projected = await bootstrapProjectedBooking(ctx, basicAirfareLevel2Data, [], expect);
      // assert test data hasn't changed
      // @ts-expect-error TS2488
      const [airfare] = basicAirfareLevel2Data.level2Data.airfare;
      expect(airfare.flightLegs).lengthOf(2);
      const [leg1] = airfare.flightLegs;
      expect(leg1.travelDate).to.equal("2021-04-27");
      expect(leg1.departureTime).to.equal("23:00");
      expect(leg1.arrivalTime).to.equal("12:00");

      expect(projected.startDate).not.to.be.null;
      expect(projected.endDate).not.to.be.null;
      projected = await bootstrapProjectedBooking(ctx, clone, [], expect);
      expect(projected.startDate).not.to.be.null;
      expect(projected.endDate).not.to.be.null;
      // @ts-expect-error TS18048
      expect(projected.endDate >= projected.startDate);
    });

    it("should adjust if startDate before endDate", async ({ expect, ctx }) => {
      const clone = _.cloneDeep(basicAirfareLevel2Data);
      // @ts-expect-error TS18048
      clone.level2Data.airfare[0].flightLegs = [clone.level2Data.airfare[0].flightLegs[0]];
      // @ts-expect-error TS18048
      clone.level2Data.airfare[0].flightLegs.forEach((leg) => {
        leg.departureTime = "23:00";
        leg.arrivalTime = "12:00";
      });
      const projected = await bootstrapProjectedBooking(ctx, clone, [], expect);
      // @ts-expect-error TS18048
      expect(projected.endDate > projected.startDate);
    });

    it("should be able to project amadeus extras", async ({ expect, ctx }) => {
      // NOTE: level2 data is in format HH:mm, we might change to match
      const departureTime1 = Time.normalizeTime(
        basicAmadeus["AA-748-2021-04-27"]![0]!.flightPoints[0]!.departure!.timings![0]!.value,
        false,
      );
      const arrivalTime1 = Time.normalizeTime(
        basicAmadeus["AA-748-2021-04-27"]![0]!.flightPoints[1]!.arrival!.timings![0]!.value,
        false,
      );
      const departureTime2 = Time.normalizeTime(
        basicAmadeus["AA-749-0000-00-00"]![0]!.flightPoints[0]!.departure!.timings[0]!.value,
        false,
      );
      const arrivalTime2 = Time.normalizeTime(
        basicAmadeus["AA-749-0000-00-00"]![0]!.flightPoints[1]!.arrival!.timings![0]!.value,
        false,
      );

      const amadeusSource = AmadeusBookingSource.create({
        type: BookingType.airfare,
        // @ts-expect-error TS2345
        orgID: basicAirfareLevel2Data.orgID,
        expenseID: basicAirfareLevel2Data.ID,
        spenderUserID: basicAirfareLevel2Data.userID,
      });
      await amadeusSource.mergeAmadeusFlightInfo(basicAmadeus, basicAirfareLevel2Data);

      const projected = await bootstrapProjectedBooking(
        ctx,
        basicAirfareLevel2Data,
        [amadeusSource],
        expect,
      );

      expect(projected.airfare?.[0]?.flightLegs?.[0]?.departureTime).to.be.equal(departureTime1);
      expect(projected.airfare?.[0]?.flightLegs?.[0]?.arrivalTime).to.be.equal(arrivalTime1);

      expect(projected.airfare?.[0]?.flightLegs?.[1]?.departureTime).to.be.equal(departureTime2);
      expect(projected.airfare?.[0]?.flightLegs?.[1]?.arrivalTime).to.be.equal(arrivalTime2);
    });

    it("should fall back to level2 data if amadeus data doesn't match date", async ({
      expect,
      ctx,
    }) => {
      const { departureTime } =
        // @ts-expect-error TS18048
        basicAirfareLevel2Data.level2Data.airfare[0].flightLegs[0]!;
      // @ts-expect-error TS18048
      const [{ arrivalTime }] = basicAirfareLevel2Data.level2Data.airfare[0].flightLegs;

      const misMatchedAmadeus = {
        "AA-748-2021-04-28": basicAmadeus["AA-748-2021-04-27"],
      };

      const amadeusSource = AmadeusBookingSource.create({
        type: BookingType.airfare,
        // @ts-expect-error TS2345
        orgID: basicAirfareLevel2Data.orgID,
        expenseID: basicAirfareLevel2Data.ID,
        spenderUserID: basicAirfareLevel2Data.userID,
      });
      // @ts-expect-error TS2345
      await amadeusSource.mergeAmadeusFlightInfo(misMatchedAmadeus, basicAirfareLevel2Data);

      const projected = await bootstrapProjectedBooking(
        ctx,
        basicAirfareLevel2Data,
        [amadeusSource],
        expect,
      );

      expect(projected.airfare?.[0]?.flightLegs?.[0]?.departureTime).to.be.equal(departureTime);
      expect(projected.airfare?.[0]?.flightLegs?.[0]?.arrivalTime).to.be.equal(arrivalTime);
    });

    it("should be able to project basic rental extras; car class name", async ({ expect, ctx }) => {
      const level2Data = _.cloneDeep(travelLevel2Data);
      delete level2Data.level2Data.airfare;
      delete level2Data.level2Data.rail;
      delete level2Data.level2Data.hotel;

      const projected = await bootstrapProjectedBooking(ctx, level2Data, [], expect);
      // @ts-expect-error TS18048
      expect(projected.vehicleRental[0].rentalClassID, "unchanged rentalClassID").to.be.equal("EC");
      // @ts-expect-error TS18048
      expect(projected.vehicleRental[0].rentalClassName, "added rentalClassName").to.be.equal(
        "Economy",
      );
      // @ts-expect-error TS18048
      expect(projected.vehicleRental[0].rentalClassType, "added rentalClassType").to.be.equal(
        "ECONOMY",
      );
    });

    it("should allow projecting invalid multi-type data", async ({ expect, ctx }) => {
      const projected = await bootstrapProjectedBooking(ctx, travelLevel2Data, [], expect);
      expect(projected.airfare, "projected.airfare").to.exist;
      expect(projected.hotel, "only airfare shoudl exist on an airfare booking").to.not.exist;
      expect(projected.rail, "only airfare shoudl exist on an airfare booking").to.not.exist;
      expect(projected.vehicleRental, "only airfare shoudl exist on an airfare booking").to.not
        .exist;
    });
  });
});
