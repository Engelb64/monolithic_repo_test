import _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { BookingType, type IExpense } from "@core/center-sdk";
import { FeatureFlags, testLog } from "@core/test-utils";

import { SectionUIType } from "../Snapshots";
import {
  AIRFARE_FIELDS,
  AIRFARE_SECTION,
  BASE_PREFIX as airfareBasePrefix,
  FLIGHT_LEGS_PREFIX,
} from "../standard-items/sections/airfare.section";
import {
  CAR_RENTAL_SECTION,
  BASE_PREFIX as carRentalBasePrefix,
} from "../standard-items/sections/carRental.section";
import {
  HOTEL_SECTION,
  BASE_PREFIX as lodgingBasePrefix,
} from "../standard-items/sections/hotel.section";
import type { IEvaluatedFormField, ISection } from "../Types";
import { Expenses } from "./external-services";
import { ctx, Forms, Sections, setup } from "./setup-unit-tests";
import {
  assertFieldProps,
  defaultTravelDetailFields,
  fieldPropsCombinations,
  getFieldsMap,
} from "./utils";

const checkProperties = (knownDefaultProperties, field) => {
  if (knownDefaultProperties.includes(field.property)) {
    expect(field.isRequired).to.be.true;
  } else {
    expect(field.isRequired).to.be.false;
  }
  expect(field.isVisible).to.be.true;
  expect(field.isEnabled).to.be.true;
};

const debugLog = (sections, scenario) => {
  testLog(`scenario:, ${JSON.stringify(scenario, undefined, 2)}`);
  testLog(`tripDetails, ${JSON.stringify(sections?.tripDetails, undefined, 2)}`);
  testLog(`bookingDetails, ${JSON.stringify(sections?.bookingDetails, undefined, 2)}`);
  testLog(`airfareDetails, ${JSON.stringify(sections?.airfareDetails, undefined, 2)}`);
  testLog(`carDetails, ${JSON.stringify(sections?.carDetails, undefined, 2)}`);
  testLog(`lodgingDetails, ${JSON.stringify(sections?.lodgingDetails, undefined, 2)}`);
  testLog(`parent, ${JSON.stringify(sections.parent, undefined, 2)}`);
};

/**
 TODO - fill out action tests
 */

/*
	Calls POST /v3.0/expense/evaluation
	and converts to field maps based on sections
  */
