import * as fs from "fs";
import _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ConditionOperator, LogicalOperator } from "@core/rule-builder";
import { testLog } from "@core/test-utils";

import { CanBeUsedOnType } from "../Snapshots";
import { FieldUIType } from "../Types";
import { Fields, setup } from "./setup-unit-tests";

describe.sequential(
  "Download CSV with list items with visibility rules",
  { timeout: 30000 },
  function () {
    let fieldID;
    const filePath = `${__dirname}/filesForTests/test-fileName-visibility-rules.csv`;

    let testOrgField;
    let testOrgField2;

    beforeAll(async function () {
      await setup();
      // Create new field
      const fieldBody = {
        name: "CustomTestWithVisibilityRules",
        uiType: FieldUIType.list,
        values: [{ name: "list item 1" }],
      };

      const { body: createdField } = await Fields.create(fieldBody, 200);
      fieldID = createdField.ID;

      const { body: allFields } = await Fields.getAll(200);
      expect(allFields.length).be.not.equal(0);
      const visibilityConditionAllowedFields = allFields.filter(
        ({ canBeUsedOn }) =>
          _.isArray(canBeUsedOn) && canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionAllowedFields.length).to.not.equal(0);
      testOrgField = visibilityConditionAllowedFields.find(({ property }) => property === "amount");
      testOrgField2 = visibilityConditionAllowedFields.find(
        ({ ID }) => ![fieldID, testOrgField.ID].includes(ID),
      );
    });

    afterAll(async function () {
      await Fields.delete(fieldID, 204);
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        testLog(err);
      }
    });

    it("should correct export list items with converted operator (OF -> EQ)", async function () {
      const { body: field } = await Fields.getByID(fieldID, 200);

      const newRule = {
        if: LogicalOperator.Any,
        conditions: [
          {
            operator: ConditionOperator.OF,
            property: testOrgField2.property,
            value: ["value 2", "value 3", "value 4"],
            isExclusion: false,
          },
        ],
        listItems: [field.values[0].ID],
      };

      await Fields.addVisibilityRule(field.ID, newRule, 200);
      const exportResponse = await Fields.exportListItems(field.ID, 200, "false", "true");

      const buffer = Buffer.from("\ufeff" + exportResponse.body);
      fs.writeFileSync(filePath, buffer, "utf8");
      let bufferFromFile;
      try {
        bufferFromFile = fs.readFileSync(filePath);
      } catch {
        bufferFromFile = "error";
      }
      expect(bufferFromFile).to.not.equal("error");
      expect(bufferFromFile.length).to.not.equal(0);

      const listItems = ["value 2", "value 3", "value 4"];

      const fileDataArrayForCheck = String.fromCodePoint(...bufferFromFile);
      expect(fileDataArrayForCheck).not.to.have.string(ConditionOperator.OF);
      fileDataArrayForCheck.split("\n").forEach(function (row, index) {
        if (!index) return;
        const valueIndex = listItems.findIndex((item) => row.includes(item));
        expect(valueIndex).to.not.equal(-1);
        listItems.splice(valueIndex, 1);
      });

      await Fields.deleteVisibilityRules(
        fieldID,
        field.values.map(({ ID }) => ID),
        204,
      );
    });

    it("should correct export list items with duplicate amount column", async function () {
      const { body: field } = await Fields.getByID(fieldID, 200);

      const newRule = {
        if: LogicalOperator.All,
        conditions: [
          {
            operator: ConditionOperator.GT,
            property: testOrgField.property,
            value: 5,
            isExclusion: false,
          },
          {
            operator: ConditionOperator.LT,
            property: testOrgField.property,
            value: 10,
            isExclusion: false,
          },
        ],
        listItems: [field.values[0].ID],
      };

      await Fields.addVisibilityRule(field.ID, newRule, 200);
      const exportResponse = await Fields.exportListItems(field.ID, 200, "false", "true");

      const buffer = Buffer.from("\ufeff" + exportResponse.body);
      fs.writeFileSync(filePath, buffer, "utf8");
      let bufferFromFile;
      try {
        bufferFromFile = fs.readFileSync(filePath);
      } catch {
        bufferFromFile = "error";
      }
      expect(bufferFromFile).to.not.equal("error");
      expect(bufferFromFile.length).to.not.equal(0);

      const fileDataArrayForCheck = String.fromCodePoint(...bufferFromFile);
      expect(fileDataArrayForCheck).to.have.string("Amount");
      expect(fileDataArrayForCheck).to.have.string("AmountTwo");
    });

    it("should generate file without header, if includeVisibilityRules flag is false", async function () {
      const exportResponse = await Fields.exportListItems(fieldID, 200, "false", "false");

      const buffer = Buffer.from("\ufeff" + exportResponse.body);
      fs.writeFileSync(filePath, buffer, "utf8");
      let bufferFromFile;
      try {
        bufferFromFile = fs.readFileSync(filePath);
      } catch {
        bufferFromFile = "error";
      }
      expect(bufferFromFile).to.not.equal("error");
      expect(bufferFromFile.length).to.not.equal(0);

      const fileDataArrayForCheck = String.fromCodePoint(...bufferFromFile).split("\n");
      expect(fileDataArrayForCheck).to.have.lengthOf(1);
    });

    it("export must pass if there is a deactivated field in visibility rule", async function () {
      const fieldBody = {
        name: "DeactivatedField",
        uiType: FieldUIType.list,
        values: [{ name: "list item 1" }],
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const { body: field1 } = await Fields.getByID(createdField.ID, 200);
      const { body: field2 } = await Fields.getByID(fieldID, 200);

      const newRule = {
        if: LogicalOperator.All,
        conditions: [
          {
            operator: ConditionOperator.GT,
            property: field1.property,
            value: field1.values[0].name,
            isExclusion: false,
          },
          {
            operator: ConditionOperator.LT,
            property: testOrgField.property,
            value: 10,
            isExclusion: false,
          },
        ],
        listItems: [field2.values[0].ID],
      };
      await Fields.addVisibilityRule(fieldID, newRule, 200);
      await Fields.delete(field1.ID, 204);
      await Fields.exportListItems(fieldID, 200, "false", "true");
    });
  },
);
