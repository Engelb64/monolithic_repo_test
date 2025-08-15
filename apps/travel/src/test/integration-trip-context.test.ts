import * as _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { BookingType, type IExpense } from "@core/center-sdk";
import { Services, Utils } from "@core/common";
import { fake } from "@core/fake-data";
import { MongoInstance } from "@core/mongo";

import Expense from "./Expense";
import { createExpense, createMerchant, getTravelExpense } from "./integration-utils";
import { ctx, rootUser } from "./setup-legacy-tests";
import { cleanupBookingsUtils } from "./utils";

// re-seed for random
fake.seed();
const [AIRFARE_INDEX, CAR_INDEX, HOTEL_INDEX, NON_TRAVEL_INDEX] = [0, 1, 2, 3];

const travelMerchants = [
  createMerchant(BookingType.airfare),
  createMerchant(BookingType.vehicleRental),
  createMerchant(BookingType.hotel),
];

// NOTE: this may need to change as we get more sophisticated to binding trip context
const nonTravelMerchant = [createMerchant()];

// form assertions
const assertFormHasTravelFields = (form) => {
  expect(form, "form").to.exist;
  expect(form.fields, "form.fields").to.exist;
  expect(Array.isArray(form.fields), "form.fields isArray").to.be.true;
  // assert existence of Trip Details section
  const tripDetailsSection = form.fields.find((item) => item.name === "Trip Details");
  expect(tripDetailsSection, "Trip Detials Section").to.exist;
  const travelFields = _.keyBy(tripDetailsSection.fields, "property");
  // assert existence of travelerID
  const travelerID = travelFields["fields.travel.travelerID"];
  expect(travelerID, "travelID field").to.exist;
  // assert existence of isTrip
  const isTrip = travelFields["fields.travel.isTrip"];
  return { isTrip, travelerID };
};

type ITripContextConfig = {
  cardToken: string;
  orgID: string;
};

