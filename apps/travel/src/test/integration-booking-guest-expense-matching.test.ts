import * as _ from "lodash";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { Card, type IEnrichedLevel2Data, type IExpense } from "@core/center-sdk";
import { FeatureTogglesV2, Services, Time } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance, stringifyMongo } from "@core/mongo";
import { Expect } from "@core/test-utils";
import { TripDetailsResponseTripStatusEnum, type TripDetailsResponse } from "@core/tmcs";

import { BookingMatcher } from "../BookingMatcher";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import Expense from "./Expense";
import { createExpense, createMerchant } from "./integration-utils";
import { rootUser, ctx as vanillaCtx } from "./setup-legacy-tests";
import { cascadeDeleteBooking } from "./utils";

// re-seed for random
fake.seed();

// Build a new ctx for these tests so we don't have to remember to restore any changed properties
const ctx = _.cloneDeep(vanillaCtx);
ctx.user = rootUser;
ctx.env = "stage";
ctx.params = {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  MongoInstance: new MongoInstance(ctx, "Center"),
  IsIntegrationTest: true,
};

const expectedOrgToggles = {
  // Should be Purple Husky org
  orgID: "ad9c29fa-aab7-4dba-9b46-70c2ebda142c",
  enabled: [
    "forms.travel.bookingMatching",
    "web.ui.travel.TMC",
    "web.ui.travel.details",
    "web.ui.travel.guestTraveler",
    "web.ui.virtualMultiCard",
  ],
  disabled: [],
};