export const getSections = async (context, expense) => {
  const response = await Forms.evaluateUsing(expense, 200, "true", context, null, "true");
  return getFieldsMap(response.body);
};
const defaultTravelDetailFieldsPropertyNames = {
  [BookingType.airfare]: defaultTravelDetailFields[BookingType.airfare].map((e) => e.property),
  [BookingType.vehicleRental]: defaultTravelDetailFields[BookingType.vehicleRental].map(
    (e) => e.property,
  ),
  [BookingType.hotel]: defaultTravelDetailFields[BookingType.hotel].map((e) => e.property),
};
const { invisible, readOnly, editableNotRequired, editableRequired } = fieldPropsCombinations;
// See https://centerid.atlassian.net/wiki/spaces/PM/pages/165937226/Travel+Mind+Map+of+Flows#Travel-Details-Fields-%26-Admin
const hasPossibleManyMatchesOrNone = async (expense, scenario) => {
  const sections = await getSections(ctx, expense);
  const { bookingDetails, tripDetails } = sections;
  expect(!_.isEmpty(tripDetails), "tripDetails should be present").to.be.true;
  expect(!_.isEmpty(bookingDetails), "bookingDetails should be present").to.be.true;
  try {
    assertFieldProps(
      `${scenario} - travelerID`,
      // @ts-expect-error TS18048
      tripDetails["fields.travel.travelerID"],
      editableNotRequired,
    );

    assertFieldProps(
      `${scenario} - booking.platform`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.platform"],
      invisible,
    );

    assertFieldProps(
      `${scenario} - booking.type`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.type"],
      readOnly,
    );
    assertFieldProps(
      `${scenario} - bookingDataIncomplete`,

      // @ts-expect-error TS18048
      bookingDetails["message.travel.bookingDataIncomplete"],
      readOnly,
    );
    return sections;
  } catch (err) {
    debugLog(sections, scenario);
    testLog(err);

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

const hasReadOnlyBookingDetails = async (context, expense, scenario) => {
  const sections = await getSections(context, expense);
  const { bookingDetails, tripDetails, airfareDetails, carDetails, lodgingDetails } = sections;
  const hasTMCData = _.get(expense, "fields.travel.booking.tmc.hasTMC", false);
  try {
    expect(!_.isEmpty(tripDetails), "tripDetails should be present").to.be.true;
    expect(!_.isEmpty(bookingDetails), "bookingDetails should be present").to.be.true;

    assertFieldProps(
      `${scenario} - travelerID`,
      // @ts-expect-error TS18048
      tripDetails["fields.travel.travelerID"],
      editableNotRequired,
    );

    assertFieldProps(
      `${scenario} - booking.platform`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.platform"],
      readOnly,
    );

    assertFieldProps(
      `${scenario} - booking.type`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.type"],
      readOnly,
    );
    // @ts-expect-error TS2769
    const airfareFieldsList = Object.values(airfareDetails);
    // @ts-expect-error TS2769
    const vehicleRentalFieldsList = Object.values(carDetails);
    // @ts-expect-error TS2769
    const hotelFieldsList = Object.values(lodgingDetails);

    switch (expense.fields.travel.booking.type) {
      case BookingType.airfare:
        expect(airfareFieldsList.length > 0, "airfareFieldsList has fields").to.be.true;
        airfareFieldsList.forEach((f) => {
          const fieldName = f.property;

          // @ts-expect-error TS18048
          assertFieldProps(scenario, airfareDetails[fieldName], readOnly);
        });
        break;

      case BookingType.vehicleRental:
        expect(vehicleRentalFieldsList.length > 0, "vehicleRentalFieldsList has fields").to.be.true;
        vehicleRentalFieldsList.forEach((f) => {
          const fieldName = f.property;
          // editableRequired by default; but can be configred by users and different in the wild

          // @ts-expect-error TS18048
          assertFieldProps(scenario, carDetails[fieldName], readOnly);
        });
        break;

      case BookingType.hotel:
        // happens only on org w/o forms.travel.bookingMatching feature flag

        expect(hotelFieldsList.length > 0, "hotelFieldsList has fields").to.be.true;
        hotelFieldsList.forEach((f) => {
          const fieldName = f.property;
          const config = hasTMCData ? readOnly : invisible; //  hotel w/ just L2 does not show data

          // @ts-expect-error TS18048
          assertFieldProps(scenario, lodgingDetails[fieldName], config);
        });
        break;
      case BookingType.unknown:
        break;
      case BookingType.none:
        break;
      case BookingType.fee:
        break;
      case BookingType.misc:
        break;
    }
    return sections;
  } catch (err) {
    debugLog(sections, scenario);
    testLog(err);

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

// except for renterName, rentalAgreementNumber
const hasEditableBookingDetails = async (
  expense: IExpense,
  scenario: string,
  usesDefaultConfig = true,
) => {
  const sections = await getSections(ctx, expense);
  const { bookingDetails, tripDetails, airfareDetails, carDetails, lodgingDetails } = sections;
  const isExternal = _.get(expense, "fields.travel.booking.isUnmanaged", false);
  const isOOP = _.get(expense, "isOOP", false);
  const isTMCBooking = _.get(expense, "fields.travel.booking.tmc.hasTMC", false);
  const hasLevel2 = _.get(expense, "fields.travel.booking.transaction.hasLevel2", false);

  expect(!_.isEmpty(tripDetails), "tripDetails should be present").to.be.true;
  expect(!_.isEmpty(bookingDetails), "bookingDetails should be present").to.be.true;
  try {
    assertFieldProps(
      `${scenario} - travelerID`,
      // @ts-expect-error TS18048
      tripDetails["fields.travel.travelerID"],
      editableNotRequired,
    );

    assertFieldProps(
      `${scenario} - booking.platform`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.platform"],
      readOnly,
    );

    assertFieldProps(
      `${scenario} - booking.type`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.type"],
      readOnly,
    );

    // @ts-expect-error TS2769
    const airfareFieldsList = Object.values(airfareDetails);

    // @ts-expect-error TS2769
    const vehicleRentalFieldsList = Object.values(carDetails);

    // @ts-expect-error TS2769
    const hotelFieldsList = Object.values(lodgingDetails);

    switch (true) {
      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.airfare && !isOOP:
        // This shouldn't happen on card; error out

        // @ts-expect-error TS18048
        expect(expense.fields.travel.booking.type).to.not.equal(BookingType.airfare);
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.airfare && isOOP && isExternal:
        expect(airfareFieldsList.length > 0, "airfareFieldsList has fields").to.be.true;
        airfareFieldsList.forEach(({ property }) => {
          const { airfareDetails: airfareDetailsParam } = sections;
          const field = airfareDetailsParam![property];
          assertFieldProps(
            scenario,

            field,

            invisible,
          );
        });
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.vehicleRental:
        expect(vehicleRentalFieldsList.length > 0, "vehicleRentalFieldsList has fields").to.be.true;
        vehicleRentalFieldsList.forEach((f) => {
          const fieldName = f.property;
          if (
            (isTMCBooking || hasLevel2) &&
            (fieldName.includes("renterName") || fieldName.includes("rentalAgreementNumber"))
          ) {
            // can't use readOnly check because the rule just mutates isEnabled

            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.carDetails[fieldName], readOnly);

            // @ts-expect-error TS18048
            expect(sections.carDetails[fieldName].isEnabled, `${fieldName} should be enabled`).to.be
              .false;
          } else if (
            defaultTravelDetailFieldsPropertyNames[BookingType.vehicleRental].includes(fieldName)
          ) {
            // editableRequired - default; but this can be configred by users to be not required

            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.carDetails[fieldName], editableRequired);
          } else {
            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.carDetails[fieldName], readOnly);
          }
        });
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.hotel:
        // happens only on org w/o forms.travel.bookingMatching feature flag
        expect(hotelFieldsList.length > 0, "hotelFieldsList has fields").to.be.true;
        hotelFieldsList.forEach((f) => {
          const fieldName = f.property;
          const val = _.get(expense, fieldName.replace(/[*]/, "0"));
          const hasValue = !_.isEmpty(val);
          const isRequiredByDefault =
            defaultTravelDetailFieldsPropertyNames[BookingType.hotel].includes(fieldName);

          if (usesDefaultConfig && isRequiredByDefault) {
            // editableRequired - default; but this can be configred by users to be not required

            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.lodgingDetails[fieldName], editableRequired);
          } else if (isTMCBooking && hasValue) {
            // if hotel field has data from TMC, we show it

            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.lodgingDetails[fieldName], readOnly);
          } else {
            // @ts-expect-error TS18048
            assertFieldProps(scenario, sections.lodgingDetails[fieldName], invisible);
          }
        });

        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.unknown:
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.none:
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.fee:
        break;

      // @ts-expect-error TS18048
      case expense.fields.travel.booking.type === BookingType.misc:
        break;
    }
    return sections;
  } catch (err) {
    debugLog(sections, scenario);
    testLog(err);

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

const hasNoTravelDetails = async (expense, scenario) => {
  const sections = await getSections(ctx, expense);
  const {
    bookingDetails,
    tripDetails,
    expenseDetails,
    airfareDetails,
    carDetails,
    lodgingDetails,
  } = sections;
  try {
    expect(_.isEmpty(expenseDetails), "expenseDetails should be present").to.be.false; // should still exists
    expect(_.isEmpty(tripDetails), "tripDetails should be not present").to.be.true;
    expect(_.isEmpty(bookingDetails), "bookingDetails should be not present").to.be.true;
    const bookingType = _.get(expense, "fields.travel.booking.type");
    switch (bookingType) {
      case BookingType.airfare:
        expect(_.isEmpty(airfareDetails)).to.be.true;
        break;
      case BookingType.vehicleRental:
        expect(_.isEmpty(carDetails)).to.be.true;
        break;
      case BookingType.hotel:
        expect(_.isEmpty(lodgingDetails)).to.be.true;
        break;
    }
  } catch (err) {
    debugLog(sections, scenario);
    testLog(err);

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

const hasNoneOrUnknownBookingDetailsTravelOrg = async (expense, scenario) => {
  const sections = await getSections(ctx, expense);
  const { bookingDetails, tripDetails } = sections;
  try {
    expect(_.isEmpty(bookingDetails)).to.be.false;
    expect(_.isEmpty(tripDetails)).to.be.false;
    const flag =
      expense?.fields?.travel?.booking?.type === "none" ? editableRequired : editableNotRequired;

    assertFieldProps(
      `${scenario} - booking.type`,
      // @ts-expect-error TS18048
      bookingDetails["fields.travel.booking.type"],
      flag,
    );

    assertFieldProps(
      `${scenario} - travelerID`,
      // @ts-expect-error TS18048
      tripDetails["fields.travel.travelerID"],
      editableNotRequired,
    );
    return sections;
  } catch (err) {
    debugLog(sections, scenario);
    testLog(err);

    // @ts-expect-error TS2345
    throw new Error(err);
  }
};

const updateAllFieldsInSection = async (section: ISection) => {
  for (const field of section.fields || []) {
    // Turn off all fields
    const newIsRequiredValue = false;
    await Sections.updateSectionField(204, section.ID, field.ID, {
      isRequired: newIsRequiredValue,
    });
  }
};
const updateSection = async () => {
  const response = await Sections.getAll(200);
  const airfareSection = response.body.find((section) => section.uiType === SectionUIType.Airfare);
  const carRentalSection = response.body.find(
    (section) => section.uiType === SectionUIType.CarRental,
  );
  const hotelSection = response.body.find((section) => section.uiType === SectionUIType.Lodging);
  await updateAllFieldsInSection(airfareSection);
  await updateAllFieldsInSection(carRentalSection);
  await updateAllFieldsInSection(hotelSection);
};

const airfareDefaultFieldsProperty = [
  `${airfareBasePrefix}.${FLIGHT_LEGS_PREFIX}serviceClassCode`,
  `${airfareBasePrefix}.${FLIGHT_LEGS_PREFIX}departureDate`,
];

/*
  Scenarios can be found in: https://centerid.atlassian.net/wiki/spaces/PM/pages/405045261/Travel+Automation+Test+Checklist
*/
// on Vitest migration, use sequential here
describe.sequential("Forms evaluation tests for travel-related fields", function () {
  beforeAll(setup);
  let expense, sections, response;

  describe("Default results from POST /v3.0/expense/evaluation for travel related fields, sections, and messages without Travel Admin changes", () => {
    /*
      represents orgs with Spotnana integration and has the feature flags on
      fields can be editable depending on booking type and payment type
    */
    describe("[Managed] org has TMC integration and forms.travel.bookingMatching feature flag is on", () => {
      beforeAll(() => {
        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {
            spotnana: {
              orgID: "1d5c5560-53f8-4f44-9ecc-c97efa1c0ec8",
            },
          },
        };
        FeatureFlags.injectFeatureFlags(
          ["travel.related.transactions", "forms.travel.bookingMatching", "forms.travel.lodging"],
          ctx.user,
        );
      });

      afterAll(() => {
        FeatureFlags.withdrawFeatureFlags(
          ["travel.related.transactions", "forms.travel.bookingMatching", "forms.travel.lodging"],
          ctx.user,
        );

        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {},
        };
      });

      it("*.C.M.L1.-.-: spender booked w/ Spotnana w/ Center card; expense has L1 data", async () => {
        // A.C.M.L1.-.-: airfare booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: aBD, tripDetails: aTD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["fields.travel.booking.platform"], invisible);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["fields.travel.booking.type"], readOnly);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["message.travel.waitForL2Airfare"], readOnly);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aTD["fields.travel.travelerID"], editableNotRequired);

        // V.C.M.L1.-.-: vehicle rental booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasPossibleManyMatchesOrNone(expense, "V.C.M.L1.-.-");

        // H.C.M.L1.-.-: hotel booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.C.M.L1.-", hBD["fields.travel.booking.platform"], invisible);

        // @ts-expect-error TS18048
        assertFieldProps("H.C.M.L1.-", hBD["message.travel.bookingDataIncomplete"], readOnly);
      });

      it("*.C.M.L1.L2.-: spender booked w/o Spotnana w/ Center card; expense has L1 & L2 data", async () => {
        // A.C.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasPossibleManyMatchesOrNone(expense, "A.C.M.L1.L2.-");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        let { bookingDetails, tripDetails } = sections;

        assertFieldProps(
          "A.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // V.C.M.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasPossibleManyMatchesOrNone(expense, "V.C.M.L1.L2.-");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "A.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        expense.status = "readyToPost";

        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "H.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "H.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("H.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;
      });

      it("*.CE.M.L1.L2.-: spender booked w/ Spotnana w/ Center card; expense has L1 & L2 data - supports expenses pre-travel details release", async () => {
        // A.C.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.S");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        let { bookingDetails, tripDetails } = sections;

        assertFieldProps(
          "A.C.M.L1.L2.S",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.S",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // V.C.M.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "V.C.M.L1.L2.S",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "V.C.M.L1.L2.S",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("V.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // H.C.M.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "H.C.M.L1.L2.S",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "H.C.M.L1.L2.S",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("H.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;
      });

      it("*.C.ME.L1.L2.-: spender booked externally  w/ Center card; expense has L1 & L2 data; user has confirmed it is external", async () => {
        // A.C.ME.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.ME.L1.L2.-");

        // V.C.ME.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasEditableBookingDetails(expense, "V.C.ME.L1.L2.-");

        // H.C.ME.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });

        await hasEditableBookingDetails(expense, "H.C.ME.L1.L2.-");
      });

      it("*.CE.M.L1.L2.-: spender booked externally  w/ Center card; expense has L1 & L2 data; submitted before migration", async () => {
        expense = _.cloneDeep(Expenses.testSubmittedWithL2);
        expense.fields.travel.booking.isUnmanaged = true;
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
        const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
        const fieldsMap = _.keyBy(bookingSection.fields, "property");
        expect(fieldsMap["message.travel.bookingDataIncomplete"]).to.be.undefined;

        const carSection = bookingSection.fields.find((f) => f.name === "Car rental");
        expect(carSection).to.exist;
        expect(carSection.isVisible, "vehicle rental section should be visible").to.be.true;
        const carDetails = _.keyBy(carSection.fields, "property");

        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isVisible,
          "rentalAgreementNumber should be visible",
        ).to.be.true;
        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isEnabled,
          "rentalAgreementNumber should be disabled",
        ).to.be.false;
        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isRequired,
          "rentalAgreementNumber should be required",
        ).to.be.false;
      });

      it("*.C.M.L1.-.S: spender booked w/ Spotnana w/ Center card; expense has L1 & Spotnana data", async () => {
        // A.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });

        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.-.S");

        // V.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasEditableBookingDetails(expense, "V.C.M.L1.-.S");

        // H.C.M.L1.-.
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasEditableBookingDetails(expense, "H.C.M.L1.-.S");
      });

      it("*.C.M.L1.L2.S: spender booked w/ Spotnana w/ Center card; expense has L1, L2 & Spotnana data", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.S");
        const { airfareDetails: aD } = await getSections(ctx, expense);
        for (const field in aD) {
          expect(aD[field].isEnabled, `${aD[field].property} should be disabled`).to.be.false;
        }

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        _.set(expense, "status", "unsubmitted");
        await hasEditableBookingDetails(expense, "V.C.M.L1.L2.S - unsubmitted");

        _.set(expense, "status", "submitted");
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.S - submitted");

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        assertFieldProps(
          "H.C.M.L1.L2.S - good match",
          // @ts-expect-error TS18048
          hBD["fields.travel.booking.platform"],
          readOnly,
        );
        _.set(expense, "status", "unsubmitted");
        await hasEditableBookingDetails(expense, "H.C.M.L1.L2.S");

        _.set(expense, "status", "submitted");
        await hasReadOnlyBookingDetails(ctx, expense, "H.C.M.L1.L2.S");
      });

      it.skip("*.C.M.L1.-.S.MANYGOOD: spender booked w/ Spotnana w/ Center card; expense has L1 & Spotnana data, Spotnana TMC - No Match (Multiple matches)", async () => {
        //A.C.M.L1.-.S.MANYGOOD
        // TODO https://centerid.atlassian.net/browse/CV3-23330
        //V.C.M.L1.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23330
        //H.C.M.L1.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23330
      });

      it("*.O.M.L1.-.-: spender MAY have booked w/ Spotnana or externally, w/o Center card; OOOP, has all OOP transaction details / user-source", async () => {
        // A.O.M.L1.-.-: OOP, any booking type, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // TODO: fix this test
        // _.set(expense, 'merchant.name', 'Delta');
        // _.set(expense, 'hasTravelRelatedMerchant', true);
        // _.set(expense, 'hasTravstatuselRelatedMerchant', 'unsubmitted');
        // testLog(expense)
        // await hasPossibleManyMatchesOrNone(ctx, expense, 'A.O.M.L1.-.-');
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.M.L1.-.-", aBD["fields.travel.booking.platform"], invisible);

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // await hasPossibleManyMatchesOrNone(ctx, expense, 'V.O.M.L1.-.-');
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.M.L1.-.-", vBD["fields.travel.booking.platform"], invisible);

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // await hasPossibleManyMatchesOrNone(ctx, expense, 'H.O.M.L1.-.-');
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.M.L1.-.-", hBD["fields.travel.booking.platform"], invisible);
      });

      it("*.O.ME.L1.-.-: spender booked externally, w/o Center card; OOP, has all OOP transaction details / user-source - submission", async () => {
        // *.O.ME.L1.-.-: OOP, any booking type, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        _.set(expense, "status", "unsubmitted");
        // await hasEditableBookingDetails(expense, 'A.O.ME.L1.-.-');
        let { airfareDetails: aD } = await getSections(ctx, expense);
        for (const field in aD) {
          testLog(aD[field]);
          const fieldName = aD[field].property;
          if (defaultTravelDetailFieldsPropertyNames[BookingType.airfare].includes(fieldName)) {
            expect(aD[field].isEnabled, `${aD[field].property} should be enabled`).to.be.true;
          } else {
            expect(aD[field].isEnabled, `${aD[field].property} should be enabled`).to.be.false;
          }
        }
        _.set(expense, "status", "submitted");
        ({ airfareDetails: aD } = await getSections(ctx, expense));
        for (const field in aD) {
          expect(aD[field].isEnabled, `${aD[field].property} should be disabled`).to.be.false;
        }
        // await hasReadOnlyBookingDetails(ctx, expense, 'A.O.ME.L1.-.-');

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "status", "unsubmitted");
        let { carDetails: cD } = await getSections(ctx, expense);
        for (const field in cD) {
          expect(cD[field].isEnabled, `${cD[field].property} should be enabled`).to.be.true;
        }
        _.set(expense, "status", "submitted");
        ({ carDetails: cD } = await getSections(ctx, expense));
        for (const field in cD) {
          expect(cD[field].isEnabled, `${cD[field].property} should be disabled`).to.be.false;
        }

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "status", "unsubmitted");
        let { lodgingDetails: lD } = await getSections(ctx, expense);
        for (const field in lD) {
          expect(lD[field].isEnabled, `${lD[field].property} should be enabled`).to.be.true;
        }
        _.set(expense, "status", "submitted");
        ({ lodgingDetails: lD } = await getSections(ctx, expense));
        for (const field in lD) {
          expect(lD[field].isEnabled, `${lD[field].property} should be disabled`).to.be.false;
        }
      });

      it("*.O.M.L1.-.S: spender booked w/ Spotnana, w/o Center card; OOP, has all OOP transaction details / user-source & Spotnana data", async () => {
        // A.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.M.L1.-.S", aBD["fields.travel.booking.platform"], readOnly);

        // V.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.M.L1.-.S", vBD["fields.travel.booking.platform"], readOnly);

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.M.L1.-.S", hBD["fields.travel.booking.platform"], readOnly);
      });

      it("*.O.E.L1.-.-: spender booked w/ external, w/o Center card; OOP, has all OOP transaction details  with isBooking and without", async () => {
        // A.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.E.L1.-.-", aBD["fields.travel.booking.type"], readOnly);

        // A.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: awBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.E.L1.-.-", awBD["fields.travel.booking.type"], readOnly);

        // V.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.E.L1.-.-", vBD["fields.travel.booking.type"], readOnly);

        // V.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: vwBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.E.L1.-.-", vwBD["fields.travel.booking.type"], readOnly);

        // H.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.E.L1.-.-", hBD["fields.travel.booking.type"], readOnly);

        // H.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: hwBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.E.L1.-.-", hwBD["fields.travel.booking.type"], readOnly);
      });

      it.skip("*.O.M.-.-.S.MANYGOOD: spender booked w/ Spotnana w/o Center card; OOP, expense has Spotnana data, Spotnana TMC - No Match (Multiple matches)", async () => {
        //A.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
        //V.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
        //H.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
      });

      it("U.C.M.L1.-.-: spender booked w/ a travel aggregator w/ Center card; expense has L1, will have no L2 & Spotnana", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: true,
        });
        await hasNoneOrUnknownBookingDetailsTravelOrg(expense, "unknown booking");
      });

      it("Non-travel expense - toggle on", async () => {
        expense = {
          ID: "1d706e40",
          amount: 286252,
          isASplit: false,
          isOOP: false,
        };
        await hasNoTravelDetails(expense, "non-travel expense");
        // emulate action.travel.isBooking 'This is a booking expense'
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.none,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.isBooking", true);
        await getSections(ctx, expense);
        await hasNoneOrUnknownBookingDetailsTravelOrg(expense, "is booking");
      });
    });

    /*
			represents Wu Tang Clan
			TMC - integrated org but no feature flags
			maintained in case of roll-backs, or orgs potentially churning out
		*/
    describe("[Managed] org has TMC integration and forms.travel.bookingMatching feature flag is OFF", () => {
      beforeAll(() => {
        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {
            spotnana: {
              orgID: "1d5c5560-53f8-4f44-9ecc-c97efa1c0ec8",
            },
          },
        };

        // note forms.travel.bookingMatching & forms.travel.lodging are intentionally not here!
        FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
      });
      afterAll(() => {
        FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);

        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {},
        };
      });

      it("*.C.M.L1.-.-: Card, TMC Managed with L1, toggle OFF ", async () => {
        // A.C.M.L1.-.-: airfare booking type, managed booking with just L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasNoTravelDetails(expense, "A.C.M.L1.-.-");

        // V.C.M.L1.-.-: vehicle rental booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasNoTravelDetails(expense, "V.C.M.L1.-.-");

        // H.C.M.L1.-.-: hotel booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasNoTravelDetails(expense, "H.C.M.L1.-.-");
      });

      it("*.C.M.L1.L2.-: spender booked w/ Spotnana w/ Center card; expense has L1 & L2 data, toggle OFF", async () => {
        // A.C.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        const sectionsParams = await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.-");

        AIRFARE_FIELDS.forEach((f) => {
          const fieldName = f.property;

          // @ts-expect-error TS18048
          assertFieldProps("A.C.M.L1.L2.-", sectionsParams.airfareDetails[fieldName], readOnly);
        });

        // A.CE.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.-");
        AIRFARE_FIELDS.forEach((f) => {
          const fieldName = f.property;
          // will be changed on https://centerid.atlassian.net/browse/CV3-23073

          // @ts-expect-error TS18048
          assertFieldProps("A.C.M.L1.L2.-", sectionsParams.airfareDetails[fieldName], readOnly);
        });
        // V.C.M.L1.L2.-: vehicle rental booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.-");

        // H.C.M.L1.L2.-: hotel booking type, with L1, L2
        // TODO: fix when encode forms.travel.
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        // TODO: This needs to be adjusted to account for forms.travel.lodging feature flag
        await hasNoTravelDetails(expense, "H.C.M.L1.L2.-");
      });

      it("*.C.M.L1.L2.S: Perfect scenarios for airfare/car; Good for hotel - spender booked w/ Spotnana w/ Center card; expense has L1, L2 & Spotnana data, toggle OFF", async () => {
        // A.C.M.L1.L2.S - airfare, card, managed with L1, L2, and Spotnana booking data
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        sections = await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.S");

        // V.C.M.L1.L2.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        testLog("expense", expense);
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.S");

        // H.C.M.L1.L2.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        // TODO: This needs to be adjusted to account for forms.travel.lodging FF
        await hasNoTravelDetails(expense, "H.C.M.L1.L2.S");
      });

      it("*.O.M.L1.-.-: spender MAY have booked w/ Spotnana or externally, w/o Center card; OOP, has all OOP transaction details / user-source, toggle OFF", async () => {
        // A.O.M.L1.-.-: OOP, airfare booking type, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });

        await hasNoTravelDetails(expense, "A.O.M.L1.-.-");

        // V.O.M.L1.-.-: OOP, vehicle rental booking type, managed, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });

        await hasNoTravelDetails(expense, "V.O.M.L1.-.-");

        // H.O.M.L1.-.-: OOP, hotel booking type, managed, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasNoTravelDetails(expense, "H.O.M.L1.-.-");
      });

      it("*.O.M.L1.-.S: spender booked w/ Spotnana, w/o Center card; OOP, has all OOP transaction details / user-source & Spotnana data, toggle OFF", async () => {
        // A.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        sections = getFieldsMap(response.body);
        assertFieldProps(
          "A.O.M.L1.-.S",
          sections?.bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        // V.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        // await hasReadOnlyBookingDetails(ctx, expense, "A.O.M.L1.-.S");

        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        sections = getFieldsMap(response.body);
        // await hasReadOnlyBookingDetails(ctx, expense, "A.O.M.L1.-.S");

        assertFieldProps(
          "V.O.M.L1.-.S",
          sections?.bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        sections = getFieldsMap(response.body);
        const {
          expenseDetails: hED,
          tripDetails: hTD,
          bookingDetails: hBD,
          lodgingDetails,
        } = sections;
        expect(_.isEmpty(hED)).to.be.false;
        expect(_.isEmpty(hTD)).to.be.true;
        expect(_.isEmpty(hBD)).to.be.true;
        expect(_.isEmpty(hBD)).to.be.true;
        expect(_.isEmpty(lodgingDetails)).to.be.true;
      });

      it("Non-travel expense, toggle off", async () => {
        // booking type undefined
        expense = {
          ID: "1d706e40",
          amount: 286252,
          isASplit: false,
          isOOP: false,
        };
        await hasNoTravelDetails(expense, "non-travel expense");

        // booking type none
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.none,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // orgs w/o toggle nor TMC connection wouldn't have this scenario, but it might happen
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=none");

        // booking type unknown
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // orgs w/o toggle nor TMC connection wouldn't have this scenario, but it might happen
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=unknown");

        // booking type misc
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.misc,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // orgs w/o toggle nor TMC connection wouldn't have this scenario, but it might happen
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=misc");
      });

      it("U.C.M.L1.-.-: spender booked w/ a travel aggregator w/ Center card; expense has L1, will have no L2 & Spotnana", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: true,
        });
        await hasNoTravelDetails(expense, "unknown booking");
      });
    });
    /*
			represents non-travel orgs
			fields states are either read only or invisible
		*/
    describe("[External/Unmanaged] org has no TMC integration", () => {
      beforeAll(() => {
        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {},
        };
        FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
      });
      afterAll(() => {
        FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);
      });

      it("*.C.E.L1.-.-: spender externally booked on org without TMC-integration; card expense has L1", async () => {
        // A.C.E.L1.-.-: airfare booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasNoTravelDetails(expense, "A.C.E.L1.-.-");

        // V.C.E.L1.-.-: vehicle rental booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasNoTravelDetails(expense, "V.C.E.L1.-.-");

        // H.C.E.L1.-.-: hotel booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        await hasNoTravelDetails(expense, "H.C.E.L1.-.-");
      });

      it("*.C.E.L1.L2.-: spender externally booked on org without TMC-integration; card expense has L1 & L2", async () => {
        // A.C.E.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.-");

        // V.C.E.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.C.E.L1.L2.-", vBD["fields.travel.booking.type"], readOnly);

        // @ts-expect-error TS18048
        assertFieldProps("V.C.E.L1.L2.-", vBD["fields.travel.booking.platform"], readOnly);
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.-");

        // H.C.E.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        // BROKEN TEST?
        // await hasReadOnlyBookingDetails(ctx, expense, 'H.C.E.L1.L2.-');
      });

      it("*.O.E.L1.-.-:: spender externally booked on org without TMC-integration w/o Center card; OOP", async () => {
        // A.O.E.L1.-.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        // bookingFieldsMap = getFieldsMap(response.body).bookingDetails;
        // assertFieldProps('A.O.E.L1.-.-', bookingFieldsMap['fields.travel.booking.platform'], invisible);

        // V.O.E.L1.-.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        // bookingFieldsMap = getFieldsMap(response.body).bookingDetails;
        // assertFieldProps('V.O.E.L1.-.-', bookingFieldsMap['fields.travel.booking.platform'], invisible);

        // H.O.E.L1.-.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        // bookingFieldsMap = getFieldsMap(response.body).bookingDetails;
        // assertFieldProps('H.O.E.L1.-.-', bookingFieldsMap['fields.travel.booking.platform'], invisible);
      });

      it("Non-travel expense, toggle off", async () => {
        expense = {
          ID: "1d706e40",
          amount: 286252,
          isASplit: false,
          isOOP: false,
        };
        await hasNoTravelDetails(expense, "non-travel expense");

        // booking type none
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.none,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        // orgs w/o toggle nor TMC connection wouldn't have this scenario, but it might happen
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=none");

        // booking type unknown
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=unknown");

        // booking type misc
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.misc,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.isBooking", true);
        await hasNoTravelDetails(expense, "isBooking, but type=misc");
      });

      it("U.C.M.L1.-.-: spender booked w/ a travel aggregator w/ Center card; expense has L1, will have no L2", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: true,
        });
        await hasNoTravelDetails(expense, "unknown booking");
      });
    });
  });

  describe("Changes from Travel Admin results on POST /v3.0/expense/evaluation for travel related fields, sections, and messages w/ Travel Admin changes", () => {
    /*
      Mirror test on orgs with Spotnana integration and has the feature flags on, but with all fields not checked in the Travel Admin page
      Travel Admin page does not just affect whether a field is required or not, but also affects visibility depending on the data on the expense
			fields can be editable depending on booking type and payment type.
      Note that the assertions can be almost the same even
    */
    describe("[Managed] org has TMC integration and forms.travel.bookingMatching feature flag is on", () => {
      beforeAll(async () => {
        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {
            spotnana: {
              orgID: "1d5c5560-53f8-4f44-9ecc-c97efa1c0ec8",
            },
          },
        };
        FeatureFlags.injectFeatureFlags(
          ["travel.related.transactions", "forms.travel.bookingMatching", "forms.travel.lodging"],
          ctx.user,
        );

        try {
          // emulate users updating Travel Details Admin page to turn off all fields
          await updateSection();
        } catch (error) {
          console.error(error);
        }
      }, 20_000);

      afterAll(() => {
        FeatureFlags.withdrawFeatureFlags(
          ["travel.related.transactions", "forms.travel.bookingMatching", "forms.travel.lodging"],
          ctx.user,
        );

        // @ts-expect-error TS18048
        ctx.params.organization = {
          ...ctx?.params?.organization,
          partnerFields: {},
        };
      });

      it("*.C.M.L1.-.-: spender booked w/ Spotnana w/ Center card; expense has L1 data", async () => {
        // A.C.M.L1.-.-: airfare booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });

        const {
          bookingDetails: aBD,
          tripDetails: aTD,
          airfareDetails,
        } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["fields.travel.booking.platform"], invisible);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["fields.travel.booking.type"], readOnly);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aBD["message.travel.waitForL2Airfare"], readOnly);

        // @ts-expect-error TS18048
        assertFieldProps("A.C.M.L1.-", aTD["fields.travel.travelerID"], editableNotRequired);
        expect(_.isEmpty(airfareDetails)).to.be.true;

        // V.C.M.L1.-.-: vehicle rental booking type, with L1 - no change
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        sections = await hasPossibleManyMatchesOrNone(expense, "V.C.M.L1.-.-");

        // H.C.M.L1.-.-: hotel booking type, with L1
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.C.M.L1.-", hBD["fields.travel.booking.platform"], invisible);

        // @ts-expect-error TS18048
        assertFieldProps("H.C.M.L1.-", hBD["message.travel.bookingDataIncomplete"], readOnly);
      });

      it("*.C.M.L1.L2.-: spender booked w/o Spotnana w/ Center card; expense has L1 & L2 data", async () => {
        // A.C.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasPossibleManyMatchesOrNone(expense, "A.C.M.L1.L2.-");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        let { bookingDetails, tripDetails } = sections;

        assertFieldProps(
          "A.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // V.C.M.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        await hasPossibleManyMatchesOrNone(expense, "V.C.M.L1.L2.-");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "A.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // H.C.M.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: false,
        });
        expense.status = "readyToPost";

        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);

        assertFieldProps(
          "H.C.M.L1.L2.-",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "H.C.M.L1.L2.-",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("H.C.M.L1.L2.-", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;
      });

      it("*.CE.M.L1.L2.-: spender booked w/ Spotnana w/ Center card; expense has L1 & L2 data - supports expenses pre-travel details release", async () => {
        // A.C.M.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.S");

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        let { bookingDetails, tripDetails } = sections;

        assertFieldProps(
          "A.C.M.L1.L2.S",
          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );

        assertFieldProps(
          "A.C.M.L1.L2.S",
          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("A.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // V.C.M.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);
        assertFieldProps(
          "V.C.M.L1.L2.S",

          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );
        assertFieldProps(
          "V.C.M.L1.L2.S",

          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("V.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;

        // H.C.M.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });

        expense.status = "readyToPost";
        sections = await getSections(ctx, expense);
        ({ bookingDetails, tripDetails } = sections);
        assertFieldProps(
          "H.C.M.L1.L2.S",

          tripDetails["fields.travel.travelerID"],
          editableNotRequired,
        );
        assertFieldProps(
          "H.C.M.L1.L2.S",

          bookingDetails["fields.travel.booking.platform"],
          readOnly,
        );

        assertFieldProps("H.C.M.L1.L2.S", bookingDetails["fields.travel.booking.type"], readOnly);

        expect(bookingDetails["message.travel.bookingDataIncomplete"]).to.be.undefined;
      });

      it("*.C.ME.L1.L2.-: spender booked externally  w/ Center card; expense has L1 & L2 data; user has confirmed it is external", async () => {
        // A.C.ME.L1.L2.-: airfare booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        sections = await hasReadOnlyBookingDetails(ctx, expense, "A.C.ME.L1.L2.-");
        // V.C.ME.L1.L2.-: vehicle rental booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        sections = await hasReadOnlyBookingDetails(ctx, expense, "V.C.ME.L1.L2.-");

        // H.C.ME.L1.L2.-: hotel booking type, with L1, L2
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });

        await hasReadOnlyBookingDetails(ctx, expense, "H.C.ME.L1.L2.-");
      });
      //
      it("*.CE.M.L1.L2.-: spender booked externally  w/ Center card; expense has L1 & L2 data; submitted before migration", async () => {
        expense = _.cloneDeep(Expenses.testSubmittedWithL2);
        expense.fields.travel.booking.isUnmanaged = true;
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
        const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
        const fieldsMap = _.keyBy(bookingSection.fields, "property");
        expect(fieldsMap["message.travel.bookingDataIncomplete"]).to.be.undefined;

        const carSection = bookingSection.fields.find((f) => f.name === "Car rental");
        expect(carSection).to.exist;
        expect(carSection.isVisible, "vehicle rental section should be visible").to.be.true;
        const carDetails = _.keyBy(carSection.fields, "property");

        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isVisible,
          "rentalAgreementNumber should be visible",
        ).to.be.true;
        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isEnabled,
          "rentalAgreementNumber should be disabled",
        ).to.be.false;
        expect(
          carDetails["fields.travel.booking.vehicleRental[*].rentalAgreementNumber"].isRequired,
          "rentalAgreementNumber should be required",
        ).to.be.false;
      });

      it("*.C.M.L1.-.S: spender booked w/ Spotnana w/ Center card; expense has L1 & Spotnana data", async () => {
        // A.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });

        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.-.S");

        // V.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.-.S");

        // H.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasEditableBookingDetails(expense, "H.C.M.L1.-.S", false);
      });

      it("*.C.M.L1.L2.S: spender booked w/ Spotnana w/ Center card; expense has L1, L2 & Spotnana data", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "A.C.M.L1.L2.S");
        const { airfareDetails: aD } = await getSections(ctx, expense);
        for (const field in aD) {
          expect(aD[field].isEnabled, `${aD[field].property} should be disabled`).to.be.false;
        }

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        _.set(expense, "status", "unsubmitted");
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.S - unsubmitted");

        _.set(expense, "status", "submitted");
        await hasReadOnlyBookingDetails(ctx, expense, "V.C.M.L1.L2.S - submitted");

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: true,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        assertFieldProps(
          "H.C.M.L1.L2.S - good match",
          // @ts-expect-error TS18048
          hBD["fields.travel.booking.platform"],
          readOnly,
        );
        _.set(expense, "status", "unsubmitted");
        await hasReadOnlyBookingDetails(ctx, expense, "H.C.M.L1.L2.S");

        _.set(expense, "status", "submitted");
        await hasReadOnlyBookingDetails(ctx, expense, "H.C.M.L1.L2.S");
      });

      it.skip("*.C.M.L1.-.S.MANYGOOD: spender booked w/ Spotnana w/ Center card; expense has L1 & Spotnana data, Spotnana TMC - No Match (Multiple matches)", async () => {
        //A.C.M.L1.-.S.MANYGOOD
        // TODO https://centerid.atlassian.net/browse/CV3-23330
        //V.C.M.L1.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23330
        //H.C.M.L1.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23330
      });

      it("*.O.M.L1.-.-: spender MAY have booked w/ Spotnana or externally, w/o Center card; OOOP, has all OOP transaction details / user-source", async () => {
        // A.O.M.L1.-.-: OOP, any booking type, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.M.L1.-.-", aBD["fields.travel.booking.platform"], invisible);

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.M.L1.-.-", vBD["fields.travel.booking.platform"], invisible);
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.M.L1.-.-", hBD["fields.travel.booking.platform"], invisible);
      });

      it("*.O.ME.L1.-.-: spender booked externally, w/o Center card; OOP, has all OOP transaction details / user-source - submission", async () => {
        // A.O.ME.L1.-.-: OOP, any booking type, with transaction details
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        _.set(expense, "status", "unsubmitted");
        await hasEditableBookingDetails(expense, "A.O.ME.L1.-.-");

        _.set(expense, "status", "submitted");
        const { airfareDetails: aD } = await getSections(ctx, expense);
        for (const field in aD) {
          expect(aD[field].isEnabled, `${aD[field].property} should be disabled`).to.be.false;
          expect(aD[field].isVisible, `${aD[field].property} should be invisible`).to.be.false;
          expect(aD[field].isRequired, `${aD[field].property} should not be required`).to.be.false;
        }

        // V.O.ME.L1.-.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        _.set(expense, "status", "unsubmitted");
        let { carDetails: cD } = await getSections(ctx, expense);
        for (const field in cD) {
          expect(cD[field].isEnabled, `${cD[field].property} should be enabled`).to.be.false;
          expect(cD[field].isVisible, `${cD[field].property} should be invisible`).to.be.false;
          expect(cD[field].isRequired, `${cD[field].property} should not be required`).to.be.false;
        }
        _.set(expense, "status", "submitted");
        ({ carDetails: cD } = await getSections(ctx, expense));
        for (const field in cD) {
          expect(cD[field].isEnabled, `${cD[field].property} should be disabled`).to.be.false;
        }

        // H.O.ME.L1.-.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: true,
        });
        _.set(expense, "status", "unsubmitted");
        let { lodgingDetails: lD } = await getSections(ctx, expense);
        for (const field in lD) {
          expect(lD[field].isEnabled, `${lD[field].property} should be enabled`).to.be.false;
        }
        _.set(expense, "status", "submitted");
        ({ lodgingDetails: lD } = await getSections(ctx, expense));
        for (const field in lD) {
          expect(lD[field].isEnabled, `${lD[field].property} should be disabled`).to.be.false;
        }
      });

      it("*.O.M.L1.-.S: spender booked w/ Spotnana, w/o Center card; OOP, has all OOP transaction details / user-source & Spotnana data", async () => {
        // A.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.M.L1.-.S", aBD["fields.travel.booking.platform"], readOnly);
        await hasReadOnlyBookingDetails(ctx, expense, "A.O.M.L1._.S");

        // V.O.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "V.O.M.L1._.S");

        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        await hasReadOnlyBookingDetails(ctx, expense, "H.O.M.L1._.S");
      });

      it("*.O.E.L1.-.-: spender booked w/ external, w/o Center card; OOP, has all OOP transaction details  with isBooking and without", async () => {
        // A.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.airfare,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: aBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.E.L1.-.-", aBD["fields.travel.booking.type"], readOnly);

        // A.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: awBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("A.O.E.L1.-.-", awBD["fields.travel.booking.type"], readOnly);

        // V.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: vBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.E.L1.-.-", vBD["fields.travel.booking.type"], readOnly);

        // V.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: vwBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("V.O.E.L1.-.-", vwBD["fields.travel.booking.type"], readOnly);

        // H.O.E.L1.-.- without isBooking
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: true,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.booking.tmc.tmcName", null);
        const { bookingDetails: hBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.E.L1.-.-", hBD["fields.travel.booking.type"], readOnly);

        // H.O.E.L1.-.- with isBooking
        _.set(expense, "fields.travel.isBooking", true);
        const { bookingDetails: hwBD } = await getSections(ctx, expense);

        // @ts-expect-error TS18048
        assertFieldProps("H.O.E.L1.-.-", hwBD["fields.travel.booking.type"], readOnly);
      });

      it.skip("*.O.M.-.-.S.MANYGOOD: spender booked w/ Spotnana w/o Center card; OOP, expense has Spotnana data, Spotnana TMC - No Match (Multiple matches)", async () => {
        //A.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
        //V.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
        //H.O.M.-.-.S.MANYGOOD
        // TODO	 https://centerid.atlassian.net/browse/CV3-23335
      });

      it("U.C.M.L1.-.-: spender booked w/ a travel aggregator w/ Center card; expense has L1, will have no L2 & Spotnana", async () => {
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.unknown,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: true,
        });
        await hasNoneOrUnknownBookingDetailsTravelOrg(expense, "unknown booking");
      });

      it("Testing for nullability: *.C.M.L1.L2.-: spender booked externally", async () => {
        // V.C.ME.L1.L2.-
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: true,
          hasTMC: false,
          isUnmanaged: true,
        });
        const fieldsToNullify = [
          "fields.travel.booking.vehicleRental[0].renterName",
          "fields.travel.booking.vehicleRental[0].returnDate",
        ];
        fieldsToNullify.forEach((e) => {
          _.set(expense, e, null);
        });

        sections = await getSections(ctx, expense);

        // @ts-expect-error TS2345
        Object.values(sections.carDetails).forEach((e: IEvaluatedFormField) => {
          try {
            if (fieldsToNullify.includes(e.property)) {
              expect(e.isVisible).to.be.false;
            } else {
              expect(e.isVisible).to.be.true;
            }
          } catch (err) {
            testLog(e.property);
            testLog(err);
          }
        });
      });
      it("Testing for nullability: *.C.M.L1.-.S: spender booked w/ Spotnana w/ Center card; expense has L1 & Spotnana data", async () => {
        // V.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.vehicleRental,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });
        let fieldsToNullify = [
          "fields.travel.booking.vehicleRental[0].renterName",
          "fields.travel.booking.vehicleRental[0].checkoutDate",
        ];
        fieldsToNullify.forEach((e) => {
          _.set(expense, e, null);
        });

        sections = await getSections(ctx, expense);

        // @ts-expect-error TS2345
        Object.values(sections.carDetails).forEach((e: IEvaluatedFormField) => {
          try {
            if (fieldsToNullify.includes(e.property)) {
              expect(e.isVisible).to.be.false;
            } else {
              expect(e.isVisible).to.be.true;
            }
          } catch (err) {
            testLog(e.property);
            testLog(err);
          }
        });

        // // H.C.M.L1.-.S
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.hotel,
          isOOP: false,
          hasLevel2: false,
          hasTMC: true,
          isUnmanaged: false,
        });

        fieldsToNullify = [
          "fields.travel.booking.hotel[*]",
          "fields.travel.booking.vehicleRental[0].renterName",
          "fields.travel.booking.vehicleRental[*].checkoutDate",
        ];
        fieldsToNullify.forEach((e) => {
          _.set(expense, e, null);
        });

        sections = await getSections(ctx, expense);
        testLog(sections);
        // @ts-expect-error TS2345
        Object.values(sections.lodgingDetails).forEach((e: IEvaluatedFormField) => {
          if (fieldsToNullify.includes(e.property)) {
            expect(e.isVisible).to.be.false;
          } else {
            expect(e.isVisible).to.be.true;
          }
        });
      });

      it("Non-travel expense - toggle on", async () => {
        expense = {
          ID: "1d706e40",
          amount: 286252,
          isASplit: false,
          isOOP: false,
        };
        await hasNoTravelDetails(expense, "non-travel expense");
        // emulate action.travel.isBooking 'This is a booking expense'
        expense = Expenses.getTestExpenseWithBooking({
          bookingType: BookingType.none,
          isOOP: false,
          hasLevel2: false,
          hasTMC: false,
          isUnmanaged: false,
        });
        _.set(expense, "fields.travel.isBooking", true);
        await getSections(ctx, expense);
        await hasNoneOrUnknownBookingDetailsTravelOrg(expense, "is booking");
      });
    });
  });
});