describe(
  "Trip Context",
  {
    timeout: 200_000,
    retry: 2,
    //Skipping Trip Context for now, this set of features are not part of the travel GA release.
    skip: true,
  },
  () => {
    // list of expense we've created so we can clean up after ourselves
    // add to list as soon as create
    const expenses: string[] = [];
    // list of bookingIDs for clean-up, add as we get them
    let bookingIDs = [];
    let bookingSourceIDs = [];

    // function to help in clean-up
    const addBookingIDsForCleanup = (bookings = []) => {
      bookings.forEach((booking) => {
        // @ts-expect-error TS2345
        bookingIDs.push(booking.ID);
        // @ts-expect-error TS2339
        booking.sourceIDs.forEach((sourceID) => {
          // @ts-expect-error TS2345
          bookingSourceIDs.push(sourceID.sourceID.ID);
        });
      });
    };

    const assertABookingIsCreated = (bookings, expenseID) => {
      addBookingIDsForCleanup(bookings);
      expect(bookings, "bookings").to.exist;
      expect(Array.isArray(bookings), "booking isArray").to.be.true;
      expect(bookings, "# of bookings").lengthOf(1);
      expect(bookings[0].expenseID, "booking belongs to expense").to.be.equal(expenseID);
    };

    // helper to clean up bookings
    const cleanupBookings = async () => {
      await cleanupBookingsUtils(ctx, bookingSourceIDs, bookingIDs);
      bookingSourceIDs = [];
      bookingIDs = [];
    };

    let orgID: string;
    let cardToken: string;
    beforeAll(async () => {
      ctx.user = rootUser;
      ctx.env = "stage";
      ctx.params = {
        LambdaServiceRequest: Services.LambdaServiceRequest,
        MongoInstance: new MongoInstance(ctx, "Center"),
        IsIntegrationTest: true,
      };

      const config = await ctx.queryConfig<ITripContextConfig>("test/trip-context-tests-config");
      expect(config, "config").to.exist;
      ({ cardToken, orgID } = config!);
      expect(cardToken, "cardToken").to.exist;
      expect(orgID, "orgID").to.exist;

      ctx.user.orgID = orgID; // should be spotnana-stage org

      // this could be moved down into 'Travel Related' describe, but being as we spend alot of time
      // waiting for messages to propagate seems like sooner is better.
      for (const merch of travelMerchants) {
        // Setting minimum amount to prevent "misc" bookings
        // @ts-expect-error TS2345
        const expense = await createExpense(ctx, merch, cardToken, null, 10000);
        expect(expense).to.exist;
        expect(expense.ID).to.exist;
        expenses.push(expense.ID);
      }

      // this could be moved down into 'Non-Travel Related' describe, but being as we spend alot of time
      // waiting for messages to propagate seems like sooner is better.
      for (const merch of nonTravelMerchant) {
        const expense = await createExpense(ctx, merch, cardToken);
        expect(expense).to.exist;
        expect(expense.ID).to.exist;
        expenses.push(expense.ID);
      }
    });

    afterAll(async () => {
      ctx.user = rootUser;
      ctx.user.orgID = orgID;
      ctx.env = "stage";
      // clean-up after self
      for (const expID of expenses) {
        try {
          await Expense.remove(expID, orgID, ctx);
        } catch (e) {
          console.log(`error cleaning up ${expID}`, e);
        }
      }
      await MongoInstance.close();
    });

    describe("Travel Related", () => {
      beforeAll(async () => {
        // travel related most sensitive to set up time
        await Utils.wait(20000);
      });

      afterAll(async () => {
        await cleanupBookings();
      });

      it("should have expenses under test", async () => {
        let atLeastOne = false;
        for (let i = 0; i < travelMerchants.length; i++) {
          const expID = expenses[i];
          // @ts-expect-error TS2345
          const expense = await Expense.get(ctx, expID, orgID);
          expect(expense, expID).to.exist;
          atLeastOne = true;
        }
        expect(atLeastOne, "atleast one expense").to.be.true;
      });

      describe("Airfare Expenses", () => {
        let airfareExpenseID;
        beforeAll(() => {
          airfareExpenseID = expenses[AIRFARE_INDEX];
        });

        it("should decorate an airfare travel expense with isTravelRelated", async () => {
          const expense = await getTravelExpense(airfareExpenseID, orgID, ctx);

          expect(expense?.fields?.travel?.isTravelRelated, "isTravelRelated").to.be.true;
        });

        it("should have a form with travel related fields", async () => {
          // get form for the expense
          const form = await Expense.evaluateForm(airfareExpenseID, orgID, ctx);
          assertFormHasTravelFields(form);
        });

        // NOTE: at this point booking is created but not attached, if changes we should add that integration test
        it("should have a booking created", async () => {
          const bookings = await Expense.getBookingsByExpenseID(airfareExpenseID, orgID, ctx);
          assertABookingIsCreated(bookings, airfareExpenseID);
        });
      });

      describe("Vehicle Rental Expenses", () => {
        let rentalExpenseID;
        beforeAll(() => {
          rentalExpenseID = expenses[CAR_INDEX];
        });
        it("should decorate a vehicleRental travel expense with isTravelRelated", async () => {
          const expense = await getTravelExpense(rentalExpenseID, orgID, ctx);

          expect(expense?.fields?.travel?.isTravelRelated, "isTravelRelated").to.be.true;
        });

        it("should have a form with tavel related fields", async () => {
          // get form for the expense
          const form = await Expense.evaluateForm(rentalExpenseID, orgID, ctx);
          assertFormHasTravelFields(form);
        });

        // NOTE: at this point booking is created but not attached, if changes we should add that integration test
        it("should have a booking created", async () => {
          const bookings = await Expense.getBookingsByExpenseID(rentalExpenseID, orgID, ctx);
          assertABookingIsCreated(bookings, rentalExpenseID);
        });
      });

      // will be addressed in TRAV-1490
      describe.skip("Hotel Expenses", () => {
        let hotelExpenseID;
        beforeAll(() => {
          hotelExpenseID = expenses[HOTEL_INDEX];
        });
        it("should decorate a hotel travel expense with isTravelRelated", async () => {
          const expense = await getTravelExpense(hotelExpenseID, orgID, ctx);

          expect(expense?.fields?.travel?.isTravelRelated, "isTravelRelated").to.be.true;
        });

        it("should have a form with tavel related fields", async () => {
          const form = await Expense.evaluateForm(hotelExpenseID, orgID, ctx);
          assertFormHasTravelFields(form);
        });

        // NOTE: at this point booking is created but not attached, if changes we should add that integration test
        it("should have a booking created", async () => {
          const bookings = await Expense.getBookingsByExpenseID(hotelExpenseID, orgID, ctx);
          assertABookingIsCreated(bookings, hotelExpenseID);
        });
      });
    });

    describe("Non-Travel Related", () => {
      let nonTravelExpenseID;
      beforeAll(() => {
        // pull off non-travel related expenses (slice if we add more)
        nonTravelExpenseID = expenses[NON_TRAVEL_INDEX];
      });

      it("should have expenses under test", async () => {
        // just verify existense of expenses we want to test
        let atLeastOne = false;
        const firstNoneTravel = travelMerchants.length;
        for (let i = firstNoneTravel; i < expenses.length; i++) {
          const expID = expenses[i];
          // @ts-expect-error TS2345
          const expense = await Expense.get(ctx, expID, orgID);
          expect(expense, expID).to.exist;
          atLeastOne = true;
        }
        expect(atLeastOne).to.be.true;
      });

      it("should NOT be decorated with isTravelRelated", async () => {
        const expense = await Expense.get(ctx, nonTravelExpenseID, orgID);
        expect(expense, "expense").to.exist;
        expect(expense?.fields?.travel?.isTravelRelated, "isTravelRelated").to.not.exist;
      });

      // We probably should move this to Forms integration tests later
      it.skip("should NOT have travel related fields in form", async () => {
        const form = await Expense.evaluateForm(nonTravelExpenseID, orgID, ctx);
        expect(form).to.exist;
        expect(Array.isArray(form.fields)).to.be.true;

        const { isTrip, travelerID } = assertFormHasTravelFields(form);
        expect(isTrip).to.exist;
        expect(isTrip.isVisible).to.equal(true);
        expect(isTrip.isRequired).to.equal(false);
        expect(isTrip.isEnabled).to.equal(true);
        expect(travelerID).to.exist;
        expect(travelerID.isVisible).to.equal(false);
        expect(travelerID.isRequired).to.equal(false);
        expect(travelerID.isEnabled).to.equal(false);
      });

      it("should NOT have a booking created", async () => {
        const bookings = await Expense.getBookingsByExpenseID(nonTravelExpenseID, orgID, ctx);
        expect(bookings, "no bookings").lengthOf(0);
      });
    });

    describe("Manually changing isTravelRelated", () => {
      let originallyTravelExpense: IExpense;
      let originallyNonTravelExpense: IExpense;
      beforeAll(async () => {
        // update appropriate expenses
        originallyTravelExpense = await createExpense(
          ctx,
          createMerchant(BookingType.airfare),
          cardToken,
        );
        expenses.push(originallyTravelExpense.ID);
        originallyNonTravelExpense = await createExpense(ctx, createMerchant(), cardToken);
        expenses.push(originallyNonTravelExpense.ID);
        await Utils.wait(20000);
      });

      afterAll(async () => {
        await cleanupBookings();
      });

      it.skip("should NOT have a form with travel fields if manually remove isTravelRelated", async () => {
        // setup and assert initial state
        const expenseID = originallyTravelExpense.ID;
        let expense = await getTravelExpense(expenseID, orgID, ctx);
        expect(expense, "travel expense").to.exist;
        let form = await Expense.evaluateForm(expenseID, orgID, ctx);
        console.log(form);
        assertFormHasTravelFields(form);
        // change
        expense = await Expense.updateExpense(
          expenseID,
          orgID,
          { "fields.travel.isTravelRelated": false },
          ctx,
        );

        // assert new state
        form = await Expense.evaluateForm(expenseID, orgID, ctx);
        expect(form, "form after isTravelRelated set to false").to.exist;
        expect(Array.isArray(form.fields)).to.be.true;
        const tripDetailsSection = form.fields.find((item) => item.name === "Trip Details");
        expect(tripDetailsSection, "Trip Details section").not.to.exist;
      });

      it("should NOT delete booking record if isTravelRelated is removed", async () => {
        const bookings = await Expense.getBookingsByExpenseID(
          originallyTravelExpense.ID,
          orgID,
          ctx,
        );
        assertABookingIsCreated(bookings, originallyTravelExpense.ID);
      });

      // We probably should move this to Forms integration tests later
      it.skip("should have a form with travel fields if manually add isTravelRelated", async () => {
        const expenseID = originallyNonTravelExpense.ID;
        let expense = await Expense.get(ctx, expenseID, orgID);
        expect(expense).to.exist;
        let form = await Expense.evaluateForm(expenseID, orgID, ctx);
        expect(form, "form before updated").to.exist;
        expect(Array.isArray(form.fields)).to.be.true;
        const tripDetailsSection = form.fields.find((item) => item.name === "Trip Details");
        expect(tripDetailsSection, "Trip Details section").to.exist;

        // change
        expense = await Expense.updateExpense(
          expenseID,
          orgID,
          { "fields.travel.isTravelRelated": true },
          ctx,
        );

        // assert new state
        // @ts-expect-error TS2322
        expense = await getTravelExpense(expenseID, orgID, ctx);
        form = await Expense.evaluateForm(expenseID, orgID, ctx);
        assertFormHasTravelFields(form);
      });
    });
  },
);