describe(
  "Matching expense: Guest Travelers",
  { skip: true, sequential: true, timeout: 300_000, retry: 2 },
  () => {
    describe("Booking perfect match: Travel Arranger physical card", () => {
      let config;
      let orgID;
      let cardToken;
      let spenderUserID;
      let spenderEmail;
      let cardLast4;
      let mongoBooking = new MongoBooking(ctx);
      let mongoBookingSource;
      let airMerchant: any;
      let airExpense: Partial<IExpense>;
      let airLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };

      beforeAll(
        async () => {
          mongoBooking = new MongoBooking(ctx);
          mongoBookingSource = new MongoBookingSource(ctx);

          config = await ctx.queryConfig("test/trip-booking-matching-tests-config");
          config = config["guestPerfectMatching"];

          // Travel arranger will be the spender
          cardToken = config.credentials.travelArranger.physicalCardTocken;
          expect(cardToken, "cardToken").to.exist;

          // Grab info about the spender who "owns" the card we'll be using for tests
          const allowedCards = await Expense.getAllowedSyntheticCards(ctx);
          expect(allowedCards[cardToken], `cardToken ${cardToken} is valid for synthetic expenses`)
            .to.exist;
          // @ts-expect-error TS2532
          spenderUserID = allowedCards[cardToken].userID;
          expect(spenderUserID, "looked-up spenderUserID").to.exist;
          // @ts-expect-error TS2532
          spenderEmail = allowedCards[cardToken].userEmail;

          ({ orgID } = allowedCards[cardToken]!);
          expect(orgID, "orgID should match test expectations").to.equal(expectedOrgToggles.orgID);
          ctx.user.orgID = orgID;

          for (const toggle of expectedOrgToggles.enabled) {
            const hasToggle = await FeatureTogglesV2.orgHasToggle(orgID, toggle, ctx);
            expect(hasToggle, `org ${orgID} should have toggle ${toggle}`).to.be.true;
          }
          ctx.user.orgID = orgID;

          Expect.exists(orgID, "looked-up card orgID");
          expect(orgID, "looked-up card orgID should match config").to.equal(config.orgID);

          const userCard = await Card.getByReferenceID(ctx, cardToken);
          Expect.exists(userCard?.last4, "userCard has last4");
          cardLast4 = userCard.last4;
        },
        30000, // timeout
      );

      afterEach(
        async function () {
          // Consider setting this to true before deploying to ... (where?)
          const hardDelete = false;

          console.log("\n");

          // If mongoBooking is not defined, something went wrong very early in the test and we won't have
          // any cleanup to worry about.
          if (_.isNil(mongoBooking)) {
            if (!_.isEmpty(Expense.expenseIDs)) {
              console.log("No mongoBooking connection but test expenseIDs is not empty!", {
                expenseIDs: Expense.expenseIDs,
              });
            }
            if (!_.isEmpty(Expense.bookingIDs)) {
              console.log("No mongoBooking connection but test bookingIDs is not empty!", {
                bookingIDs: Expense.bookingIDs,
              });
            }
            return;
          }

          // Keep track of the sourceIDs that were deleted
          const deletedSourceIDs: Record<string, (string | null)[]> = {};

          // Clean-up any expenses we know where created
          for (const expID of [...Expense.expenseIDs]) {
            if (!expID) {
              continue;
            }
            try {
              await Expense.remove(expID, config.orgID, ctx);
            } catch (e) {
              console.log(`POST TEST CLEANUP: error cleaning up ${expID}`, e);
            }
            // SQS would (hopefully) eventually clean these up but tests often run too quickly, so let's
            const booking = await mongoBooking.getBookingByExpenseID(expID);
            if (booking?.ID) {
              deletedSourceIDs[`expenseBooking:${booking.ID}`] = await cascadeDeleteBooking(
                booking,
                hardDelete,
                mongoBooking,
                mongoBookingSource,
              );
            }
          }
          console.log("POST TEST CLEANUP, expenseIDs:", JSON.stringify([...Expense.expenseIDs]));
          // Reset the variable for the next test loop
          Expense.expenseIDs.clear();

          // Clean-up any bookings we know where created
          for (const bookingID of [...Expense.bookingIDs]) {
            if (!bookingID) {
              continue;
            }
            const booking = await mongoBooking.getBookingByID(bookingID);
            if (booking?.ID) {
              deletedSourceIDs[`booking:${booking.ID}`] = await cascadeDeleteBooking(
                booking,
                hardDelete,
                mongoBooking,
                mongoBookingSource,
              );
            }
          }
          console.log("POST TEST CLEANUP, bookingIDs:", JSON.stringify([...Expense.bookingIDs]));
          // Reset the variable for the next test loop
          Expense.bookingIDs.clear();

          // BookingMatching is async operation, so lets do some post test analysis to help track reason for fails
          // We need to get these stablized, but lets at least gather a little extra info NOW
          const unmatchedSpotnanaBookings = await mongoBooking.findBookings({
            spenderUserID,
            withoutExpense: true,
          });
          let bookingMatcher: BookingMatcher;
          if (_.isEmpty(unmatchedSpotnanaBookings)) {
            console.log(
              "POST TEST ANALYSIS:\nNo unmatched Spotnana bookings, EXPECT: no matching failures",
            );
          } else {
            bookingMatcher = new BookingMatcher(ctx, mongoBooking);
            console.log(
              `POST TEST ANALYSIS:\nunmatched Spotnana bookings, EXPECT: real matching failures: \n${JSON.stringify(
                unmatchedSpotnanaBookings,
                null,
                2,
              )}`,
            );
            for (const booking of unmatchedSpotnanaBookings) {
              try {
                const tolerances = await bookingMatcher.getTolerances(booking.type);
                const goodEnoughFilter = bookingMatcher.buildGoodEnoughMatchFilter({
                  booking,
                  tolerances,
                  tmcName: "spotnana",
                  shouldCheckForCardLast4: true,
                });
                // lets log a query, to to see what went wrong NOTE: need to ISODate dates, and probably fix ID prior to running in compass
                console.log(
                  `GOOD ENOUGH QUERY FOR ${booking.ID}\n${stringifyMongo(goodEnoughFilter)}\n`,
                );
                deletedSourceIDs[`unmatchedSpotnanaBooking:${booking.ID}`] =
                  await cascadeDeleteBooking(booking, hardDelete, mongoBooking, mongoBookingSource);
              } catch {
                // we need to try and keep cleaning up
                console.log(`failed to cleanup Booking: ${booking.ID}`);
              }
            }
          }

          console.log("POST TEST CLEANUP, sourceIDs:", deletedSourceIDs);

          console.log("\n");
        },
        20000, // timeout
      );

      afterAll(async function () {
        // something failed, but we need to clean up or it will cascade to future runs
        if (!_.isNil(mongoBooking) || !_.isNil(mongoBookingSource)) {
          await MongoInstance.close();
          // @ts-expect-error TS2322
          mongoBooking = undefined;
          mongoBookingSource = undefined;
        }
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with no access", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email = config.credentials.noAccessGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.noAccessGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.noAccessGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        expect(expenseBooking?.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          expenseBooking?.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          10,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.noAccessGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with center access only", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email =
          config.credentials.centerOnlyAccesGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.centerOnlyAccesGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.centerOnlyAccesGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        // @ts-expect-error TS18047
        expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.centerOnlyAccesGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with full access", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email =
          config.credentials.fullAccessGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.fullAccessGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.fullAccessGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        // @ts-expect-error TS18047
        expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          10,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.fullAccessGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });
    });
    describe("Booking perfect match: Travel Arranger virtual card", function () {
      let config;
      let orgID;
      let cardToken;
      let spenderUserID;
      let spenderEmail;
      let cardLast4;
      let mongoBooking = new MongoBooking(ctx);
      let mongoBookingSource;
      let airMerchant: any;
      let airExpense: Partial<IExpense>;
      let airLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };

      /**
       * Deletes a booking and all
       */
      // const cascadeDeleteBooking = async (booking: Booking, hardDelete: boolean): Promise<Array<string>> => {
      // 	const sourceIDs: string[] = [];
      // 	if (mongoBooking && mongoBookingSource && booking?.ID) {
      // 		for (const source of booking?.sourceIDs) {
      // 			if (source?.sourceID?.ID) {
      // 				await mongoBookingSource.deleteBookingSource(
      // 					source.sourceID.ID,
      // 					hardDelete,
      // 					'integration test bookingSource',
      // 				);
      // 				sourceIDs.push(source.sourceID.ID);
      // 			}
      // 		}
      // 		await mongoBooking.deleteBooking(booking.ID, hardDelete, 'integration test booking');
      // 	}
      // 	return sourceIDs;
      // };

      beforeAll(async () => {
        mongoBooking = new MongoBooking(ctx);
        mongoBookingSource = new MongoBookingSource(ctx);

        config = await ctx.queryConfig("test/trip-booking-matching-tests-config");
        config = config["guestPerfectMatching"];

        // Travel arranger will be the spender
        cardToken = config.credentials.travelArranger.virtualCardTocken;
        expect(cardToken, "cardToken").to.exist;

        // Grab info about the spender who "owns" the card we'll be using for tests
        const allowedCards = await Expense.getAllowedSyntheticCards(ctx);
        expect(allowedCards[cardToken], `cardToken ${cardToken} is valid for synthetic expenses`).to
          .exist;
        // @ts-expect-error TS2532
        spenderUserID = allowedCards[cardToken].userID;
        expect(spenderUserID, "looked-up spenderUserID").to.exist;
        // @ts-expect-error TS2532
        spenderEmail = allowedCards[cardToken].userEmail;

        ({ orgID } = allowedCards[cardToken]!);
        ctx.user.orgID = orgID;

        Expect.exists(orgID, "looked-up card orgID");
        expect(orgID, "looked-up card orgID should match config").to.equal(config.orgID);

        const userCard = await Card.getByReferenceID(ctx, cardToken);
        Expect.exists(userCard?.last4, "userCard has last4");
        cardLast4 = userCard.last4;
      }, 15000);

      afterEach(async function () {
        // Consider setting this to true before deploying to ... (where?)
        const hardDelete = false;

        console.log("\n");

        // If mongoBooking is not defined, something went wrong very early in the test and we won't have
        // any cleanup to worry about.
        if (_.isNil(mongoBooking)) {
          if (!_.isEmpty(Expense.expenseIDs)) {
            console.log("No mongoBooking connection but test expenseIDs is not empty!", {
              expenseIDs: Expense.expenseIDs,
            });
          }
          if (!_.isEmpty(Expense.bookingIDs)) {
            console.log("No mongoBooking connection but test bookingIDs is not empty!", {
              bookingIDs: Expense.bookingIDs,
            });
          }
          return;
        }

        // Keep track of the sourceIDs that were deleted
        const deletedSourceIDs: Record<string, (string | null)[]> = {};

        // Clean-up any expenses we know where created
        for (const expID of [...Expense.expenseIDs]) {
          if (!expID) {
            continue;
          }
          try {
            await Expense.remove(expID, config.orgID, ctx);
          } catch (e) {
            console.log(`POST TEST CLEANUP: error cleaning up ${expID}`, e);
          }
          // SQS would (hopefully) eventually clean these up but tests often run too quickly, so let's
          const booking = await mongoBooking.getBookingByExpenseID(expID);
          if (booking?.ID) {
            deletedSourceIDs[`expenseBooking:${booking.ID}`] = await cascadeDeleteBooking(
              booking,
              hardDelete,
              mongoBooking,
              mongoBookingSource,
            );
          }
        }
        console.log("POST TEST CLEANUP, expenseIDs:", JSON.stringify([...Expense.expenseIDs]));
        // Reset the variable for the next test loop
        Expense.expenseIDs.clear();

        // Clean-up any bookings we know where created
        for (const bookingID of [...Expense.bookingIDs]) {
          if (!bookingID) {
            continue;
          }
          const booking = await mongoBooking.getBookingByID(bookingID);
          if (booking?.ID) {
            deletedSourceIDs[`booking:${booking.ID}`] = await cascadeDeleteBooking(
              booking,
              hardDelete,
              mongoBooking,
              mongoBookingSource,
            );
          }
        }
        console.log("POST TEST CLEANUP, bookingIDs:", JSON.stringify([...Expense.bookingIDs]));
        // Reset the variable for the next test loop
        Expense.bookingIDs.clear();

        // BookingMatching is async operation, so lets do some post test analysis to help track reason for fails
        // We need to get these stablized, but lets at least gather a little extra info NOW
        const unmatchedSpotnanaBookings = await mongoBooking.findBookings({
          spenderUserID,
          withoutExpense: true,
        });
        let bookingMatcher: BookingMatcher;
        if (_.isEmpty(unmatchedSpotnanaBookings)) {
          console.log(
            "POST TEST ANALYSIS:\nNo unmatched Spotnana bookings, EXPECT: no matching failures",
          );
        } else {
          bookingMatcher = new BookingMatcher(ctx, mongoBooking);
          console.log(
            `POST TEST ANALYSIS:\nunmatched Spotnana bookings, EXPECT: real matching failures: \n${JSON.stringify(
              unmatchedSpotnanaBookings,
              null,
              2,
            )}`,
          );
          for (const booking of unmatchedSpotnanaBookings) {
            try {
              const tolerances = await bookingMatcher.getTolerances(booking.type);
              const goodEnoughFilter = bookingMatcher.buildGoodEnoughMatchFilter({
                booking,
                tolerances,
                tmcName: "spotnana",
                shouldCheckForCardLast4: true,
              });
              // lets log a query, to to see what went wrong NOTE: need to ISODate dates, and probably fix ID prior to running in compass
              console.log(
                `GOOD ENOUGH QUERY FOR ${booking.ID}\n${stringifyMongo(goodEnoughFilter)}\n`,
              );
              deletedSourceIDs[`unmatchedSpotnanaBooking:${booking.ID}`] =
                await cascadeDeleteBooking(booking, hardDelete, mongoBooking, mongoBookingSource);
            } catch {
              // we need to try and keep cleaning up
              console.log(`failed to cleanup Booking: ${booking.ID}`);
            }
          }
        }

        console.log("POST TEST CLEANUP, sourceIDs:", deletedSourceIDs);

        console.log("\n");
      });

      afterAll(async function () {
        // something failed, but we need to clean up or it will cascade to future runs
        if (!_.isNil(mongoBooking) || !_.isNil(mongoBookingSource)) {
          await MongoInstance.close();
          // @ts-expect-error TS2322
          mongoBooking = undefined;
          mongoBookingSource = undefined;
        }
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with no access", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email = config.credentials.noAccessGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.noAccessGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.noAccessGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          15,
        );
        expect(expenseBooking?.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          expenseBooking?.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          10,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.noAccessGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with center", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email =
          config.credentials.centerOnlyAccesGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.centerOnlyAccesGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.centerOnlyAccesGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        // @ts-expect-error TS18047
        expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          10,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.centerOnlyAccesGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });

      it("should create airfare booking with level2 data and decorate with spotnana for guest with full access", async () => {
        // Ensure we have at least one non-travel expense in the mix, just to add some chaos
        const fakeExpense = await createExpense(ctx, createMerchant(), cardToken);
        expect(fakeExpense).to.exist;
        expect(fakeExpense?.ID, "non-travel expense").to.exist;
        const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: airPnr.basicTripInfo,
            pnrs: [airPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // take away randomness in time
        // @ts-expect-error TS18048
        airPnr.createdAt.iso8601 = Time.now();
        // set the guest traveler info as the booker
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.email =
          config.credentials.fullAccessGuest.email;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.family1 =
          config.credentials.fullAccessGuest.lastName;
        // @ts-expect-error TS2532
        airPnr.travelerDetails[0].travelerInfo.user.name.given =
          config.credentials.fullAccessGuest.firstName;
        airExpense = fake.spotnana.convertAirfareSpotnanaPnrToExpense(airPnr, spenderUserID);
        // @ts-expect-error TS18048
        expect(airExpense.merchant.categoryCode, "airExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(
          airPnr,
          airExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        airLevel2 = {
          // @ts-expect-error TS18048
          airfare: fakeLevel2Data.level2Data.airfare,
        };
        airMerchant = {
          // @ts-expect-error TS18048
          merchantName: airExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: airExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: airExpense.merchant.categoryCode,
        };
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          15,
        );
        expect(expenseBooking?.expenseID, "expenseBooking expenseID").to.exist;
        expect(expenseBooking?.expenseID, "expenseBooking expenseID").to.equal(expense?.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should not match any existing bookings",
        ).to.have.lengthOf(1);

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.airfare[0].ticketNumber",
          10,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${tripDetails.pnrs[0].pnrId}`).to.exist;

        ctx.logger.info("Details for airfare booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);

        // check that the booking is related to guest traveler
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.travelerID,
          "expense.fields.travel.travelerID should match guest ID",
        ).to.equal(config.credentials.fullAccessGuest.ID);
        // check that spender is the travel arranger
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.spenderUserID,
          "expense.fields.travel.booking.spenderUserID should match travel arranger ID",
        ).to.equal(spenderUserID);
      });
    });
  },
);