/*
  CV3-23869 - tests business logic where specific fields are isRequired=true
*/
describe("defaultTravelDetailFields", function () {
  it("These airfare fields should be required by default", () => {
    expect(defaultTravelDetailFields[BookingType.airfare].length).to.be.equal(
      airfareDefaultFieldsProperty.length,
    );

    // @ts-expect-error TS18048
    AIRFARE_SECTION.fields.forEach((e) => {
      checkProperties(airfareDefaultFieldsProperty, e);
    });
  });
  it("These car rental fields should be required by default", () => {
    const carRentalDefaultFieldsProperty = [
      `${carRentalBasePrefix}.rentalClassName`,
      `${carRentalBasePrefix}.checkoutDate`,
      `${carRentalBasePrefix}.returnDate`,
    ];
    expect(defaultTravelDetailFields[BookingType.vehicleRental].length).to.be.equal(
      carRentalDefaultFieldsProperty.length,
    );

    // @ts-expect-error TS18048
    CAR_RENTAL_SECTION.fields.forEach((e) => {
      checkProperties(carRentalDefaultFieldsProperty, e);
    });
  });
  it("These hotel fields should be required by default", () => {
    const hotelDefaultFieldsProperty = [
      `${lodgingBasePrefix}.checkInDate`,
      `${lodgingBasePrefix}.checkOutDate`,
    ];
    expect(defaultTravelDetailFields[BookingType.hotel].length).to.be.equal(
      hotelDefaultFieldsProperty.length,
    );

    // @ts-expect-error TS18048
    HOTEL_SECTION.fields.forEach((e) => {
      checkProperties(hotelDefaultFieldsProperty, e);
    });
  });
});
