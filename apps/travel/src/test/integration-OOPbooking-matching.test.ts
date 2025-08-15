import * as _ from "lodash";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  BookingDataSource,
  BookingType,
  Forms,
  Merchants,
  Users,
  type IExpense,
} from "@core/center-sdk";
import { FeatureTogglesV2, Services, Utils, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance, stringifyMongo } from "@core/mongo";
import { Expect } from "@core/test-utils";

import { BookingMatcher } from "../BookingMatcher";
import { MongoBooking } from "../MongoBooking";
import { MongoBookingSource } from "../MongoBookingSource";
import Expense from "./Expense";
import { createExpense, createMerchant, getRandomMerchant } from "./integration-utils";
import { rootUser, ctx as vanillaCtx } from "./setup-legacy-tests";
import { cascadeDeleteBooking, getFieldsMap } from "./utils";

// Just a variable to standardize the various Utils.wait() calls below
const sleepDuration = 5000;
const testType = "oopMatching";

// See list of expected toggles here: https://ctrid-my.sharepoint.com/:x:/g/personal/stephen_getcenter_com/EUphJGGNglBOoQ36xdcibSIB-EfVHtElFpaUSxs4QI4kcQ?e=94M64F
const expectedToggles = {
  // Should be Spotnana org
  orgID: "9136c7f0-180f-46ea-9047-d239ae953de6",
  enabled: ["forms.travel.bookingMatching", "web.ui.travel.TMC", "web.ui.travel.details"],
  disabled: [],
};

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

