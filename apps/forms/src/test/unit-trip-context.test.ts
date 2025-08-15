import _ from "lodash";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { BookingType } from "@core/center-sdk";
import { FeatureFlags } from "@core/test-utils";

import { FormFieldItemType, Snapshots } from "../Snapshots";
import { type ISectionRecord } from "../Types";
import { Expenses } from "./external-services";
import { ctx, Forms, setup } from "./setup-unit-tests";
import { getFieldsMap } from "./utils";

// This block describes a temporary state in the system when trip context is not released yet. Once it is released, this describe block can be deleted
// aka tripContextProdlike scenarios - https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/225509384/E2E+tests
describe(
  "Trip Details - without forms.travel.tripContext feature flag. Represents prod orgs w/o tripContext",
  { sequential: true },
  () => {
    beforeAll(setup, 300000);
    beforeEach(() => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "web.ui.layout.v2"],
        ctx.user,
      );
      FeatureFlags.withdrawFeatureFlags(["forms.travel.tripContext"], ctx.user);
    });
    afterEach(() => {
      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "web.ui.layout.v2"],
        ctx.user,
      );
    });

    it("Trip Details Section should not be visible if isTrip field or hasTravelRelatedMerchant are true", async () => {
      const expense = {
        isASplit: false,
        dateTime: "2022",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        hasTravelRelatedMerchant: true,
        fields: { travel: { isTrip: true } },
      };
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      const expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");

      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });
    it.skip("Trip Details Section should have correct properties if isTrip is true and expense has splits", async () => {
      const expense = {
        isASplit: false,
        dateTime: "2022",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        fields: { travel: { isTrip: true } },
        hasSplits: true,
        splits: [
          {
            expenseTypeID: "ID1",
            amount: 50,
            isASplit: true,
          },
        ],
      };
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.fields[0].fields.length).to.equal(3);
      expect(response.body.fields[0].name).to.equal("Trip Details");
      response.body.fields[0].fields.forEach(({ property }) =>
        expect(property.includes("fields.travel")).to.equal(true),
      );
      expect(response.body.fields[1].name).to.equal("Expense Details");
      expect(response.body.fields[1].fields[0].property).to.equal("receipt");
      expect(response.body.fields[1].fields[1].property).to.equal("fields.travel.isTrip");
    });
    // This test fails at the moment, but we won't be supporting this for now
    it.skip("Trip Details Section should have correct properties if isTrip is true and expense is OOP", async () => {
      const expense = {
        isOOP: true,
        dateTime: "2022",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        fields: { travel: { isTrip: true } },
        hasSplits: true,
        splits: [
          {
            expenseTypeID: "ID1",
            amount: 50,
            isASplit: true,
            isOOP: true,
          },
        ],
      };
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.fields[0].fields.length).to.equal(3);
      expect(response.body.fields[0].name).to.equal("Trip Details");

      response.body.fields[0].fields.forEach((fld) => {
        expect(fld.property.includes("fields.travel")).to.equal(true);
      });

      expect(response.body.fields[1].name).to.equal("Expense Details");
      expect(response.body.fields[1].fields[0].property).to.equal("dateTime");
      expect(response.body.fields[1].fields[1].property).to.equal("merchant.name");
      expect(response.body.fields[1].fields[2].property).to.equal("receipt");
      expect(response.body.fields[1].fields[3].property).to.equal(
        "fields.forex.originatingCurrency.amountRaw",
      );
      expect(response.body.fields[1].fields[4].property).to.equal("amount");
      expect(response.body.fields[1].fields[5].property).to.equal(
        "fields.forex.originatingCurrency.name",
      );
      expect(response.body.fields[1].fields[6].property).to.equal("fields.travel.isTrip");
    });
    it("Trip Details Section shouldn't exist if isTrip is true and there is no bookingID", async () => {
      const expense = {
        isASplit: false,
        dateTime: "2022",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        fields: { travel: { isTrip: true } },
      };
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");

      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });
    it("Booking Section should have correct properties if booking ID is present and isTrip is true", async () => {
      const expense = _.cloneDeep(Expenses.testBookingExpense);
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      expect(bookingSection).to.exist;
      expect(bookingSection.isVisible).to.equal(true);
      expect(bookingSection.isRequired).to.equal(true);
      expect(bookingSection.isEnabled).to.equal(true);

      expect(response.body.notReadyToSubmitReasons).to.exist;
    });

    it("Car Rental Section should be present when booking type is vehicleRental", async () => {
      const testVehicleExpense = _.cloneDeep(Expenses.testVehicleRentalExpense);
      const response = await Forms.evaluateUsing(
        testVehicleExpense,
        200,
        "true",
        ctx,
        null,
        "true",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      expect(bookingSection).to.exist;
      const carSection = bookingSection.fields.find((f) => f.name === "Car rental");
      expect(carSection).to.exist;
    });

    it.skip("Airfare Section should be present when booking type is airfare", async () => {
      const testAirfareExpense = _.cloneDeep(Expenses.testAirfareExpense);
      _.set(testAirfareExpense, "fields.travel.booking.transaction.hasLevel2", true);
      const response = await Forms.evaluateUsing(
        testAirfareExpense,
        200,
        "false",
        ctx,
        null,
        "true",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      expect(bookingSection).to.exist;
      const airfareSection = bookingSection.fields.find((f) => f.name === "Airfare");
      expect(airfareSection).to.exist;
      expect(airfareSection.isVisible, "airfare section should be visible").to.be.true;
      expect(airfareSection.isEnabled, "airfare section should not be enabled").to.be.false;
      expect(airfareSection.isRequired, "airfare section not should be required").to.be.false;

      const fieldsMap = getFieldsMap(response.body);
      const { airfareDetails } = fieldsMap;

      expect(
        // @ts-expect-error TS18048
        airfareDetails["fields.travel.booking.airfare[0].ticketNumber"].isVisible,
        "airfare ticketNumber should be visible",
      ).to.be.true;

      expect(
        // @ts-expect-error TS18048
        airfareDetails["fields.travel.booking.airfare[0].ticketNumber"].isRequired,
        "airfare ticketNumber is not required on card expense",
      ).to.be.false;

      expect(
        // @ts-expect-error TS18048
        airfareDetails["fields.travel.booking.airfare[0].ticketNumber"].isEnabled,
        "airfare ticketNumber is not enabled on card expense",
      ).to.be.false;
    });

    it("Lodging Section should be present when booking type is lodging and forms.travel.lodging is enabled", async () => {
      FeatureFlags.injectFeatureFlags(["forms.travel.lodging"], ctx.user);

      const testLodgingExpense = _.cloneDeep(Expenses.testLodgingExpense);
      const response = await Forms.evaluateUsing(
        testLodgingExpense,
        200,
        "true",
        ctx,
        null,
        "true",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      expect(bookingSection).to.exist;

      const lodgingSection = bookingSection.fields.find((f) => f.name === "Lodging");
      expect(lodgingSection).to.exist;

      FeatureFlags.withdrawFeatureFlags(["forms.travel.lodging"], ctx.user);
    });

    // Trip feature development and release are deprioritized
    it.skip("Trip Details should not be present when booking type is unknown and isTrip is false", async () => {
      const booking = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      booking.fields.travel.isTrip = false;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.type = BookingType.unknown;

      const response = await Forms.evaluateUsing(booking, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
    });

    it("Trip Details should not be present when booking.isCredit is true and isTrip is false", async () => {
      const booking = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      booking.fields.travel.isTrip = false;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.type = BookingType.airfare;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.isCredit = true;

      const response = await Forms.evaluateUsing(booking, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });

    it("Trip Details should not be present when booking.isCredit is true and isTrip is true", async () => {
      const booking = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      booking.fields.travel.isTrip = true;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.type = BookingType.airfare;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.isCredit = true;

      const response = await Forms.evaluateUsing(booking, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });

    it("Trip and Booking Section should not be present when booking.isCredit is true, isTravelRelated is true, and trip context feature is not enabled", async () => {
      const expense = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      expense.fields.travel.booking.isCredit = true;
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });

    it("Trip Details Section should not be present when booking type is rail", async () => {
      const testLodgingExpense = _.cloneDeep(Expenses.testRailExpense);

      const response = await Forms.evaluateUsing(
        testLodgingExpense,
        200,
        "true",
        ctx,
        null,
        "true",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
    });

    it("Booking Section should not be present when booking.isCredit is true and isTrip is true", async () => {
      const expense = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      expense.fields.travel.booking.isCredit = true;
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.not.exist;
      const bookingSection = tripDetailsSection?.fields?.find((f) => f.name === "Booking");
      expect(bookingSection).to.not.exist;
    });

    // Trip feature development and release are deprioritized
    it.skip("Trip Details should be present when booking type is unknown and isTrip is true", async () => {
      const booking = _.cloneDeep(Expenses.testAirfareExpense);

      // @ts-expect-error TS18048
      booking.fields.travel.isTrip = true;

      // @ts-expect-error TS18048
      booking.fields.travel.booking.type = BookingType.unknown;

      const response = await Forms.evaluateUsing(booking, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
    });

    it("Form evaluation should not mutate sections with placeholder value", async () => {
      const expense = _.cloneDeep(Expenses.testAirfareExpense);

      const originalFields = await Snapshots.getAllBy({
        orgID: ctx.user.orgID,
        includeDeletedFields: false,
        includeCenterManagedFields: true,
        ctx,
      });
      const originalSections = _.cloneDeep(
        // @ts-expect-error TS2532
        originalFields[FormFieldItemType.SECTION].filter(
          // @ts-expect-error TS2769
          (section: ISectionRecord) => !!section.placeholderValue,
        ),
      );

      await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      const fieldsAfterFirstEvaluation = await Snapshots.getAllBy({
        orgID: ctx.user.orgID,
        includeDeletedFields: false,
        includeCenterManagedFields: true,
        ctx,
      });
      const sectionsAfterFirstEvaluation = _.cloneDeep(
        // @ts-expect-error TS2532
        fieldsAfterFirstEvaluation[FormFieldItemType.SECTION].filter(
          // @ts-expect-error TS2769
          (section: ISectionRecord) => !!section.placeholderValue,
        ),
      );

      await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      const fieldsAfterSecondEvaluation = await Snapshots.getAllBy({
        orgID: ctx.user.orgID,
        includeDeletedFields: false,
        includeCenterManagedFields: true,
        ctx,
      });
      const sectionsAfterSecondEvaluation = _.cloneDeep(
        // @ts-expect-error TS2532
        fieldsAfterSecondEvaluation[FormFieldItemType.SECTION].filter(
          // @ts-expect-error TS2769
          (section: ISectionRecord) => !!section.placeholderValue,
        ),
      );

      expect(_.isEqual(originalSections, sectionsAfterFirstEvaluation)).to.equal(true);
      expect(_.isEqual(originalSections, sectionsAfterSecondEvaluation)).to.equal(true);
    });

    it("Should not have sections if told to evaluate without sections", async () => {
      const expense = _.cloneDeep(Expenses.testAirfareExpense);
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "false");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      const hasSections = response.body.fields.some((item) => item.type === "Section");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).not.to.exist;
      expect(hasSections).to.be.false;
      expect(response.body.notReadyToSubmitReasons).to.exist;
    });

    it("Should not have enabled airfare fields if evaluate without sections and forms.travel.tripContext not set", async () => {
      FeatureFlags.withdrawFeatureFlags(["forms.travel.tripContext", "web.ui.layout.v2"], ctx.user);
      const expense = _.cloneDeep(Expenses.testAirfareExpense);
      const airfarePrefix = "fields.travel.booking.airfare";
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "false");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      const airfareFields = response.body.fields.filter((item) =>
        item?.property.startsWith(airfarePrefix),
      );
      expect(airfareFields, "# airfare fields").lengthOf(0);

      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).not.to.exist;
    });
  },
);
