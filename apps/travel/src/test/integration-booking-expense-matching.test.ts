import _ from "lodash";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  BookingType,
  Card,
  Forms,
  type IEnrichedLevel2Data,
  type IExpense,
} from "@core/center-sdk";
import { FeatureTogglesV2, Services, Time, Utils } from "@core/common";
import { fake } from "@core/fake-data";
import {
  buildFilteredMCCMap,
  filterCarRentalSpecificMCCs,
  filterHotelSpecificMCCs,
} from "@core/merchants-sdk";
import { MongoInstance, stringifyMongo } from "@core/mongo";
import { Expect } from "@core/test-utils";
import { getMockContext } from "@core/test-utils/src/Mocks";
import { TripDetailsResponseTripStatusEnum, type TripDetailsResponse } from "@core/tmcs";

import { BookingMatcher } from "../BookingMatcher";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import Expense from "./Expense";
import { createExpense, createMerchant, getRandomMerchant } from "./integration-utils";
import { rootUser } from "./setup-legacy-tests";
import { cascadeDeleteBooking, getFieldsMap } from "./utils";

// Just a variable to standardize the various Utils.wait() calls below
const sleepDuration = 5000;

// Some anti-typo variables for test scenario loops
const withManualMatching = "withManualMatching";
const withoutManualMatching = "withoutManualMatching";

// See list of expected toggles here: https://ctrid-my.sharepoint.com/:x:/g/personal/stephen_getcenter_com/EUphJGGNglBOoQ36xdcibSIB-EfVHtElFpaUSxs4QI4kcQ?e=94M64F
const expectedOrgToggles = [
  {
    testType: withManualMatching,
    expectedToggles: {
      // Should be Spotnana org
      orgID: "9136c7f0-180f-46ea-9047-d239ae953de6",
      enabled: ["forms.travel.bookingMatching", "web.ui.travel.TMC", "web.ui.travel.details"],
      disabled: [],
    },
  },
  {
    testType: withoutManualMatching,
    expectedToggles: {
      // Should be Wu Tang org
      orgID: "a3443502-1557-4aec-955d-0a2816faefcb",
      enabled: ["web.ui.travel.TMC"],
      disabled: ["web.ui.travel.details", "forms.travel.bookingMatching"],
    },
  },
];

// re-seed for random
fake.seed();

// Build a new ctx for these tests so we don't have to remember to restore any changed properties
const ctx = getMockContext({
  service: "travel-integration-tests",
  useLogger: false,
  params: {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    MongoInstance: new MongoInstance(undefined, "Center"),
    IsUnitTest: false,
    IsIntegrationTest: true,
  },
  overrideEnv: "stage",
});
Expect.exists(ctx.params);

ctx.user = rootUser;

