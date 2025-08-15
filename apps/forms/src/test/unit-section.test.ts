import { beforeAll, describe, expect, it } from "vitest";

import { SectionUIType } from "../Snapshots";
import { AIRFARE_SECTION } from "../standard-items/sections/airfare.section";
import { getAirfareRules } from "../standard-items/sections/formFieldRules/airfare";
import { Sections, setup } from "./setup-unit-tests";

describe("Sections tests", function () {
  beforeAll(setup);

  describe("GET /v3.0/sections", function () {
    it("should get list of standard sections", async function () {
      const response = await Sections.getAll(200, true);
      expect(response.body.length).to.equal(8);
      const airfareSection = response.body.find(
        (section) => section.uiType === SectionUIType.Airfare,
      );
      airfareSection.fields.forEach((f, index) => {
        // @ts-expect-error TS18048
        expect(f.property).to.equal(AIRFARE_SECTION.fields[index].property);

        // @ts-expect-error TS18048
        expect(f.isRequired).to.equal(AIRFARE_SECTION.fields[index].isRequired);
      });

      // @ts-expect-error TS18048
      expect(airfareSection.fields.length).to.equal(AIRFARE_SECTION.fields.length);
      const tripDetailsSection = response.body.find((section) => section.name === "Trip Details");
      const bookingSection = response.body.find(
        (section) => section.uiType === SectionUIType.Booking,
      );
      const forexDetailsSection = response.body.find(
        (section) => section.uiType === SectionUIType.ForexDetails,
      );
      const OOPDetailsSection = response.body.find(
        (section) =>
          section.name === "OOP Transaction Details" &&
          section.uiType !== SectionUIType.ForexDetails,
      );
      expect(tripDetailsSection).to.exist;
      expect(bookingSection).to.exist;
      expect(forexDetailsSection).to.exist;
      expect(OOPDetailsSection).to.exist;
    });
  });

  // Note: Individual tests are dependent on each other so can only be run as part of the entire described "suite"
  describe("PUT /v3.0/sections/{sectionID}/fields/{fieldID}", function () {
    it("should update field in section", async function () {
      let response = await Sections.getAll(200);
      // check airfare
      const airfareSection = response.body.find(
        (section) => section.uiType === SectionUIType.Airfare,
      );
      let [testField] = airfareSection.fields;

      // @ts-expect-error TS18048
      expect(testField.property).to.equal(AIRFARE_SECTION.fields[0].property);
      let newIsRequiredValue = !testField.isRequired;

      await Sections.updateSectionField(204, airfareSection.ID, testField.ID, {
        isRequired: newIsRequiredValue,
      });
      response = await Sections.getAll(200);
      const updatedAirfareSection = response.body.find(
        (section) => section.uiType === SectionUIType.Airfare,
      );
      expect(updatedAirfareSection.fields[0].property).to.equal(testField.property);
      expect(updatedAirfareSection.fields[0].isRequired).to.equal(newIsRequiredValue);

      // check lodging
      const lodgingSection = response.body.find(
        (section) => section.uiType === SectionUIType.Lodging,
      );
      [testField] = lodgingSection.fields;
      newIsRequiredValue = !testField.isRequired;
      await Sections.updateSectionField(204, lodgingSection.ID, testField.ID, {
        isRequired: newIsRequiredValue,
      });
      response = await Sections.getAll(200);
      const updatedLodgingSection = response.body.find(
        (section) => section.uiType === SectionUIType.Lodging,
      );
      expect(updatedLodgingSection.fields[0].property).to.equal(testField.property);
      expect(updatedLodgingSection.fields[0].isRequired).to.equal(newIsRequiredValue);

      // check car rental
      const carRentalSection = response.body.find(
        (section) => section.uiType === SectionUIType.CarRental,
      );
      [testField] = carRentalSection.fields;
      newIsRequiredValue = !testField.isRequired;
      await Sections.updateSectionField(204, carRentalSection.ID, testField.ID, {
        isRequired: newIsRequiredValue,
      });
      response = await Sections.getAll(200);
      const updatedCarRentalSection = response.body.find(
        (section) => section.uiType === SectionUIType.CarRental,
      );
      expect(updatedCarRentalSection.fields[0].property).to.equal(testField.property);
      expect(updatedCarRentalSection.fields[0].isRequired).to.equal(newIsRequiredValue);
    });

    it("should update rules in airfare section", async function () {
      let response = await Sections.getAll(200);
      let airfareSection = response.body.find(
        (section) => section.uiType === SectionUIType.Airfare,
      );
      expect(airfareSection.ID).to.exist;
      expect(airfareSection.fields).to.exist;

      // Set isRequired = true for field
      await Sections.updateSectionField(204, airfareSection.ID, airfareSection.fields[0].ID, {
        isRequired: true,
      });
      response = await Sections.getAll(200);
      airfareSection = response.body.find((section) => section.uiType === SectionUIType.Airfare);

      const [{ rules }] = airfareSection.fields;
      const standardItemRuleOfTicketNumberField = getAirfareRules(
        airfareSection.fields[0].property,
      );
      expect(rules.length).to.equal(standardItemRuleOfTicketNumberField.length);
      expect(rules[8].actions[0].property).to.equal("isEnabled");
      expect(rules[8].actions[0].value).to.equal(true);
      expect(rules[8].actions[1].property).to.equal("isVisible");
      expect(rules[8].actions[1].value).to.equal(true);
      expect(rules[9].actions[2].property).to.equal("isVisible");
      expect(rules[9].actions[2].value).to.equal(true);

      // Set isRequired = false for field
      await Sections.updateSectionField(204, airfareSection.ID, airfareSection.fields[0].ID, {
        isRequired: false,
      });
      response = await Sections.getAll(200);
      airfareSection = response.body.find((section) => section.uiType === SectionUIType.Airfare);

      const rulesAfter = airfareSection.fields[0].rules;
      expect(rulesAfter.length).to.equal(standardItemRuleOfTicketNumberField.length);
      expect(rulesAfter[8].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[8].actions[0].value).to.equal(true);
      expect(rulesAfter[8].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[8].actions[1].value).to.equal(true);
      expect(rulesAfter[9].actions[2].property).to.equal("isVisible");
      expect(rulesAfter[9].actions[2].value).to.equal(true);
    });

    it.skip("should update rules in lodging section", async function () {
      let response = await Sections.getAll(200);
      let lodgingSection = response.body.find(
        (section) => section.uiType === SectionUIType.Lodging,
      );

      const [{ rules }] = lodgingSection.fields.slice(3, 4);
      expect(rules.length).to.equal(8);
      expect(rules[5].actions[0].property).to.equal("isEnabled");
      expect(rules[5].actions[0].value).to.equal(true);
      expect(rules[5].actions[1].property).to.equal("isVisible");
      expect(rules[5].actions[1].value).to.equal(true);
      expect(rules[6].actions[0].property).to.equal("isEnabled");
      expect(rules[5].actions[0].value).to.equal(true);
      expect(rules[6].actions[1].property).to.equal("isVisible");
      expect(rules[6].actions[1].value).to.equal(true);
      expect(rules[7].actions[0].property).to.equal("isEnabled");
      expect(rules[7].actions[0].value).to.equal(true);

      await Sections.updateSectionField(204, lodgingSection.ID, lodgingSection.fields[3].ID, {
        isRequired: false,
      });
      response = await Sections.getAll(200);
      lodgingSection = response.body.find((section) => section.uiType === SectionUIType.Lodging);

      const rulesAfter = lodgingSection.fields[3].rules;
      expect(rulesAfter.length).to.equal(8);
      expect(rulesAfter[5].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[5].actions[0].value).to.equal(true);
      expect(rulesAfter[5].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[5].actions[1].value).to.equal(false);
      expect(rulesAfter[6].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[6].actions[0].value).to.equal(true);
      expect(rulesAfter[6].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[6].actions[1].value).to.equal(false);
      expect(rulesAfter[7].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[7].actions[0].value).to.equal(true);
    });

    it.skip("should update rules in carRental section", async function () {
      let response = await Sections.getAll(200);
      let carRentalSection = response.body.find(
        (section) => section.uiType === SectionUIType.CarRental,
      );

      const [{ rules }] = carRentalSection.fields.slice(2, 3);
      expect(rules.length).to.equal(11);
      expect(rules[6].actions[0].property).to.equal("isEnabled");
      expect(rules[6].actions[0].value).to.equal(true);
      expect(rules[6].actions[1].property).to.equal("isVisible");
      expect(rules[6].actions[1].value).to.equal(true);
      expect(rules[7].actions[0].property).to.equal("isEnabled");
      expect(rules[7].actions[0].value).to.equal(true);
      expect(rules[7].actions[1].property).to.equal("isVisible");
      expect(rules[7].actions[1].value).to.equal(true);
      expect(rules[8].actions[0].property).to.equal("isEnabled");
      expect(rules[8].actions[0].value).to.equal(true);
      expect(rules[8].actions[1].property).to.equal("isVisible");
      expect(rules[8].actions[1].value).to.equal(true);
      expect(rules[9].actions[0].property).to.equal("isEnabled");
      expect(rules[9].actions[0].value).to.equal(true);
      expect(rules[9].actions[1].property).to.equal("isVisible");
      expect(rules[9].actions[1].value).to.equal(true);

      await Sections.updateSectionField(204, carRentalSection.ID, carRentalSection.fields[2].ID, {
        isRequired: false,
      });
      response = await Sections.getAll(200);
      carRentalSection = response.body.find(
        (section) => section.uiType === SectionUIType.CarRental,
      );

      const rulesAfter = carRentalSection.fields[2].rules;
      expect(rulesAfter.length).to.equal(11);
      expect(rulesAfter[6].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[6].actions[0].value).to.equal(false);
      expect(rulesAfter[6].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[6].actions[1].value).to.equal(true);
      expect(rulesAfter[7].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[7].actions[0].value).to.equal(false);
      expect(rulesAfter[7].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[7].actions[1].value).to.equal(true);
      expect(rulesAfter[8].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[8].actions[0].value).to.equal(true);
      expect(rulesAfter[8].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[8].actions[1].value).to.equal(true);
      expect(rulesAfter[9].actions[0].property).to.equal("isEnabled");
      expect(rulesAfter[9].actions[0].value).to.equal(false);
      expect(rulesAfter[9].actions[1].property).to.equal("isVisible");
      expect(rulesAfter[9].actions[1].value).to.equal(false);
    });
  });
});