describe(
  "Matching OOP expenses",
  {
    retry: 2,
    // FIXME This suite of tests currently fails because we have too much messy data in `stage` that interferes with test data.
    skip: true,
  },
  () => {
    let config;
    let orgID;
    let cardToken;
    let spenderUserID;
    let mongoBooking = new MongoBooking(ctx);
    let mongoBookingSource;
    let userSP: IUser;
    let userCR: IUser;
    let actions;
    let isBookingAction;
    const bookingTypes = [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel];

    beforeAll(async () => {
      mongoBookingSource = new MongoBookingSource(ctx);
      config = await ctx.queryConfig("test/trip-booking-matching-tests-config");
      Expect.exists(config[testType], `config.${testType}`);
      config = config[testType];

      ({ cardToken } = config);
      Expect.exists(cardToken, "cardToken");

      // Grab info about the spender who "owns" the card we'll be using for tests
      const allowedCards = await Expense.getAllowedSyntheticCards(ctx);
      expect(allowedCards[cardToken], `cardToken ${cardToken} is valid for synthetic expenses`).to
        .exist;
      // @ts-expect-error TS2532
      spenderUserID = allowedCards[cardToken].userID;
      expect(spenderUserID, "looked-up spenderUserID").to.exist;
      // @ts-expect-error TS2532
      ({ orgID } = allowedCards[cardToken]);
      expect(orgID, "orgID should match test expectations").to.equal(expectedToggles.orgID);
      ctx.user.orgID = orgID;
      userCR = ctx.user;
      const spender = await Users.getByID_private(spenderUserID, ctx);
      if (!spender) {
        throw new Error(`User not found. ID: ${spenderUserID}`);
      }

      userSP = spender;

      for (const toggle of expectedToggles.enabled) {
        const hasToggle = await FeatureTogglesV2.orgHasToggle(orgID, toggle, ctx);
        expect(hasToggle, `org ${orgID} should have toggle ${toggle}`).to.be.true;
      }
      for (const toggle of expectedToggles.disabled as string[]) {
        const hasToggle = await FeatureTogglesV2.orgHasToggle(orgID, toggle, ctx);
        expect(hasToggle, `org ${orgID} should not have toggle ${toggle}`).to.be.false;
      }

      actions = await Forms.getActionsByOrg(ctx, orgID);
      expect(actions, "looked-up actions").to.exist;

      isBookingAction = _.find(actions, (action) => {
        return action.property === "action.travel.isBooking";
      });
    });

    beforeEach(async () => {
      // Ensure we have at least one non-travel expense in the mix, just to add some chaos
      const expense = await createExpense(ctx, createMerchant(), cardToken);
      expect(expense).to.exist;
      expect(expense?.ID, "non-travel expense").to.exist;
    });

    afterEach(async () => {
      // Consider setting this to true before deploying to ... (where?)
      const hardDelete = false;
      ctx.user = userCR;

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
    });

    afterAll(async () => {
      // something failed, but we need to clean up or it will cascade to future runs
      if (!_.isNil(mongoBooking) || !_.isNil(mongoBookingSource)) {
        await MongoInstance.close();
        // @ts-expect-error TS2322
        mongoBooking = undefined;
        mongoBookingSource = undefined;
      }
    });

    for (const type of bookingTypes) {
      describe("Generic", () => {
        it("should have non-travel expense", () => {
          // The `createExpense` method calls "get" so we know it worked if we have an ID
          expect(Expense.expenseIDs).to.have.length.greaterThan(0);
        });
      });

      describe(`OOP ${type}`, () => {
        //*.O.M.-.-.S.PERFECT
        it(`${type} OOP with spotnana booking PERFECT match`, async () => {
          if (type === BookingType.airfare || type === BookingType.vehicleRental) {
            // trigger spotnana
            const body = {
              userID: spenderUserID,
              cardReferenceID: cardToken,
              isOOP: true,
              bookingType: type,
              scenario: "perfect",
            };
            const { synthExpense, spotnanaData } = await Expense.createBookingData(
              ctx,
              body,
              ctx.user.orgID,
            );
            ctx.user = userSP;

            const spotnanaBooking = await Expense.waitForBookingWithPnrID(
              ctx,
              ctx.user.orgID,
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrId,
              10,
            );
            expect(
              spotnanaBooking,
              // @ts-expect-error TS2532
              `spotnanaBooking for pnrID ${spotnanaData.tripDetails.pnrs[0].pnrId} should exist`,
            ).to.exist;

            // create oop
            // @ts-expect-error TS2322
            let expense: IExpense = await Expense.createOOP(ctx, synthExpense, ctx.user.orgID);
            expect(expense?.ID, "oop expense should be created").to.exist;
            const merchant = _.get(
              // @ts-expect-error TS2345
              await Merchants.getMerchantByMCC(ctx, synthExpense.mcc, synthExpense.merchantName),
              "items",
            );

            expense = await Expense.updateExpense(
              expense.ID,
              ctx.user.orgID,
              // @ts-expect-error TS2532
              { merchantID: merchant[0].ID },
              ctx,
            );
            const bookingID = expense.fields?.travel?.booking?.ID;
            expect(bookingID).to.exist;
            expect(expense.hasTravelRelatedMerchant, "expense should be marked as travel").to.be
              .true;
            // @ts-expect-error TS18048
            expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
              type,
            );
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.sourceIDs,
              "expenseBooking should have only 1 source",
            ).to.have.lengthOf(1);
            let expenseBooking = await Expense.waitForBookingWithExpenseID(
              ctx,
              ctx.user.orgID,
              expense.ID,
            );
            // @ts-expect-error TS18047
            expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
            expect(
              // @ts-expect-error TS18047
              expenseBooking.sourceIDs,
              "expenseBooking should not match any existing bookings",
            ).to.have.lengthOf(1);

            // find matches & attach to expense
            // TODO: matching is being handled by clients - should be updated once CV3-23903 is done
            // @ts-expect-error TS2345
            const bookingMatches = await Expense.findSpotnanaMatches(ctx, bookingID);
            expect(bookingMatches.matches, "should find only 1 spotnana matching").to.have.lengthOf(
              1,
            );
            expect(bookingMatches.matchType, "should find perfect spotnana matching").to.equal(
              "perfect",
            );
            const update = [
              {
                op: "add",
                path: "/expenseID",
                value: expense.ID,
              },
            ];
            // @ts-expect-error TS2532
            await Expense.selectBooking(ctx, expense.ID, update, bookingMatches.matches[0].ID);
            expenseBooking = await Expense.waitForBookingWithExpenseID(
              ctx,
              ctx.user.orgID,
              expense.ID,
            );
            // @ts-expect-error TS18047
            expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
            expect(
              // @ts-expect-error TS18047
              expenseBooking.sourceIDs,
              "expenseBooking should include user + spotnana",
            ).to.have.lengthOf(2);
            // @ts-expect-error TS18047
            expect(expenseBooking.tmc.isLocked, "spotnana source should not lock").to.be.false;
            expense = await Expense.get(ctx, expense.ID, ctx.user.orgID);
            // @ts-expect-error TS18048
            expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
              type,
            );
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.sourceIDs,
              " spotnana should project to expense",
            ).to.have.lengthOf(2);
            // @ts-expect-error TS18048
            expect(expense.fields.travel.booking.tmc.hasTMC, "should have tmc").to.be.true;
            // @ts-expect-error TS18048
            const spotnanaSource = expense.fields.travel.booking.sourceIDs.find(
              (e) => e.sourceName === BookingDataSource.spotnana,
            );
            expect(spotnanaSource, " spotnana should be projected on expense").to.exist;
            // @ts-expect-error TS18048
            expect(spotnanaSource.locked, "spotnana source shouldn't be locked").to.be.false;

            if (type === BookingType.airfare) {
              expect(
                // @ts-expect-error TS18048
                expense.fields.travel.booking.airfare[0].ticketNumber,
                "expense booking data ticketNumber should match",
              ).to.equal(
                // @ts-expect-error TS2532
                spotnanaData.tripDetails.pnrs[0].pnrDetails.airPnr.ticketInfos[0].ticketNumber,
              );
            } else if (type === BookingType.vehicleRental) {
              expect(
                // @ts-expect-error TS18048
                expense.fields.travel.booking.vehicleRental[0].rentalAgreementNumber,
                "expense booking data rental agreement numbers should match",
              ).to.equal(
                // @ts-expect-error TS2532
                spotnanaData.tripDetails.pnrs[0].pnrDetails.carPnr.carReservationDetails
                  .vendorConfirmationId,
              );
            }

            const form = await Forms.evaluateForm(ctx, {
              expenseID: expense.ID,
              expenseBody: expense,
              sections: true,
            });
            const fields = getFieldsMap(form);
            expect(
              fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
              "booking.type field should not be enabled",
            ).to.be.false;
            expect(
              fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
              "booking.type field should be visible",
            ).to.be.true;
            expect(fields.bookingDetails?.["fields.travel.booking.type"]?.values[0].ID).to.equal(
              type,
            );
            expect(
              fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
              "booking.platform field should not be enabled",
            ).to.be.false;
            expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
            expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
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
              "Change to external action should be svisible",
            ).to.be.true;
          }
        });

        // no match
        it(`${type} OOP with spotnana booking with the same data except merchant `, async () => {
          if (type === BookingType.hotel || type === BookingType.vehicleRental) {
            // trigger spotnana
            const body = {
              userID: spenderUserID,
              cardReferenceID: cardToken,
              isOOP: true,
              bookingType: type,
              scenario: "good",
            };
            const { synthExpense, spotnanaData } = await Expense.createBookingData(
              ctx,
              body,
              ctx.user.orgID,
            );

            const merchantName = getRandomMerchant(type, synthExpense.merchantName).name;

            const spotnanaData2 = _.cloneDeep(spotnanaData);
            const tripID = fake.helpers.replaceSymbols("##########");
            const pnrID = fake.helpers.replaceSymbols("##########");
            spotnanaData2.tripDetails.basicTripInfo.tripId = tripID;
            spotnanaData2.tripDetails.pnrs[0]!.basicTripInfo!.tripId = tripID;
            spotnanaData2.tripDetails.pnrs[0]!.pnrId = pnrID;
            if (type === BookingType.vehicleRental) {
              spotnanaData2.tripDetails.pnrs[0]!.pnrDetails.carPnr!.carDetails.carVendor!.name =
                merchantName;
            } else {
              spotnanaData2.tripDetails.pnrs[0]!.pnrDetails.hotelPnr!.hotelInfo.name = merchantName;
            }
            const tripDetails = await Expense.triggerSpotnana(ctx, spotnanaData2);
            expect(tripDetails, "booking with different merchant should be created").to.exist;
            expect(tripDetails.pnrs[0]?.pnrId, "tripDetails has pnrID").to.exist;

            ctx.user = userSP;
            const spotnanaBooking = await Expense.waitForBookingWithPnrID(
              ctx,
              ctx.user.orgID,
              spotnanaData.tripDetails.pnrs[0]!.pnrId!,
              10,
            );
            expect(
              spotnanaBooking,
              `spotnanaBooking for pnrID ${spotnanaData.tripDetails.pnrs[0]!.pnrId} should exist`,
            ).to.exist;

            const spotnanaBooking2 = await Expense.waitForBookingWithPnrID(
              ctx,
              ctx.user.orgID,
              pnrID,
              10,
            );
            expect(
              spotnanaBooking2,
              `spotnanaBooking for pnrID ${pnrID} with different merchant should exist`,
            ).to.exist;

            // create oop
            let expense: IExpense | null = await Expense.createOOP(
              ctx,
              synthExpense,
              ctx.user.orgID,
            );
            expect(expense?.ID, "oop expense should be created").to.exist;
            const merchant = _.get(
              await Merchants.getMerchantByMCC(ctx, synthExpense.mcc!, synthExpense.merchantName!),
              "items",
            );

            expense = await Expense.updateExpense(
              expense!.ID,
              ctx.user.orgID,
              { merchantID: merchant[0]!.ID },
              ctx,
            );
            const bookingID = expense!.fields?.travel?.booking?.ID;
            expect(bookingID).to.exist;
            expect(expense?.hasTravelRelatedMerchant, "expense should be marked as travel").to.be
              .true;
            expect(
              expense?.fields?.travel?.booking?.type,
              "should have correct booking type",
            ).to.equal(type);
            expect(
              expense?.fields?.travel?.booking?.sourceIDs,
              "expenseBooking should have only 1 source",
            ).to.have.lengthOf(1);
            const expenseBooking = await Expense.waitForBookingWithExpenseID(
              ctx,
              ctx.user.orgID,
              expense!.ID,
            );
            expect(expenseBooking?.expenseID, "booking expenseID").to.equal(expense!.ID);
            expect(
              expenseBooking?.sourceIDs,
              "expenseBooking should not match any existing bookings",
            ).to.have.lengthOf(1);

            // find matches & attach to expense
            // TODO: matching is being handled by clients - should be updated once CV3-23903 is done
            const bookingMatches = await Expense.findSpotnanaMatches(ctx, bookingID!);
            expect(bookingMatches.matches, "should find only 1 spotnana matching").to.have.lengthOf(
              1,
            );
            expect(bookingMatches.matchType, "should find good spotnana matching").to.equal("good");
          }
        });

        //*.O.M.-.-.S.GOOD
        it(`${type} OOP with spotnana booking GOOD match`, async () => {
          // trigger spotnana
          const body = {
            userID: spenderUserID,
            cardReferenceID: cardToken,
            isOOP: true,
            bookingType: type,
            scenario: "good",
          };
          const { synthExpense, spotnanaData } = await Expense.createBookingData(
            ctx,
            body,
            ctx.user.orgID,
          );
          ctx.user = userSP;
          const spotnanaBooking = await Expense.waitForBookingWithPnrID(
            ctx,
            ctx.user.orgID,
            // @ts-expect-error TS2532
            spotnanaData.tripDetails.pnrs[0].pnrId,
            10,
          );
          expect(
            spotnanaBooking,
            // @ts-expect-error TS2532
            `spotnanaBooking for pnrID ${spotnanaData.tripDetails.pnrs[0].pnrId} should exist`,
          ).to.exist;

          // create oop
          let expense = await Expense.createOOP(ctx, synthExpense, ctx.user.orgID);
          Expect.exists(expense?.ID, "oop expense should be created");
          const merchant = _.get(
            // @ts-expect-error TS2345
            await Merchants.getMerchantByMCC(ctx, synthExpense.mcc, synthExpense.merchantName),
            "items",
          );

          expense = await Expense.updateExpense(
            expense.ID,
            ctx.user.orgID,
            // @ts-expect-error TS18047
            { merchantID: merchant[0].ID },
            ctx,
          );
          Expect.exists(expense?.ID);
          // @ts-expect-error TS18047
          const bookingID = expense.fields.travel.booking.ID;
          expect(bookingID).to.exist;
          expect(expense.hasTravelRelatedMerchant, "expense should be marked as travel").to.be.true;
          // @ts-expect-error TS18047
          expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
            type,
          );
          expect(
            // @ts-expect-error TS18047
            expense.fields.travel.booking.sourceIDs,
            "expenseBooking should have only 1 source",
          ).to.have.lengthOf(1);
          let expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should not match any existing bookings",
          ).to.have.lengthOf(1);

          // find matches & verify matcher
          const bookingMatches = await Expense.findSpotnanaMatches(ctx, bookingID);
          expect(bookingMatches.matches, "should find only 1 spotnana matching").to.have.lengthOf(
            1,
          );
          expect(bookingMatches.matchType, "should find good spotnana matching").to.equal("good");
          let form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          let fields = getFieldsMap(form);
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible).to.be
            .true;

          // booking selected
          const update = [
            {
              op: "add",
              path: "/expenseID",
              value: expense.ID,
            },
          ];

          // @ts-expect-error TS18047
          await Expense.selectBooking(ctx, expense.ID, update, bookingMatches.matches[0].ID);
          expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            expense.ID,
          );

          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should include user + spotnana",
          ).to.have.lengthOf(2);
          // @ts-expect-error TS18047
          expect(expenseBooking.tmc.isLocked, "spotnana source should not lock").to.be.false;

          // verify expense has spotnana
          await Utils.wait(sleepDuration);
          expense = await Expense.get(ctx, expense.ID, ctx.user.orgID);
          Expect.exists(expense?.ID);
          // @ts-expect-error TS18048
          expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
            type,
          );
          expect(
            // @ts-expect-error TS18048
            expense.fields.travel.booking.sourceIDs,
            " spotnana should project to expense",
          ).to.have.lengthOf(2);
          // @ts-expect-error TS18048
          expect(expense.fields.travel.booking.tmc.hasTMC, "should have tmc").to.be.true;
          if (type === BookingType.airfare) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.airfare[0].ticketNumber,
              "expense booking data ticketNumber should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.airPnr.ticketInfos[0].ticketNumber,
            );
          } else if (type === BookingType.vehicleRental) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.vehicleRental[0].rentalAgreementNumber,
              "expense booking data rental agreement numbers should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.carPnr.carReservationDetails
                .vendorConfirmationId,
            );
          } else if (type === BookingType.hotel) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.hotel[0].folioName,
              "expense booking data rental agreement numbers should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.hotelPnr.reservationInfo.bookingInfo
                .vendorConfirmationNumber,
            );
          }

          // @ts-expect-error TS18048
          const spotnanaSource = expense.fields.travel.booking.sourceIDs.find(
            (e) => e.sourceName === BookingDataSource.spotnana,
          );
          expect(spotnanaSource, " spotnana should be projected on expense").to.exist;
          // @ts-expect-error TS18048
          expect(spotnanaSource.locked, "spotnana source shouldn't be locked").to.be.false;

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
            type,
          );
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
          expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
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
        });

        //*.O.M.-.-.S.MANYGOOD
        it(`${type} OOP with spotnana booking MANY GOOD matches`, async () => {
          // trigger spotnana
          const body = {
            userID: spenderUserID,
            cardReferenceID: cardToken,
            isOOP: true,
            bookingType: type,
            scenario: "manyGoodBookings",
          };
          const { synthExpense, spotnanaData } = await Expense.createBookingData(
            ctx,
            body,
            ctx.user.orgID,
          );
          ctx.user = userSP;
          const spotnanaBooking = await Expense.waitForBookingWithPnrID(
            ctx,
            ctx.user.orgID,
            // @ts-expect-error TS2532
            spotnanaData.tripDetails.pnrs[0].pnrId,
            10,
          );
          expect(
            spotnanaBooking,
            // @ts-expect-error TS2532
            `spotnanaBooking for pnrID ${spotnanaData.tripDetails.pnrs[0].pnrId} should exist`,
          ).to.exist;

          // create oop
          let expense = await Expense.createOOP(ctx, synthExpense, ctx.user.orgID);
          expect(expense?.ID, "oop expense should be created").to.exist;
          const merchant = _.get(
            // @ts-expect-error TS2345
            await Merchants.getMerchantByMCC(ctx, synthExpense.mcc, synthExpense.merchantName),
            "items",
          );

          expense = await Expense.updateExpense(
            // @ts-expect-error TS18047
            expense.ID,
            ctx.user.orgID,
            // @ts-expect-error TS18047
            { merchantID: merchant[0].ID },
            ctx,
          );
          // @ts-expect-error TS18047
          const bookingID = expense.fields.travel.booking.ID;
          expect(bookingID).to.exist;
          // @ts-expect-error TS18047
          expect(expense.hasTravelRelatedMerchant, "expense should be marked as travel").to.be.true;
          // @ts-expect-error TS18047
          expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
            type,
          );
          expect(
            // @ts-expect-error TS18047
            expense.fields.travel.booking.sourceIDs,
            "expenseBooking should have only 1 source",
          ).to.have.lengthOf(1);
          let expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            // @ts-expect-error TS18047
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should not match any existing bookings",
          ).to.have.lengthOf(1);

          // find matches & verify matcher
          const bookingMatches = await Expense.findSpotnanaMatches(ctx, bookingID);
          expect(bookingMatches.matches, "should find 2 spotnana matching").to.have.lengthOf(2);
          expect(bookingMatches.matchType, "should find good spotnana matching").to.equal("good");
          let form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          let fields = getFieldsMap(form);
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible).to.be
            .true;
          const matchIndex = bookingMatches.matches.findIndex((e) => {
            if (type === BookingType.airfare) {
              return (
                // @ts-expect-error TS18048
                e.airfare[0].ticketNumber ===
                // @ts-expect-error TS2532
                spotnanaData.tripDetails.pnrs[0].pnrDetails.airPnr.ticketInfos[0].ticketNumber
              );
            } else if (type === BookingType.vehicleRental) {
              return (
                // @ts-expect-error TS18048
                e.vehicleRental[0].rentalAgreementNumber ===
                // @ts-expect-error TS2532
                spotnanaData.tripDetails.pnrs[0].pnrDetails.carPnr.carReservationDetails
                  .vendorConfirmationId
              );
            } else if (type === BookingType.hotel) {
              return (
                // @ts-expect-error TS18048
                e.hotel[0].folioName ===
                // @ts-expect-error TS2532
                spotnanaData.tripDetails.pnrs[0].pnrDetails.hotelPnr.reservationInfo.bookingInfo
                  .vendorConfirmationNumber
              );
            }
            throw new Error("Should not be here!");
          });

          // select booking
          const update = [
            {
              op: "add",
              path: "/expenseID",
              // @ts-expect-error TS18047
              value: expense.ID,
            },
          ];

          Expect.exists(expense);
          Expect.exists(
            bookingMatches.matches[matchIndex],
            `bookingMatches.matches[${matchIndex}]`,
          );
          await Expense.selectBooking(
            ctx,
            expense.ID,
            update,
            bookingMatches.matches[matchIndex]?.ID,
          );
          expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should include user + spotnana",
          ).to.have.lengthOf(2);
          // @ts-expect-error TS18047
          expect(expenseBooking.tmc.isLocked, "spotnana source should not lock").to.be.false;

          // verify expense has spotnana
          await Utils.wait(sleepDuration);
          expense = await Expense.get(ctx, expense.ID, ctx.user.orgID);
          // @ts-expect-error TS18048
          expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
            type,
          );
          expect(
            // @ts-expect-error TS18048
            expense.fields.travel.booking.sourceIDs,
            " spotnana should project to expense",
          ).to.have.lengthOf(2);
          // @ts-expect-error TS18048
          expect(expense.fields.travel.booking.tmc.hasTMC, "should have tmc").to.be.true;
          if (type === BookingType.airfare) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.airfare[0].ticketNumber,
              "expense booking data ticketNumber should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.airPnr.ticketInfos[0].ticketNumber,
            );
          } else if (type === BookingType.vehicleRental) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.vehicleRental[0].rentalAgreementNumber,
              "expense booking data rental agreement numbers should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.carPnr.carReservationDetails
                .vendorConfirmationId,
            );
          } else if (type === BookingType.hotel) {
            expect(
              // @ts-expect-error TS18048
              expense.fields.travel.booking.hotel[0].folioName,
              "expense booking data rental agreement numbers should match",
            ).to.equal(
              // @ts-expect-error TS2532
              spotnanaData.tripDetails.pnrs[0].pnrDetails.hotelPnr.reservationInfo.bookingInfo
                .vendorConfirmationNumber,
            );
          }
          // @ts-expect-error TS18048
          const spotnanaSource = expense.fields.travel.booking.sourceIDs.find(
            (e) => e.sourceName === BookingDataSource.spotnana,
          );
          expect(spotnanaSource, " spotnana should be projected on expense").to.exist;
          // @ts-expect-error TS18048
          expect(spotnanaSource.locked, "spotnana source shouldn't be locked").to.be.false;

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
            type,
          );
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]).to.be.undefined;
          expect(fields.bookingDetails?.["message.travel.waitForL2Airfare"]).to.be.undefined;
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
        });

        //*.O.E
        it(`${type} OOP with travel-related merchant and without Spotnana data`, async () => {
          // trigger spotnana
          const body = {
            userID: spenderUserID,
            cardReferenceID: cardToken,
            isOOP: true,
            bookingType: type,
            scenario: "none",
          };
          const { synthExpense /* , spotnanaData */ } = await Expense.createBookingData(
            ctx,
            body,
            ctx.user.orgID,
          );
          ctx.user = userSP;

          // create oop
          let expense = await Expense.createOOP(ctx, synthExpense, ctx.user.orgID);
          Expect.exists(expense?.ID, "oop expense should be created");
          const merchant = _.get(
            // @ts-expect-error TS2345
            await Merchants.getMerchantByMCC(ctx, synthExpense.mcc, synthExpense.merchantName),
            "items",
          );

          expense = await Expense.updateExpense(
            expense.ID,
            ctx.user.orgID,
            // @ts-expect-error TS18047
            { merchantID: merchant[0].ID },
            ctx,
          );
          Expect.exists(expense?.ID);
          // @ts-expect-error TS18047
          const bookingID = expense.fields.travel.booking.ID;
          expect(bookingID).to.exist;
          expect(expense.hasTravelRelatedMerchant, "expense should be marked as travel").to.be.true;
          // @ts-expect-error TS18047
          expect(expense.fields.travel.booking.type, "should have correct booking type").to.equal(
            type,
          );
          expect(
            // @ts-expect-error TS18047
            expense.fields.travel.booking.sourceIDs,
            "expenseBooking should have only 1 source",
          ).to.have.lengthOf(1);
          let expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should not match any existing bookings",
          ).to.have.lengthOf(1);

          // shouldn't find any spotnana matches
          const bookingMatches = await Expense.findSpotnanaMatches(ctx, bookingID);
          expect(bookingMatches.matches, "should not find spotnana matching").to.have.lengthOf(0);
          expect(bookingMatches.matchType, "should find none spotnana matching").to.equal("none");
          let form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          let fields = getFieldsMap(form);
          expect(fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible).to.be
            .true;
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

          // select external
          const update = [
            {
              op: "add",
              path: "/isUnmanaged",
              value: true,
            },
          ];
          await Expense.selectBooking(ctx, expense.ID, update);
          expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should include user source only",
          ).to.have.lengthOf(1);
          // @ts-expect-error TS18047
          expect(expenseBooking.tmc.hasTMC, "should not have tmc").to.be.false;
          // @ts-expect-error TS18047
          expect(expenseBooking.platform, "should be marked as external").to.equal("External");

          form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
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
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
            "booking.platform field should field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["message.travel.bookingDataIncomplete"]?.isVisible,
            "matcher should be invisible",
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
            "Change to external action should not be visible",
          ).to.be.false;

          const travelFields =
            type === BookingType.airfare
              ? fields.airfareDetails
              : BookingType.vehicleRental
                ? fields.carDetails
                : fields.lodgingDetails;
          expect(travelFields, `${type} section should exist`).to.exist;
        });

        // *.O
        it(`${type} OOP: expense without travel-related merchant but is turned to a booking`, async () => {
          // trigger spotnana
          const synthExpense = {
            merchantID: "00f16b92-8f2e-41c3-bb47-f5f4dd2894af",
            amount: fake.number.int({ min: 1, max: 9999 }),
            isOOP: true,
          };
          ctx.user = userSP;

          // create oop
          const expense = await Expense.createOOP(ctx, synthExpense, ctx.user.orgID);
          expect(expense?.ID, "oop expense should be created").to.exist;
          // @ts-expect-error TS18047
          expect(expense.hasTravelRelatedMerchant, "expense should not be marked as travel").to.be
            .undefined;
          // @ts-expect-error TS18047
          expect(expense.fields?.travel?.booking?.ID, "booking should not exist").to.be.undefined;

          let form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          let fields = getFieldsMap(form);
          expect(fields.tripDetails, "should not have travel section").to.be.empty;

          // select isBooking action
          await Forms.runAction(ctx, {
            actionID: isBookingAction.ID,
            // @ts-expect-error TS18047
            body: { ID: expense.ID },
          });
          form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          fields = getFieldsMap(form);
          expect(fields.tripDetails, "travel details section should be visible").to.exist;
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
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should be enabled",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(fields.airfareDetails, "airfare section should be empty").to.be.empty;

          // select travel type
          const update = [
            {
              op: "replace",
              path: "/type",
              value: type,
            },
          ];
          // @ts-expect-error TS18047
          await Expense.selectBooking(ctx, expense.ID, update);
          const expenseBooking = await Expense.waitForBookingWithExpenseID(
            ctx,
            ctx.user.orgID,
            // @ts-expect-error TS18047
            expense.ID,
          );
          // @ts-expect-error TS18047
          expect(expenseBooking.type, "should have correct type").to.equal(type);
          // @ts-expect-error TS18047
          expect(expenseBooking.expenseID, "booking expenseID").to.equal(expense.ID);
          expect(
            // @ts-expect-error TS18047
            expenseBooking.sourceIDs,
            "expenseBooking should include user source only",
          ).to.have.lengthOf(1);
          // @ts-expect-error TS18047
          expect(expenseBooking.tmc.hasTMC, "should not have tmc").to.be.false;
          // @ts-expect-error TS18047
          expect(expenseBooking.platform, "should be marked as external").to.equal("External");

          form = await Forms.evaluateForm(ctx, {
            expenseID: expense?.ID,
            expenseBody: expense,
            sections: true,
          });
          fields = getFieldsMap(form);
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
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isEnabled,
            "booking.type field should not be enabled",
          ).to.be.false;
          expect(
            fields.bookingDetails?.["fields.travel.booking.type"]?.isVisible,
            "booking.type field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isVisible,
            "booking.platform field should field should be visible",
          ).to.be.true;
          expect(
            fields.bookingDetails?.["fields.travel.booking.platform"]?.isEnabled,
            "booking.platform field should not be enabled",
          ).to.be.false;
          const travelFields =
            type === BookingType.airfare
              ? fields.airfareDetails
              : BookingType.vehicleRental
                ? fields.carDetails
                : fields.lodgingDetails;
          expect(travelFields, `${type} section should exist`).to.exist;
        });
      });
    }
  },
);