// FIXME This whole suite of tests currently fails intermittently because we have too much messy data in `stage` that interferes with test data.
describe.skip.each(expectedOrgToggles)(
  "Matching expense: $testType",
  function ({ testType, expectedToggles }) {
    // for (const [testType, expectedToggles] of Object.entries(expectedOrgToggles)) {
    let config;
    let orgID;
    let cardToken;
    let spenderUserID;
    let spenderEmail;
    let cardLast4;
    let mongoBooking = new MongoBooking(ctx);
    let mongoBookingSource;

    beforeAll(async () => {
      mongoBooking = new MongoBooking(ctx);
      mongoBookingSource = new MongoBookingSource(ctx);

      config = await ctx.queryConfig("test/trip-booking-matching-tests-config");

      expect(config[testType], `config.${testType}`).to.exist;
      config = config[testType];

      ({ cardToken } = config!);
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
      expect(orgID, "orgID should match test expectations").to.equal(expectedToggles.orgID);
      ctx.user.orgID = orgID;

      for (const toggle of expectedToggles.enabled) {
        const hasToggle = await FeatureTogglesV2.orgHasToggle(orgID, toggle, ctx);
        expect(hasToggle, `org ${orgID} should have toggle ${toggle}`).to.be.true;
      }
      for (const toggle of expectedToggles.disabled) {
        const hasToggle = await FeatureTogglesV2.orgHasToggle(orgID, toggle, ctx);
        expect(hasToggle, `org ${orgID} should not have toggle ${toggle}`).to.be.false;
      }

      Expect.exists(orgID, "looked-up card orgID");
      expect(orgID, "looked-up card orgID should match config").to.equal(config.orgID);

      const userCard = await Card.getByReferenceID(ctx, cardToken);
      Expect.exists(userCard?.last4, "userCard has last4");
      cardLast4 = userCard.last4;
    }, 100000);

    beforeEach(async () => {
      // Ensure we have at least one non-travel expense in the mix, just to add some chaos
      const expense = await createExpense(ctx, createMerchant(), cardToken);
      expect(expense).to.exist;
      expect(expense?.ID, "non-travel expense").to.exist;
    }, 30000);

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
            deletedSourceIDs[`unmatchedSpotnanaBooking:${booking.ID}`] = await cascadeDeleteBooking(
              booking,
              hardDelete,
              mongoBooking,
              mongoBookingSource,
            );
          } catch {
            // we need to try and keep cleaning up
            console.log(`failed to cleanup Booking: ${booking.ID}`);
          }
        }
      }

      console.log("POST TEST CLEANUP, sourceIDs:", deletedSourceIDs);

      console.log("\n");
    }, 30000);

    afterAll(async function () {
      // something failed, but we need to clean up or it will cascade to future runs
      if (!_.isNil(mongoBooking) || !_.isNil(mongoBookingSource)) {
        await MongoInstance.close();
        // @ts-expect-error TS2322
        mongoBooking = undefined;
        mongoBookingSource = undefined;
      }
    }, 100000);

    describe("Generic", function () {
      it("should have non-travel expense", () => {
        // The `createExpense` method calls "get" so we know it worked if we have an ID
        // const expense = await Expense.get(ctx, nonTravelExpenseID, orgID);
        expect(Expense.expenseIDs).to.have.length.greaterThan(0);
      });
    });

    describe("Airfare", function () {
      let airMerchant: any;
      let airExpense: Partial<IExpense>;
      let airLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };

      beforeEach(() => {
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
      }, 30000);

      //A.C.M.L1.L2.S.PERFECT
      it("should create airfare booking with level2 data and decorate with spotnana", async () => {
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
        expect(level2Data, "level2data should exist").to.exist;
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

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingDataIncomplete field should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
        }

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
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should lock").to.be
          .true;

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.airfare,
        );
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //A.C.M.L1.-.S.GOOD
      it("should create airfare booking with spotnana data and match to level1 data", async () => {
        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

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

        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        await Utils.wait(sleepDuration);

        // expense should get a booking either way
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          20,
        );
        expect(expense, "expense with booking").to.exist;
        const bookingID = expense?.fields?.travel?.booking?.ID;

        ctx.logger.info("Details for airfare booking with spotnana data and match to level1 data", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        expect(
          expense,
          // @ts-expect-error TS18047
          `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID} into ${bookingID}`,
        ).to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc.tripID,
          `expense ${expense?.ID} tripID should match`,
        ).to.equal(tripDetails.basicTripInfo.tripId);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should not lock").to.be
          .false;

        const form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        const fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.airfare,
        );
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //A.C.M.L1.-.S.NONE and A.C.M.L1.L2.S.NONE
      it("should create airfare booking with level1 and level2 data but no spotnana booking to match", async () => {
        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        await Utils.wait(sleepDuration);

        // expense should get a booking
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.ID",
          20,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking?.ID, "expense has booking ID").to.not.be.null;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.transaction.hasLevel2,
          "expense does NOT have level2 data",
        ).to.be.false;

        ctx.logger.info("Details for airfare booking with level1 data", {
          expense: JSON.stringify(expense),
        });

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;

          expect(
            fields.bookingDetails?.["message.travel.waitForL2Airfare"]?.isEnabled,
            "waitForL2Airfare field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.waitForL2Airfare"]?.isVisible,
            "waitForL2Airfare field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        } else {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should not exist",
          ).to.be.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
        }

        // Now we can trigger level2 and wait for that data to be added to the expense

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(level2Data, "level2data should exist").to.exist;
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
          "fields.travel.booking.transaction.hasLevel2",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare?.[0]?.ticketNumber,
          "expense has matching ticket number",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        ctx.logger.info("Details for airfare booking with level1 data", {
          expense: JSON.stringify(expense),
        });

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //A.C.M.L1.L2.S.PERFECT
      it("should create airfare booking with spotnana data and match to level1 and/or level2 data", async () => {
        // This test should submit spotnana data, then submit level1 data for a "good enough" match, followed
        // by level2 data that will be upgraded to a perfect match.
        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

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

        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWith(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          { expenseid: expense.ID, tmcbookingid: tripDetails.pnrs[0].pnrId },
          12,
        );
        // @ts-expect-error TS18047
        expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should include l1 + spotnana",
        ).to.have.lengthOf(2);

        // Get another copy of the expense with populated booking info.
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.hasTMC",
          15,
        );

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        // TODO CV3-23696: intermittent (failing withManualMatching)
        // expect(
        // 	fields.bookingDetails?.['fields.travel.booking.type']?.isEnabled,
        // 	'booking.type field should not be enabled',
        // ).to.be.false;
        // expect(fields.bookingDetails?.['fields.travel.booking.type']?.isVisible, 'booking.type field should be visible')
        // 	.to.be.true;
        // expect(fields.bookingDetails?.['fields.travel.booking.type']?.values[0].ID).to.equal(BookingType.airfare);
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;

        if (testType === withManualMatching) {
          // TODO CV3-23696 intermittent value is false
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.airfare[0].ticketNumber,
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        await Utils.wait(sleepDuration);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          15,
        );

        ctx.logger.info(
          "Details for airfare booking with spotnana data and match to level1 and/or level2 data",
          {
            tripDetails: JSON.stringify(tripDetails),
            expense: JSON.stringify(expense),
            spotnanaBooking: JSON.stringify(spotnanaBooking),
          },
        );

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare[0].ticketNumber,
          "expense booking data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense.ID} should have TMC tripID`,
        ).to.exist;
        // TODO CV3-23696: Intermittent (failing withoutManualMatching)
        //       booking gets locked source but expense may not because of simultaneous event processing (data loss)
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should lock").to.be
          .true;

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.airfare,
        );
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //A.C.M.L1.-.S.MANYGOOD and A.C.M.L1.L2.S.MANYGOOD
      it("should create airfare booking Match - Level 1 and Level 2 Credit Card Transaction Data - Spotnana TMC - No Match (Multiple possible matches)", async () => {
        // Generate a second identical trip with different ID values
        const spotnanaTrip2 = _.cloneDeep(spotnanaTrip);
        const tripID2 = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].pnrId = fake.helpers.replaceSymbols("##########");

        const tripDetails1 = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails1).to.exist;
        expect(tripDetails1?.pnrs[0]?.pnrId, "tripDetails1 has pnrID").to.exist;

        const tripDetails2 = await Expense.triggerSpotnana(ctx, spotnanaTrip2);
        expect(tripDetails2).to.exist;
        expect(tripDetails2?.pnrs[0]?.pnrId, "tripDetails2 has pnrID").to.exist;

        const spotnanaBooking1 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails1.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking1, `spotnanaBooking1 for pnrID ${tripDetails1.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking1.tmc?.tripID, "spotnanaBooking1 for tripID").to.equal(
          spotnanaTrip.tripDetails.basicTripInfo.tripId,
        );

        const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails2.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking2, `spotnanaBooking2 for pnrID ${tripDetails2.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking2.tmc?.tripID, "spotnanaBooking2 for tripID").to.equal(
          spotnanaTrip2.tripDetails.basicTripInfo.tripId,
        );

        let expense = await createExpense(ctx, airMerchant, cardToken, airExpense.amount);
        expect(expense?.ID, "airfare expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        expect(expenseBooking?.expenseID, "booking expenseID").to.exist;
        expect(expenseBooking?.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          // @ts-expect-error TS18047
          expenseBooking.sourceIDs,
          "expenseBooking should not match spotnana bookings",
        ).to.have.lengthOf(1);

        // expense should get a booking either way
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(ctx, expense.ID, orgID, undefined, 15);
        expect(expense, "expense with booking").to.exist;
        expect(expense.fields?.travel?.booking?.ID, "expense has bookingID").to.equal(
          // @ts-expect-error TS18047
          expenseBooking.ID,
        );

        ctx.logger.info("Details for airfare booking with spotnana data and match to level1 data", {
          tripDetails1: JSON.stringify(tripDetails1),
          tripDetails2: JSON.stringify(tripDetails2),
          spotnanaBooking1: JSON.stringify(spotnanaBooking1),
          spotnanaBooking2: JSON.stringify(spotnanaBooking2),
          expense: JSON.stringify(expense),
        });

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.airfare,
          );
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;

          expect(
            fields.bookingDetails?.["message.travel.waitForL2Airfare"]?.isEnabled,
            "waitForL2Airfare field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.waitForL2Airfare"]?.isVisible,
            "waitForL2Airfare field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should not exist",
          ).to.be.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
        // Now we can trigger level2 and wait for that data to be added to the expense

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, airLevel2);
        expect(level2Data, "level2data should exist").to.exist;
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
          "fields.travel.booking.transaction.hasLevel2",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.airfare?.[0]?.ticketNumber,
          "expense has matching ticket number",
          // @ts-expect-error TS18048
        ).to.equal(airLevel2.airfare[0].ticketNumber);

        ctx.logger.info("Details for airfare booking with level1 data", {
          expense: JSON.stringify(expense),
        });

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should not be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          // TODO CV3-23696 why is isVisible==true?
          // expect(fields.bookingDetails?.['fields.travel.booking.type'], 'booking.type field should not exist').to.be
          // 	.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });
    });

    describe("Vehicle", function () {
      let carMerchant: any;
      let carExpense: Partial<IExpense>;
      let carLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };

      beforeEach(() => {
        const { ID: mcc, name: merchantName } = fake.helpers.arrayElement(
          Object.values(buildFilteredMCCMap(filterCarRentalSpecificMCCs)),
        );

        const carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          merchantName,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: carPnr.basicTripInfo,
            pnrs: [carPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // @ts-expect-error TS18048
        carPnr.createdAt.iso8601 = Time.now();

        carExpense = fake.spotnana.convertVehicleSpotnanaPnrToExpense(carPnr, mcc, spenderUserID);
        // @ts-expect-error TS18048
        expect(carExpense.merchant.categoryCode, "carExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertVehicleSpotnanaExpenseToLevel2(
          carPnr,
          carExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        carLevel2 = {
          // @ts-expect-error TS18048
          rental: fakeLevel2Data.level2Data.rental,
        };
        carMerchant = {
          // @ts-expect-error TS18048
          merchantName: carExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: carExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: carExpense.merchant.categoryCode,
        };

        // Ensure no one broke the fake data generator and we have these 2 properties needed for auto-matching
        // @ts-expect-error TS18048
        expect(carLevel2.rental[0].rentalAgreementNumber, "rentalAgreementNumber").to.exist;
        // @ts-expect-error TS18048
        expect(carLevel2.rental[0].checkoutDate, "checkoutDate").to.exist;
      }, 30000);

      //V.C.M.L1.L2.S.PERFECT
      it("should create vehicle booking with spotnana data and match to level1 and/or level2 data", async () => {
        // This test should submit spotnana data, then submit level1 data for a "good enough" match, followed
        // by level2 data that will be upgraded to a perfect match.

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;
        expect(tripDetails?.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;
        if (!tripDetails?.pnrs[0]?.pnrId) {
          expect.fail("tripDetails test data was generated without valid pnrId");
        }
        const pnrID = tripDetails.pnrs[0].pnrId!;
        const spotnanaBooking = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          pnrID,
          10,
        );
        expect(spotnanaBooking, `spotnanaBooking for pnrID ${pnrID}`).to.exist;

        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicle expense").to.exist;

        // Wait for the merged booking
        const expenseBooking = await Expense.waitForBookingWith(
          ctx,
          ctx.user.orgID,
          { expenseid: expense.ID, tmcbookingid: pnrID },
          12,
        );
        expect(expenseBooking).to.not.be.null;
        expect(expenseBooking?.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(expenseBooking?.sourceIDs, "expenseBooking should only have L1").to.have.lengthOf(2);
        expect(expenseBooking?.tmc.isLocked, "spotnana source should not lock").to.be.false;

        await Utils.wait(sleepDuration);

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.vehicleRental,
        );
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
        }

        // Matching to level2 only for now
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, carLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.rental[0].rentalAgreementNumber,
          "level2data rentalAgreementNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);
        await Utils.wait(sleepDuration);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          15,
        );
        ctx.logger.info(
          "Details for vehicle booking with spotnana data and match to level1 and/or level2 data",
          {
            tripDetails: JSON.stringify(tripDetails),
            expense: JSON.stringify(expense),
            spotnanaBooking: JSON.stringify(spotnanaBooking),
          },
        );
        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID} `).to
          .exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.tripID, "expense tripID should match").to.equal(
          tripDetails.basicTripInfo.tripId,
        );
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should lock").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(
          fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
          "shouldn`t have messages",
        ).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //V.C.M.L1.L2.S.PERFECT
      it("should create vehicle booking with level2 data and decorate with spotnana", async () => {
        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicleRental expense").to.exist;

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

        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, carLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.rental[0].rentalAgreementNumber,
          "level2data rentalAgreementNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.vehicleRental[0].rentalAgreementNumber",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.vehicleRental[0].rentalAgreementNumber,
          "expense booking data rentalAgreementNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc?.tripID, "expense should have no TMC tripID").to
          .not.exist;

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.vehicleRental,
        );

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingDataIncomplete field should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
        }

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails, "tripDetails").to.exist;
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

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );
        ctx.logger.info("Details for vehicle booking with level2 data and decorate with spotnana", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });
        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.tripID, "expense tripID should match").to.equal(
          tripDetails.basicTripInfo.tripId,
        );
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should lock").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(
          fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
          "shouldn`t have messages",
        ).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //V.C.M.L1.-.S.GOOD
      it("should create vehicle booking with spotnana data and match to level1 data", async () => {
        // This test should submit spotnana data, then submit level1 data and expect to find a booking match.
        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails, "tripDetails").to.exist;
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

        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicleRental expense").to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );
        ctx.logger.info("Details for vehicle booking with spotnana data and match to level1 data", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        const bookingID = expense?.fields?.travel.booking.ID;
        expect(
          expense,
          // @ts-expect-error TS18047
          `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID} into ${bookingID}`,
        ).to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should not lock").to.be
          .false;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");

        const tripID = expense?.fields?.travel?.booking?.tmc?.tripID;
        const detailsTripID = tripDetails?.basicTripInfo?.tripId;
        expect(tripID, "expense tripID should match").to.equal(detailsTripID);

        const form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        const fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.vehicleRental,
        );
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
          "booking.platform field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
          "booking.platform field should be visible",
        ).to.be.true;
        expect(
          fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
          "shouldn`t have messages",
        ).to.be.undefined;

        if (testType === withManualMatching) {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //V.C.M.L1.-.S.NONE & V.C.M.L1.L2.S.NONE
      it("should create vehicle booking with level1 & level2 and no Spotnana booking to match", async () => {
        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicleRental expense").to.exist;

        await Utils.wait(sleepDuration);

        // expense should get a booking
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.ID",
          20,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking?.ID, "expense has booking ID").to.not.be.null;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.transaction.hasLevel2,
          "expense does NOT have level2 data",
        ).to.be.false;

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.vehicleRental,
          );
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should not exist",
          ).to.be.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
        }

        // Now we can trigger level2 and wait for that data to be added to the expense
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, carLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.rental[0].rentalAgreementNumber,
          "level2data rentalAgreementNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.vehicleRental?.[0]?.rentalAgreementNumber,
          "expense has matching rentalAgreementNumber",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.hasTMC, "spotnana source should not have tmc").to
          .be.false;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to External",
        ).to.equal("External");

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //V.C.M.L1.-.S.MANYGOOD & V.C.M.L1.L2.S.MANYGOOD
      it("should create vehicle booking with level1 & level2 with multiple Spotnana matches", async () => {
        // Generate a second identical trip with different ID values
        const spotnanaTrip2 = _.cloneDeep(spotnanaTrip);
        const tripID2 = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].pnrId = fake.helpers.replaceSymbols("##########");

        const tripDetails1 = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails1).to.exist;
        expect(tripDetails1?.pnrs[0]?.pnrId, "tripDetails1 has pnrID").to.exist;

        const tripDetails2 = await Expense.triggerSpotnana(ctx, spotnanaTrip2);
        expect(tripDetails2).to.exist;
        expect(tripDetails2?.pnrs[0]?.pnrId, "tripDetails2 has pnrID").to.exist;

        const spotnanaBooking1 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails1.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking1, `spotnanaBooking1 for pnrID ${tripDetails1.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking1.tmc?.tripID, "spotnanaBooking1 for tripID").to.equal(
          spotnanaTrip.tripDetails.basicTripInfo.tripId,
        );

        const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails2.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking2, `spotnanaBooking2 for pnrID ${tripDetails2.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking2.tmc?.tripID, "spotnanaBooking2 for tripID").to.equal(
          spotnanaTrip2.tripDetails.basicTripInfo.tripId,
        );

        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicleRental expense").to.exist;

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
          "expenseBooking should not match spotnana bookings",
        ).to.have.lengthOf(1);

        // expense should get a booking either way
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(ctx, expense.ID, orgID, undefined, 15);
        expect(expense, "expense with booking").to.exist;
        expect(expense.fields?.travel?.booking?.ID, "expense has bookingID").to.equal(
          // @ts-expect-error TS18047
          expenseBooking.ID,
        );
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to External",
        ).to.equal("External");

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.vehicleRental,
          );
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should not exist",
          ).to.be.undefined;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }

        // Now we can trigger level2 and wait for that data to be added to the expense -> should resolve conflict
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, carLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.rental[0].rentalAgreementNumber,
          "level2data rentalAgreementNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.vehicleRental?.[0]?.rentalAgreementNumber,
          "expense has matching rentalAgreementNumber",
          // @ts-expect-error TS18048
        ).to.equal(carLevel2.rental[0].rentalAgreementNumber);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.hasTMC, "spotnana source should not have tmc").to
          .be.false;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to External",
        ).to.equal("External");

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
          "booking.type field should not be enabled",
        ).to.be.false;
        expect(
          fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
          "booking.type field should be visible",
        ).to.be.true;
        expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
          BookingType.vehicleRental,
        );

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //V.C.M.L1.-.S.MANYGOOD with different merchants
      it("should create vehicle booking with different merchants and match to level1", async () => {
        // Generate a second identical trip with different ID values & mechant
        const spotnanaTrip2 = _.cloneDeep(spotnanaTrip);
        const tripID2 = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.basicTripInfo.tripId = tripID2;
        if (!spotnanaTrip2.tripDetails.pnrs[0]?.basicTripInfo?.tripId) {
          expect.fail("spotnanaTrip2 test data was generated without valid tripId");
        }
        spotnanaTrip2.tripDetails.pnrs[0].basicTripInfo.tripId = tripID2;
        spotnanaTrip2.tripDetails.pnrs[0].pnrId = fake.helpers.replaceSymbols("##########");

        const merchantName = getRandomMerchant(
          BookingType.vehicleRental,
          carMerchant.merchantName,
        ).name;
        if (!spotnanaTrip2.tripDetails.pnrs[0]?.pnrDetails.carPnr?.carDetails.carVendor?.name) {
          expect.fail("spotnanaTrip2 test data was generated without valid carVendor");
        }
        spotnanaTrip2.tripDetails.pnrs[0].pnrDetails.carPnr.carDetails.carVendor.name =
          merchantName;

        const tripDetails1 = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails1).to.exist;
        expect(tripDetails1?.pnrs[0]?.pnrId, "tripDetails1 has pnrID").to.exist;

        const tripDetails2 = await Expense.triggerSpotnana(ctx, spotnanaTrip2);
        expect(tripDetails2).to.exist;
        expect(tripDetails2?.pnrs[0]?.pnrId, "tripDetails2 has pnrID").to.exist;
        expect(tripDetails1.pnrs?.[0]?.pnrDetails.carPnr?.carDetails.carVendor?.name).to.not.equal(
          tripDetails2.pnrs?.[0]?.pnrDetails.carPnr?.carDetails.carVendor?.name,
        );

        const spotnanaBooking1 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          tripDetails1.pnrs[0]!.pnrId!,
          10,
        );
        expect(spotnanaBooking1, `spotnanaBooking1 for pnrID ${tripDetails1.pnrs[0]!.pnrId}`).to
          .exist;
        expect(spotnanaBooking1?.tmc?.tripID, "spotnanaBooking1 for tripID").to.equal(
          spotnanaTrip.tripDetails.basicTripInfo.tripId,
        );

        const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          tripDetails2.pnrs[0]!.pnrId!,
          10,
        );
        expect(spotnanaBooking2, `spotnanaBooking2 for pnrID ${tripDetails2.pnrs[0]!.pnrId}`).to
          .exist;
        expect(spotnanaBooking2?.tmc?.tripID, "spotnanaBooking2 for tripID").to.equal(
          spotnanaTrip2.tripDetails.basicTripInfo.tripId,
        );

        expect(
          spotnanaBooking1?.transaction.merchantID,
          "bookings should have different merchants",
        ).to.not.equal(spotnanaBooking2?.transaction.merchantID);
        let expense: IExpense | null = await createExpense(
          ctx,
          carMerchant,
          cardToken,
          carExpense.amount,
        );
        expect(expense?.ID, "vehicleRental expense").to.exist;

        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense!.ID,
          12,
        );
        expect(expenseBooking!.expenseID, "booking expenseID").to.equal(expense!.ID);
        expect(
          expenseBooking?.sourceIDs,
          "expenseBooking should match spotnana bookings",
        ).to.have.lengthOf(2);
        expect(expense, "expense with booking").to.exist;
        expect(expense!.fields?.travel?.booking?.tmc.isLocked, "spotnana source should not lock").to
          .be.false;
        expect(
          expense!.fields?.travel?.booking?.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");
      });
    });

    describe("Update Booking and Detach Booking source", function () {
      let carMerchant: any;
      let carExpense: Partial<IExpense>;
      let carLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };
      let booking: any;
      let bookingID: string;

      beforeEach(async function () {
        const { ID: mcc, name: merchantName } = fake.helpers.arrayElement(
          Object.values(buildFilteredMCCMap(filterCarRentalSpecificMCCs)),
        );

        const carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          merchantName,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: carPnr.basicTripInfo,
            pnrs: [carPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        // @ts-expect-error TS18048
        carPnr.createdAt.iso8601 = Time.now();

        carExpense = fake.spotnana.convertVehicleSpotnanaPnrToExpense(carPnr, mcc, spenderUserID);
        // @ts-expect-error TS18048
        expect(carExpense.merchant.categoryCode, "carExpense merchant should have mcc").to.exist;
        const fakeLevel2Data = fake.spotnana.convertVehicleSpotnanaExpenseToLevel2(
          carPnr,
          carExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        carLevel2 = {
          // @ts-expect-error TS18048
          rental: fakeLevel2Data.level2Data.rental,
        };
        carMerchant = {
          // @ts-expect-error TS18048
          merchantName: carExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: carExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: carExpense.merchant.categoryCode,
        };

        // Ensure no one broke the fake data generator and we have these 2 properties needed for auto-matching
        // @ts-expect-error TS18048
        expect(carLevel2.rental[0].rentalAgreementNumber, "rentalAgreementNumber").to.exist;
        // @ts-expect-error TS18048
        expect(carLevel2.rental[0].checkoutDate, "checkoutDate").to.exist;

        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;
        await Utils.wait(sleepDuration);

        let expense = await createExpense(ctx, carMerchant, cardToken, carExpense.amount);
        expect(expense?.ID, "vehicle expense").to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.ID",
        );
        // @ts-expect-error TS18048
        bookingID = expense.fields.travel.booking.ID;
        expect(bookingID).to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.type).to.equal(BookingType.vehicleRental);

        // @ts-expect-error TS18048
        ({ booking } = expense.fields.travel);
      }, 30000);

      it("should not detach booking source", async function () {
        try {
          // without ID
          await Expense.detachBooking("", "spotnana", ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        try {
          // without sourceName
          await Expense.detachBooking(bookingID, "", ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        try {
          // with wrong ID
          const wrongID = fake.cid.ID();
          await Expense.detachBooking(wrongID, "spotnana", ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(404);
        }
        try {
          // with wrong sourceName
          await Expense.detachBooking(bookingID, "wrongSourceName", ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(404);
        }
        try {
          // detach locked source
          await Expense.detachBooking(bookingID, "level2", ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
      });

      it("should not update booking", async function () {
        const body = [{}];
        try {
          await Expense.updateBooking("", body, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        try {
          await Expense.updateBooking(booking.ID, null, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        try {
          const wrongID = fake.cid.ID();
          await Expense.updateBooking(wrongID, body, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(404);
        }
        const spenderID = ctx.user.ID;
        ctx.user.ID = "wrong ID";
        // TODO: turn back on, but this suite targets stage stable, so can't deploy....
        // try {
        // 	await Expense.updateBooking(booking.ID, body, ctx);
        // } catch (error) {
        // 	expect(error.statusCode, 'no path in  operation').to.equal(400);
        // }
        ctx.user.ID = spenderID;
        const fakeBody = "fake body";
        try {
          await Expense.updateBooking(booking.ID, fakeBody, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        const invalidPathFormat = [
          {
            op: "add",
            path: "isUnmanaged",
            value: false,
          },
        ];
        try {
          await Expense.updateBooking(booking.ID, invalidPathFormat, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
        const invalidBody = [
          {
            op: "add",
            path: "/expenseID",
            value: "some-expense-id",
          },
        ];
        try {
          await Expense.updateBooking(booking.ID, invalidBody, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          expect(error.statusCode).to.equal(400);
        }
      });

      it("should update booking", async function () {
        const switchToUnmanaged = [
          {
            op: "add",
            path: "/isUnmanaged",
            value: true,
          },
        ];
        let updatedBooking = await Expense.updateBooking(booking.ID, switchToUnmanaged, ctx);
        expect(updatedBooking.isUnmanaged).to.equal(true);

        const updateReturnCity = [
          {
            op: "add",
            path: "/vehicleRental/0/returnCity",
            value: "Some City",
          },
        ];
        updatedBooking = await Expense.updateBooking(booking.ID, updateReturnCity, ctx);
        expect(updatedBooking.vehicleRental[0].returnCity).to.equal("Some City");

        const updateReturnState = [
          {
            op: "add",
            path: "/vehicleRental/0/returnState",
            value: "CA",
          },
        ];
        updatedBooking = await Expense.updateBooking(booking.ID, updateReturnState, ctx);
        expect(updatedBooking.vehicleRental[0].returnState).to.equal("CA");

        const multipleUpdatesWithAddOperation = [
          {
            op: "add",
            path: "/vehicleRental/0/renterName",
            value: "Renter Name",
          },
          {
            op: "add",
            path: "/vehicleRental/0/rentalLocationCity",
            value: "Some city 2",
          },
        ];
        updatedBooking = await Expense.updateBooking(
          booking.ID,
          multipleUpdatesWithAddOperation,
          ctx,
        );
        expect(updatedBooking.vehicleRental[0].renterName).to.equal("Renter Name");
        expect(updatedBooking.vehicleRental[0].rentalLocationCity).to.equal("Some city 2");

        const multipleUpdatesWithReplaceOperation = [
          {
            op: "replace",
            path: "/vehicleRental/0/rentalLocationState",
            value: "MN",
          },
          {
            op: "replace",
            path: "/vehicleRental/0/returnDate",
            value: "2023-06-04",
          },
        ];
        updatedBooking = await Expense.updateBooking(
          booking.ID,
          multipleUpdatesWithReplaceOperation,
          ctx,
        );
        expect(updatedBooking.vehicleRental[0].rentalLocationState).to.equal("MN");
        expect(updatedBooking.vehicleRental[0].returnDate).to.equal("2023-06-04");
      });
    });

    describe("Hotel", function () {
      let hotelMerchant: any;
      let hotelExpense: Partial<IExpense>;
      let hotelLevel2: IEnrichedLevel2Data;
      let spotnanaTrip: { tripDetails: TripDetailsResponse };

      beforeEach(async function () {
        const { ID: mcc, name: merchantName } = fake.helpers.arrayElement(
          Object.values(buildFilteredMCCMap(filterHotelSpecificMCCs)),
        );

        const userCard = await Card.getByReferenceID(ctx, cardToken);
        Expect.exists(userCard?.last4, "userCard has last4");
        cardLast4 = userCard.last4;

        const hotelPnr = fake.spotnana.createFakeSpotnanaHotelPNR({
          bookerEmail: spenderEmail,
          userEmail: spenderEmail,
          merchantName,
          cardLast4,
        });
        spotnanaTrip = {
          tripDetails: {
            // @ts-expect-error TS2322
            basicTripInfo: hotelPnr.basicTripInfo,
            pnrs: [hotelPnr],
            tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
          },
        };

        hotelExpense = fake.spotnana.convertHotelSpotnanaPnrToExpense(hotelPnr, mcc, spenderUserID);
        hotelExpense.transactionID = `UTL${fake.number.int({ min: 1000000, max: 9999999 })}`;

        // @ts-expect-error TS18048
        expect(hotelExpense.merchant.categoryCode, "hotelExpense merchant should have mcc").to
          .exist;
        const fakeLevel2Data = fake.spotnana.convertHotelSpotnanaExpenseToLevel2(
          hotelPnr,
          hotelExpense,
        );

        // Extract the data we will use to generate synthetic expenses
        hotelLevel2 = {
          // @ts-expect-error TS18048
          hotel: fakeLevel2Data.level2Data.hotel,
        };
        hotelMerchant = {
          // @ts-expect-error TS18048
          merchantName: hotelExpense.merchant.name,
          // @ts-expect-error TS18048
          merchantNameAndLocation: hotelExpense.merchant.rawName,
          // @ts-expect-error TS18048
          mcc: hotelExpense.merchant.categoryCode,
        };

        // TODO: identify
        // Ensure no one broke the fake data generator and we have these properties needed for auto-matching
        // expect( some hotel property, 'propNameGoesHere').to.exist;
      }, 30000);

      //H.C.M.L1.-.S.GOOD
      it("should create hotel booking with spotnana data and match to level1 data", async () => {
        // TODO https://centerid.atlassian.net/browse/TRAV-1406
        // This test should submit spotnana data, then submit level1 data and expect to find a booking match.
        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails, "tripDetails").to.exist;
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

        let expense = await createExpense(ctx, hotelMerchant, cardToken, hotelExpense.amount);
        expect(expense?.ID, "hotelRental expense").to.exist;

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.tmc.tripID",
          15,
        );
        ctx.logger.info("Details for hotel booking with spotnana data and match to level1 data", {
          tripDetails: JSON.stringify(tripDetails),
          expense: JSON.stringify(expense),
          spotnanaBooking: JSON.stringify(spotnanaBooking),
        });

        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        const bookingID = expense?.fields?.travel.booking.ID;
        expect(
          expense,
          // @ts-expect-error TS18047
          `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID} into ${bookingID}`,
        ).to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.isLocked, "spotnana source should not lock").to.be
          .false;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");

        const tripID = expense?.fields?.travel?.booking?.tmc?.tripID;
        const detailsTripID = tripDetails?.basicTripInfo?.tripId;
        expect(tripID, "expense tripID should match").to.equal(detailsTripID);

        const form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        const fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.hotel,
          );
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
            "booking.platform field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "shouldn`t have messages",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be visible",
          ).to.be.true;
        }
      });

      //H.C.M.L1.L2.S.GOOD
      it("should create hotel booking with spotnana data and match to level1 and/or level2 data", async () => {
        // This test should submit spotnana data, then submit level1 data for a "good enough" match, followed
        // by level2.

        //Creating TMC data
        const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails).to.exist;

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

        //Creating level1 data
        let expense = await createExpense(ctx, hotelMerchant, cardToken, hotelExpense.amount);
        expect(expense?.ID, "hotel expense").to.exist;

        // Get another copy of the expense with populated booking info.
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.tmc.hasTMC",
          15,
        );

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;

          // TODO CV3-23696 intermittent value is false
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;

        // Now we can trigger level2 and wait for that data to be added to the expense
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, hotelLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.hotel[0].customerServiceNumber[0],
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].customerServiceNumber[0]);

        await Utils.wait(sleepDuration);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          15,
        );

        ctx.logger.info(
          "Details for hotel booking with spotnana data and match to level1 and/or level2 data",
          {
            tripDetails: JSON.stringify(tripDetails),
            expense: JSON.stringify(expense),
            spotnanaBooking: JSON.stringify(spotnanaBooking),
          },
        );

        // @ts-expect-error TS18047
        expect(expense, `expense ${expense?.ID} merged spotnana booking ${spotnanaBooking.ID}`).to
          .exist;

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.hotel?.[0]?.folioName,
          "expense has matching ticket number",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].folioName);

        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.tmc?.tripID,
          `expense ${expense.ID} should have TMC tripID`,
        ).to.exist;

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        // These checks are the same behavior for both withManualMatching scenarios
        expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
        expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.hotel,
          );
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
            "booking.platform field should be visible",
          ).to.be.true;
        } else {
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //H.C.M.L1.-.S.NONE and H.C.M.L1.L2.S.NONE
      it("should create hotel booking with level1 and level2 data but no spotnana booking to match", async () => {
        //Creating Level1 data
        let expense = await createExpense(ctx, hotelMerchant, cardToken, hotelExpense.amount);
        expect(expense?.ID, "hotel expense").to.exist;

        await Utils.wait(sleepDuration);

        // expense should get a booking
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense?.ID,
          orgID,
          "fields.travel.booking.ID",
          20,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking?.ID, "expense has booking ID").to.not.be.null;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.transaction.hasLevel2,
          "expense does NOT have level2 data",
        ).to.be.false;

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
        } else {
          // org w/o travel feature flag does not show hotel Travel Details if expense does not have l2
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should exist",
          ).to.not.exist;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"],
            "booking.platform field should exist",
          ).to.not.exist;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
        }

        // Now we can trigger level2 and wait for that data to be added to the expense
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, hotelLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.hotel[0].customerServiceNumber[0],
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].customerServiceNumber[0]);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          15,
        );
        expect(expense, "expense with booking").to.exist;

        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.hotel?.[0]?.folioName,
          "expense has matching ticket number",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].folioName);

        ctx.logger.info("Details for hotel booking with level1 data", {
          expense: JSON.stringify(expense),
        });

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "booking matcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //H.C.M.L1.-.S.MANYGOOD & H.C.M.L1.L2.S.MANYGOOD
      it("should create hotel booking with level1 & level2 with multiple Spotnana matches", async () => {
        // Generate a second identical trip with different ID values
        const spotnanaTrip2 = _.cloneDeep(spotnanaTrip);
        const tripID2 = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].basicTripInfo.tripId = tripID2;
        // @ts-expect-error TS2532
        spotnanaTrip2.tripDetails.pnrs[0].pnrId = fake.helpers.replaceSymbols("##########");

        // Now we can trigger level2
        const tripDetails1 = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails1).to.exist;
        expect(tripDetails1?.pnrs[0]?.pnrId, "tripDetails1 has pnrID").to.exist;

        // Now we can trigger second level2
        const tripDetails2 = await Expense.triggerSpotnana(ctx, spotnanaTrip2);
        expect(tripDetails2).to.exist;
        expect(tripDetails2?.pnrs[0]?.pnrId, "tripDetails2 has pnrID").to.exist;

        const spotnanaBooking1 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails1.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking1, `spotnanaBooking1 for pnrID ${tripDetails1.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking1.tmc?.tripID, "spotnanaBooking1 for tripID").to.equal(
          spotnanaTrip.tripDetails.basicTripInfo.tripId,
        );

        const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          // @ts-expect-error TS2532
          tripDetails2.pnrs[0].pnrId,
          10,
        );
        // @ts-expect-error TS2532
        expect(spotnanaBooking2, `spotnanaBooking2 for pnrID ${tripDetails2.pnrs[0].pnrId}`).to
          .exist;
        // @ts-expect-error TS18047
        expect(spotnanaBooking2.tmc?.tripID, "spotnanaBooking2 for tripID").to.equal(
          spotnanaTrip2.tripDetails.basicTripInfo.tripId,
        );

        //Creating Level1 data
        let expense = await createExpense(ctx, hotelMerchant, cardToken, hotelExpense.amount);
        expect(expense?.ID, "hotelRental expense").to.exist;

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
          "expenseBooking should not match spotnana bookings",
        ).to.have.lengthOf(1);

        // expense should get a booking either way
        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(ctx, expense.ID, orgID, undefined, 15);
        expect(expense, "expense with booking").to.exist;
        expect(expense.fields?.travel?.booking?.ID, "expense has bookingID").to.equal(
          // @ts-expect-error TS18047
          expenseBooking.ID,
        );
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to External",
        ).to.equal("External");

        let form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        let fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
            BookingType.hotel,
          );
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          // org w/o travel feature flag does not show hotel Travel Details if expense does not have l2
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"],
            "booking.type field should exist",
          ).to.not.exist;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.not.exist;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }

        // Now we can trigger level2 and wait for that data to be added to the expense -> should resolve conflict
        const level2Data = await Expense.triggerLevel2(ctx, expense.ID, hotelLevel2);
        expect(level2Data, "level2data should exist").to.exist;
        expect(
          // @ts-expect-error TS18048
          level2Data.level2Data.hotel[0].customerServiceNumber[0],
          "level2data ticketNumber should match",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].customerServiceNumber[0]);

        // @ts-expect-error TS2322
        expense = await Expense.waitForExpenseWithBooking(
          ctx,
          expense.ID,
          orgID,
          "fields.travel.booking.transaction.hasLevel2",
          12,
        );
        expect(expense, "expense with booking").to.exist;
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.transaction.hasLevel2, "expense has level2 data").to.be
          .true;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.hotel?.[0]?.folioName,
          "expense has matching rentalAgreementNumber",
          // @ts-expect-error TS18048
        ).to.equal(hotelLevel2.hotel[0].folioName);
        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.tmc.hasTMC, "spotnana source should not have tmc").to
          .be.false;
        expect(
          // @ts-expect-error TS18048
          expense.fields.travel.booking.platform,
          "platform should be set to External",
        ).to.equal("External");

        form = await Forms.evaluateForm(ctx, {
          expenseID: expense.ID,
          expenseBody: expense,
          sections: true,
        });
        fields = getFieldsMap(form);

        if (testType === withManualMatching) {
          // With a TMC-enabled org, the user is expected to either mark as external or select a TMC booking
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isEnabled,
            "bookingDataIncomplete field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "bookingDataIncomplete field should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"]?.isVisible,
            "isNotBooking action should be visible",
          ).to.be.true;
          expect(
            fields.tripDetails?.["action.travel.isTMC"]?.isVisible,
            "Choose a different booking action should be invisible",
          ).to.be.false;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"]?.isVisible,
            "Change to external action should be invisible",
          ).to.be.false;
        } else {
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"],
            "bookingMatcher should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isNotBooking"],
            "isNotBooking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isTMC"],
            "Choose a different booking action should not exist",
          ).to.be.undefined;
          expect(
            fields.tripDetails?.["action.travel.isUnmanaged"],
            "Change to external action should not exist",
          ).to.be.undefined;
        }
      });

      //H.C.M.L1.-.S.MANYGOOD with different merchants
      it("should create hotel booking with different merchants and match to level1", async () => {
        // Generate a second identical trip with different ID values & mechant
        const spotnanaTrip2 = _.cloneDeep(spotnanaTrip);
        const tripID2 = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.basicTripInfo.tripId = tripID2;
        spotnanaTrip2.tripDetails.pnrs[0]!.pnrId = fake.helpers.replaceSymbols("##########");
        spotnanaTrip2.tripDetails.pnrs[0]!.basicTripInfo!.tripId = tripID2;

        const merchantName = getRandomMerchant(BookingType.hotel, hotelMerchant.merchantName).name;
        spotnanaTrip2.tripDetails.pnrs[0]!.pnrDetails.hotelPnr!.hotelInfo.name = merchantName;

        const tripDetails1 = await Expense.triggerSpotnana(ctx, spotnanaTrip);
        expect(tripDetails1).to.exist;
        expect(tripDetails1?.pnrs[0]?.pnrId, "tripDetails1 has pnrID").to.exist;

        const tripDetails2 = await Expense.triggerSpotnana(ctx, spotnanaTrip2);
        expect(tripDetails2).to.exist;
        expect(tripDetails2?.pnrs[0]?.pnrId, "tripDetails2 has pnrID").to.exist;
        expect(tripDetails1.pnrs[0]!.pnrDetails.hotelPnr!.hotelInfo.name).to.not.equal(
          tripDetails2.pnrs[0]!.pnrDetails.hotelPnr!.hotelInfo.name,
        );

        const spotnanaBooking1 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          tripDetails1.pnrs[0]!.pnrId!,
          10,
        );
        expect(spotnanaBooking1, `spotnanaBooking1 for pnrID ${tripDetails1.pnrs[0]!.pnrId}`).to
          .exist;
        expect(spotnanaBooking1?.tmc?.tripID, "spotnanaBooking1 for tripID").to.equal(
          spotnanaTrip.tripDetails.basicTripInfo.tripId,
        );

        const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
          ctx,
          ctx.user.orgID,
          tripDetails2.pnrs[0]!.pnrId!,
          10,
        );
        expect(spotnanaBooking2, `spotnanaBooking2 for pnrID ${tripDetails2.pnrs[0]!.pnrId}`).to
          .exist;
        expect(spotnanaBooking2!.tmc?.tripID, "spotnanaBooking2 for tripID").to.equal(
          spotnanaTrip2.tripDetails.basicTripInfo.tripId,
        );

        expect(
          spotnanaBooking1!.transaction.merchantID,
          "bookings should have different merchants",
        ).to.not.equal(spotnanaBooking2!.transaction.merchantID);

        //Creating Level1 data
        let expense: IExpense | null = await createExpense(
          ctx,
          hotelMerchant,
          cardToken,
          hotelExpense.amount,
        );
        expect(expense?.ID, "hotelRental expense").to.exist;

        const expenseBooking = await Expense.waitForBookingWithExpenseID(
          ctx,
          ctx.user.orgID,
          expense.ID,
          12,
        );
        expect(expenseBooking!.expenseID, "booking expenseID").to.equal(expense.ID);
        expect(
          expenseBooking!.sourceIDs,
          "expenseBooking should match spotnana bookings",
        ).to.have.lengthOf(2);

        // expense should get a booking either way
        expense = await Expense.waitForExpenseWithBooking(ctx, expense.ID, orgID, undefined, 15);
        expect(expense, "expense with booking").to.exist;
        expect(expense?.fields?.travel?.booking?.ID, "expense has bookingID").to.equal(
          expenseBooking!.ID,
        );
        expect(
          expense?.fields?.travel?.booking?.platform,
          "platform should be set to Spotnana",
        ).to.equal("Spotnana");
      });
    });
  },
  { timeout: 80000 },
);
