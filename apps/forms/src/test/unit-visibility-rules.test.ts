import _ from "lodash";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ConditionOperator, LogicalOperator } from "@core/rule-builder";
import { testLog } from "@core/test-utils";

import { CanBeUsedOnType } from "../Snapshots";
import { FieldUIType, type IField, type IFieldEvaluation, type IListItem } from "../Types";
import { Fields, setup } from "./setup-unit-tests";

describe("Fields visibility rules tests", function () {
  beforeAll(async () => {
    await setup();
  });

  describe("POST /v3.0/fields/{fieldID}/visibilityRules", function () {
    let orgFields: IField[];
    let visibilityConditionAllowedFields: IField[];
    let visibilityConditionNotAllowedFields: IField[];
    let testField: IField;
    let testListItem1: IListItem;
    let testListItem2: IListItem;
    let testListItem3: IListItem;
    let listItems;
    let testOrgField2;
    let testOrgField3;
    let testOrgField4;
    let testOrgField5;

    beforeEach(async () => {
      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      visibilityConditionAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          _.isArray(canBeUsedOn) && canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionAllowedFields.length).to.not.equal(0);
      visibilityConditionNotAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          !_.isArray(canBeUsedOn) ||
          _.isEmpty(canBeUsedOn) ||
          !canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionNotAllowedFields.length).to.not.equal(0);
      const fieldBody = {
        values: [{ name: "Value 1" }, { name: "Value 2" }, { name: "Value 3" }],
        name: "Add and replace visibility rules",
        uiType: FieldUIType.list,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(newFieldResponse.body.ID, 200);
      testField = createdField;

      // @ts-expect-error TS2488
      listItems = [...testField.values];
      [testListItem1, testListItem2, testListItem3] = listItems;

      // and get another one field from the form for references in rule
      testOrgField2 = visibilityConditionAllowedFields.find((field) => field.ID !== testField.ID);
      testOrgField3 = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID && field.ID !== testOrgField2.ID,
      );
      testOrgField4 = visibilityConditionAllowedFields.find(
        (field) => field.property === "paymentType",
      );
      testOrgField5 = visibilityConditionAllowedFields.find(
        (field) => field.property === "receipt",
      );
      expect(testField.visibilityRules).to.be.an("array").and.to.have.lengthOf(0);
    });

    it("Should use the same rule for identical conditions and if", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "newRule value",
          },
        ],
        listItems: [],
      };
      const { body: createdRule1 } = await Fields.addVisibilityRule(
        testField.ID,
        {
          ...newRule,
          listItems: [testListItem1.ID],
        },
        200,
      );

      const { body: updatedField1 } = await Fields.getByID(testField.ID, 200);
      expect(updatedField1.visibilityRuleFields).toEqual([newRule.conditions[0]?.property]);

      expect(updatedField1?.values).to.have.lengthOf(3);
      expect(updatedField1.values[0].ruleIDs).to.include(createdRule1.ID);
      expect(updatedField1.values[1].ruleIDs).to.have.lengthOf(0);
      expect(updatedField1.values[2].ruleIDs).to.have.lengthOf(0);

      const { body: createdRule2 } = await Fields.addVisibilityRule(
        testField.ID,
        {
          ...newRule,
          listItems: [testListItem1.ID, testListItem2.ID],
        },
        200,
      );
      expect(createdRule2.ID).to.be.equal(createdRule1.ID);

      const { body: updatedField2 } = await Fields.getByID(testField.ID, 200);
      expect(updatedField2?.values).to.have.lengthOf(3);
      expect(updatedField2.values[0].ruleIDs).to.include(createdRule1.ID);
      expect(updatedField2.values[1].ruleIDs).to.include(createdRule1.ID);
      expect(updatedField2.values[2].ruleIDs).to.have.lengthOf(0);

      const { body: createdRule3 } = await Fields.addVisibilityRule(
        testField.ID,
        {
          ...newRule,
          listItems: [testListItem1.ID, testListItem2.ID, testListItem3.ID],
        },
        200,
      );
      expect(createdRule3.ID).to.be.equal(createdRule1.ID);

      const { body: updatedField } = await Fields.getByID(testField.ID, 200);
      expect(updatedField.visibilityRuleFields).toEqual([newRule.conditions[0]?.property]);

      updatedField?.values?.forEach((value) => {
        expect(value.ruleIDs).to.include(createdRule1.ID);
      });

      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "newRule2 value",
          },
        ],
        listItems: [testListItem1.ID],
      };
      const { body: updatedField4 } = await Fields.addVisibilityRule(testField.ID, newRule2, 200);

      await Fields.replaceVisibilityRule(
        testField.ID,
        {
          ...newRule2,
          listItems: [testListItem2.ID, testListItem3.ID],
        },
        200,
      );

      const { body: replacedField } = await Fields.getByID(testField.ID, 200);
      expect(updatedField.visibilityRuleFields).toEqual([newRule.conditions[0]?.property]);

      expect(replacedField.visibilityRules).to.have.lengthOf(2);
      expect(replacedField.values[0].ruleIDs).to.have.lengthOf(2);
      expect(replacedField.values[1].ruleIDs).to.have.lengthOf(1);
      expect(replacedField.values[2].ruleIDs).to.have.lengthOf(1);
      expect(replacedField.values[1].ruleIDs[0]).to.equal(updatedField4.ID);
      expect(replacedField.values[2].ruleIDs[0]).to.equal(updatedField4.ID);

      await Fields.replaceVisibilityRule(
        testField.ID,
        {
          ...newRule2,
          listItems: [testListItem1.ID, testListItem2.ID, testListItem3.ID],
        },
        200,
      );
      const { body: replacedField1 } = await Fields.getByID(testField.ID, 200);
      expect(replacedField1.visibilityRuleFields).toEqual([newRule.conditions[0]?.property]);

      expect(replacedField1.visibilityRules).to.have.lengthOf(1);
    });
    it("Should update visibilityRuleFields when viz rules are updated", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "newRule 1 value",
          },
        ],
        listItems: [testListItem1.ID],
      };
      const { body: updatedField1 } = await Fields.addVisibilityRule(testField.ID, newRule, 200);
      const newRule2 = {
        if: "any",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "newRule 2 value",
          },
        ],
        listItems: [testListItem2.ID],
      };
      const { body: updatedField2 } = await Fields.addVisibilityRule(testField.ID, newRule2, 200);

      const { body: field } = await Fields.getByID(testField.ID, 200);

      expect(field.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
      ]);

      const newRule3 = {
        if: "any",
        conditions: [
          {
            operator: "eq",
            property: testOrgField4.property,
            value: "newRule 3 value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      await Fields.updateVisibilityRule(testField.ID, updatedField1.ID, newRule3, 200);
      const { body: updatedDependencyField } = await Fields.getByID(testField.ID, 200);
      expect(updatedDependencyField.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
        newRule3.conditions[0]?.property,
      ]);
      const newRule5 = {
        if: "any",
        conditions: [
          {
            operator: "eq",
            property: testOrgField5.property,
            value: "newRule 5 value",
          },
        ],
        listItems: [testListItem2.ID],
      };
      await Fields.updateVisibilityRule(testField.ID, updatedField2.ID, newRule5, 200);
      const { body: updatedDependencyField2 } = await Fields.getByID(testField.ID, 200);

      expect(updatedDependencyField2.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
        newRule3.conditions[0]?.property,
        newRule5.conditions[0]?.property,
      ]);
    });
    it("Should use the same rule for updating rules", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "newRule 1 value",
          },
        ],
        listItems: [testListItem1.ID],
      };
      const { body: updatedField1 } = await Fields.addVisibilityRule(testField.ID, newRule, 200);
      const newRule2 = {
        if: "any",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "newRule 2 value",
          },
        ],
        listItems: [testListItem2.ID],
      };
      const { body: updatedField2 } = await Fields.addVisibilityRule(testField.ID, newRule2, 200);

      const { body: field } = await Fields.getByID(testField.ID, 200);
      expect(field.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
      ]);
      const updatedRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: "newRule 1 value",
          },
        ],
        listItems: [testListItem2.ID, testListItem3.ID],
      };
      await Fields.updateVisibilityRule(testField.ID, updatedField2.ID, updatedRule, 200);
      const { body: update } = await Fields.getByID(testField.ID, 200);
      console.log(update.visibilityRuleFields);
      expect(update.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
      ]);
      expect(update.visibilityRules).to.have.lengthOf(1);
      expect(update.visibilityRules[0].ID).to.equal(updatedField1.ID);
      expect(update.values[0].ruleIDs).to.have.lengthOf(1);
      expect(update.values[0].ruleIDs[0]).to.equal(updatedField1.ID);
      expect(update.values[1].ruleIDs).to.have.lengthOf(1);
      expect(update.values[1].ruleIDs[0]).to.equal(updatedField1.ID);
      expect(update.values[2].ruleIDs).to.have.lengthOf(1);
      expect(update.values[2].ruleIDs[0]).to.equal(updatedField1.ID);
    });

    it("should allow to add visibility rule to the field", async function () {
      testLog("should allow to add visibility rule to the field");
      const firstRuleListItems = [testListItem1.ID, testListItem2.ID, testListItem3.ID];

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: true,
          },
        ],
        listItems: firstRuleListItems,
      };

      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      await Fields.addVisibilityRule(testField.ID, newRule, 200);
      await Fields.addVisibilityRule(testField.ID, newRule2, 200);
      const { body: updatedField } = await Fields.getByID(testField.ID, 200);

      expect(updatedField.visibilityRules.length).to.equal(2);
      expect(updatedField.visibilityRuleFields).toEqual([
        newRule.conditions[0]?.property,
        newRule2.conditions[0]?.property,
      ]);

      updatedField.visibilityRules.forEach((createdRule) => expect(createdRule.ID).to.exist);

      expect(updatedField.visibilityRules).to.have.deep.members([
        {
          if: newRule.if,
          conditions: newRule.conditions,
          ID: updatedField.visibilityRules[0].ID,
        },
        {
          if: newRule2.if,
          conditions: newRule2.conditions,
          ID: updatedField.visibilityRules[1].ID,
        },
      ]);

      // check list items for the first rule
      firstRuleListItems.forEach((listItem) => {
        const changedValue = updatedField.values.find((value) => value.ID === listItem);

        expect(changedValue.ruleIDs).to.be.an("array");

        expect(changedValue.ruleIDs).to.deep.include(updatedField.visibilityRules[0].ID);
      });

      // check list item for second rule
      const changedValue = updatedField.values.find((value) => value.ID === newRule2.listItems[0]);

      expect(changedValue.ruleIDs).to.be.an("array");
      expect(changedValue.ruleIDs.length).to.equal(2);

      expect(changedValue.ruleIDs).to.have.deep.members([
        updatedField.visibilityRules[0].ID,
        updatedField.visibilityRules[1].ID,
      ]);
    });

    it("empty conditions", async function () {
      const newRule = {
        if: "all",
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include('requires property "conditions"');
    });

    it("invalid condition property", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "non-existing property",
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include(
        "Invalid rule body: Rule condition have invalid property",
      );
    });

    it("condition property not allowed for using on approvalRule", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",

            // @ts-expect-error TS2532
            property: visibilityConditionNotAllowedFields[0].property,
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include(
        "Invalid rule body: Rule condition have invalid property",
      );
    });

    it("condition property references current field", async function () {
      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testField.property,
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include(
        "Invalid rule body: Rule condition have invalid property",
      );
    });

    it("invalid condition operator", async function () {
      const { property } = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID,
      )!;

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "incorrect operator",
            property,
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include(
        "Rule condition have invalid operator: incorrect operator",
      );
    });

    it("should allow to replace visibility rules with new rules", async function () {
      testLog("should allow to replace visibility rules with new rules");
      const firstRuleListItems = [testListItem1.ID, testListItem2.ID, testListItem3.ID];

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: true,
          },
        ],
        listItems: firstRuleListItems,
      };

      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField3.property,
            value: "some value",
          },
        ],
        listItems: firstRuleListItems,
      };

      await Fields.addVisibilityRule(testField.ID, newRule, 200);
      const { body: updatedField1 } = await Fields.getByID(testField.ID, 200);
      expect(updatedField1.visibilityRules.length).to.equal(1);
      expect(updatedField1.visibilityRuleFields).toEqual([newRule.conditions[0]?.property]);

      await Fields.replaceVisibilityRule(testField.ID, newRule2, 200);

      const { body: updatedField } = await Fields.getByID(testField.ID, 200);
      expect(updatedField.visibilityRuleFields).toEqual([
        newRule?.conditions[0]?.property,
        newRule2?.conditions[0]?.property,
      ]);

      expect(updatedField.visibilityRules.length).to.equal(1);

      updatedField.visibilityRules.forEach((createdRule) => expect(createdRule.ID).to.exist);
      // check list items for the first rule
      firstRuleListItems.forEach((listItem) => {
        const changedValue = updatedField.values.find((value) => value.ID === listItem);
        expect(changedValue.ruleIDs).to.be.an("array");
        expect(changedValue.ruleIDs.length).to.equal(1);
        expect(changedValue.ruleIDs).to.deep.include(updatedField.visibilityRules[0].ID);
      });
    });

    it("shouldn't allow to add field rule with invalid 'if' operator", async function () {
      const testOrgFieldX: IField = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID,
      )!;

      const newRule = {
        if: "invalid logical operator",
        conditions: [
          {
            operator: "eq",
            property: testOrgFieldX.property,
            value: "some value",
          },
        ],
        listItems: [testListItem1.ID],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include(
        "Rule have invalid 'if' operator: invalid logical operator",
      );
    });

    it.skip("shouldn't allow to add field rule with invalid 'listItemName'", async function () {
      const { property } = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID,
      )!;

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property,
            value: true,
          },
        ],
        listItems: ["non-existing-value"],
      };

      const { body } = await Fields.addVisibilityRule(testField.ID, newRule, 400);
      expect(body.errorMessage).to.include("Invalid listItemName");
    });
  });

  describe("PUT /v3.0/fields/{fieldID}/visibilityRules/{ruleID}", function () {
    let orgFields: IField[];
    let visibilityConditionAllowedFields: IField[];
    let visibilityConditionNotAllowedFields: IField[];
    let testField: IField;
    let testListItem: IListItem;
    let testOrgField2: IField;
    let testOrgField3: IField;
    let testRuleID: string;

    beforeAll(async () => {
      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200, null, null, "false");
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      visibilityConditionAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          _.isArray(canBeUsedOn) && canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionAllowedFields.length).to.not.equal(0);

      visibilityConditionNotAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          !_.isArray(canBeUsedOn) ||
          _.isEmpty(canBeUsedOn) ||
          !canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionNotAllowedFields.length).to.not.equal(0);

      testField = await Fields.getVisibilityRulesReadyField(orgFields);

      // @ts-expect-error TS2322
      testListItem = testField.values.find((item) => _.isEmpty(item.ruleIDs));

      // @ts-expect-error TS2322
      testOrgField2 = visibilityConditionAllowedFields.find((field) => field.ID !== testField.ID);

      // @ts-expect-error TS2322
      testOrgField3 = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID && field.ID !== testOrgField2.ID,
      );

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: testOrgField2.property,
            value: true,
          },
        ],
        listItems: [testListItem.ID],
      };

      await Fields.addVisibilityRule(testField.ID, newRule, 200);
      const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
      testField = testFieldBody;

      // @ts-expect-error TS18048
      testRuleID = testField.visibilityRules[0].ID;
    });

    describe("shouldn't allow to update visibility rule with invalid conditions", () => {
      it("empty conditions", async function () {
        const updatedRule = {
          if: "all",
          listItems: [testListItem.ID],
        };

        const { body } = await Fields.updateVisibilityRule(
          testField.ID,
          testRuleID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include('requires property "conditions"');
      });

      it("invalid condition property", async function () {
        const updatedRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "non-existing property",
              value: "some value",
            },
          ],
          listItems: [testListItem.ID],
        };

        const { body } = await Fields.updateVisibilityRule(
          testField.ID,
          testRuleID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          "Invalid rule body: Rule condition have invalid property",
        );
      });

      it("condition property not allowed for using on ruleCondition", async function () {
        const updatedRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",

              // @ts-expect-error TS2532
              property: visibilityConditionNotAllowedFields[0].property,
              value: "some value",
            },
          ],
          listItems: [testListItem.ID],
        };

        const { body } = await Fields.updateVisibilityRule(
          testField.ID,
          testRuleID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          "Invalid rule body: Rule condition have invalid property",
        );
      });

      it("condition property references current field", async function () {
        const updatedRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testField.property,
              value: "some value",
            },
          ],
          listItems: [testListItem.ID],
        };

        const { body } = await Fields.updateVisibilityRule(
          testField.ID,
          testRuleID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          "Invalid rule body: Rule condition have invalid property",
        );
      });

      it("invalid condition operator", async function () {
        const { property } = visibilityConditionAllowedFields.find(
          (field) => field.ID !== testField.ID,
        )!;

        const updatedRule = {
          if: "all",
          conditions: [
            {
              operator: "incorrect operator",
              property,
              value: "some value",
            },
          ],
          listItems: [testListItem.ID],
        };

        const { body } = await Fields.updateVisibilityRule(
          testField.ID,
          testRuleID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          "Rule condition have invalid operator: incorrect operator",
        );
      });
    });

    it("shouldn't allow to update field rule with invalid 'if' operator", async function () {
      const { property } = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID,
      )!;

      const updatedRule = {
        if: "invalid logical operator",
        conditions: [
          {
            operator: "eq",
            property,
            value: "some value",
          },
        ],
        listItems: [testListItem.ID],
      };

      const { body } = await Fields.updateVisibilityRule(
        testField.ID,
        testRuleID,
        updatedRule,
        400,
      );
      expect(body.errorMessage).to.include(
        "Rule have invalid 'if' operator: invalid logical operator",
      );
    });

    it("shouldn't allow to update field rule with invalid 'ruleID'", async function () {
      const { property } = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID,
      )!;

      const updatedRule = {
        if: "any",
        conditions: [
          {
            operator: "eq",
            property,
            value: "some value",
          },
        ],
        listItems: [testListItem.ID],
      };

      const { body } = await Fields.updateVisibilityRule(testField.ID, "ruleID", updatedRule, 404);
      expect(body.errorMessage).to.include("Invalid ruleID");
    });

    describe("Visibility rule invelid list items", () => {
      let testListField: IField;
      let testVisibilityRule;

      beforeEach(async () => {
        const fieldBody = {
          values: [
            {
              name: "Test 1",
            },
            {
              name: "Test 2",
            },
            {
              name: "Test 3",
            },
          ],
          name: "A dropdown",
          uiType: FieldUIType.list,
        };

        const {
          body: { ID },
        } = await Fields.create(fieldBody, 200);
        const { body } = await Fields.getByID(ID, 200);
        testListField = body;

        const testListItemIDs = [
          // @ts-expect-error TS18048
          testListField.values[0].ID,
          // @ts-expect-error TS18048
          testListField.values[1].ID,
          // @ts-expect-error TS18048
          testListField.values[2].ID,
        ];

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          listItems: testListItemIDs,
        };

        await Fields.addVisibilityRule(testListField.ID, newRule, 200);
        const { body: testFieldBody } = await Fields.getByID(testListField.ID, 200);
        testListField = testFieldBody;

        expect(testListField.visibilityRules).to.have.lengthOf(1);

        // @ts-expect-error TS18048
        [testVisibilityRule] = testListField.visibilityRules;
      });

      it("shouldn't allow to replace visibility rule for not existing list item", async function () {
        testLog("shouldn't allow to replace visibility rule for not existing list item");
        const nonExistingItemID = "not-existing-list-item-id";
        const updatedRule = {
          if: "any",
          conditions: [
            {
              operator: "neq",
              property: testOrgField3.property,
              value: false,
            },
          ],

          // @ts-expect-error TS18048
          listItems: [testListField.values[0].ID, nonExistingItemID],
        };
        const { body } = await Fields.updateVisibilityRule(
          testListField.ID,
          testVisibilityRule.ID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          `List item ${nonExistingItemID} doesn't have ${testVisibilityRule.ID} visibility rule.`,
        );
      });

      it("shouldn't allow to replace visibility rule for not used list item", async function () {
        testLog("shouldn't allow to replace visibility rule for not used list item");
        const anotherValidListField = await Fields.getVisibilityRulesReadyField(orgFields);
        const updatedRule = {
          if: "any",
          conditions: [
            {
              operator: "neq",
              property: testOrgField3.property,
              value: false,
            },
          ],

          // @ts-expect-error TS18048
          listItems: [testListField.values[0].ID, anotherValidListField.ID],
        };
        const { body } = await Fields.updateVisibilityRule(
          testListField.ID,
          testVisibilityRule.ID,
          updatedRule,
          400,
        );
        expect(body.errorMessage).to.include(
          `List item ${anotherValidListField.ID} doesn't have ${testVisibilityRule.ID} visibility rule.`,
        );
      });
    });

    describe("should allow to update visibility rule of the field", function () {
      beforeEach(async () => {
        const fieldBody = {
          values: [
            {
              name: "Test 1",
            },
            {
              name: "Test 2",
            },
            {
              name: "Test 3",
            },
          ],
          name: "A dropdown",
          uiType: FieldUIType.list,
        };

        const {
          body: { ID },
        } = await Fields.create(fieldBody, 200);
        const { body } = await Fields.getByID(ID, 200);
        testField = body;

        // @ts-expect-error TS18048
        const testListItemIDs = [testField.values[0].ID, testField.values[1].ID];

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          listItems: testListItemIDs,
        };

        await Fields.addVisibilityRule(testField.ID, newRule, 200);
        const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
        testField = testFieldBody;
        expect(testField.visibilityRules).to.have.lengthOf(1);
      });

      it("update visibility rule entirely for all list items it is used in", async function () {
        testLog("update visibility rule entirely for all list items it is used in");

        // @ts-expect-error TS18048
        const testListItemIDs = [testField.values[0].ID, testField.values[1].ID];

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          listItems: testListItemIDs,
        };

        const {
          body: { ID: ruleID },
        } = await Fields.addVisibilityRule(testField.ID, newRule, 200);
        const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
        testField = testFieldBody;

        expect(testField.visibilityRules).to.have.lengthOf(2);

        const updatedRule = {
          if: "any",
          conditions: [
            {
              operator: "neq",
              property: testOrgField3.property,
              value: false,
            },
          ],
          listItems: testListItemIDs,
        };

        await Fields.updateVisibilityRule(testField.ID, ruleID, updatedRule, 200);

        const { body: updatedField } = await Fields.getByID(testField.ID, 200);

        expect(updatedField.visibilityRules).to.have.lengthOf(2).and.to.deep.include({
          if: updatedRule.if,
          conditions: updatedRule.conditions,
          ID: ruleID,
        });

        expect(updatedField.values[0].ruleIDs).to.have.lengthOf(2).and.include(ruleID);
        expect(updatedField.values[1].ruleIDs).to.have.lengthOf(2).and.include(ruleID);
      });

      it("update visibility rule for single one list item", async function () {
        testLog("update visibility rule for single one list item");

        const testListItemIDs = [
          // @ts-expect-error TS18048
          testField.values[0].ID,
          // @ts-expect-error TS18048
          testField.values[1].ID,
          // @ts-expect-error TS18048
          testField.values[2].ID,
        ];

        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: testOrgField2.property,
              value: true,
            },
          ],
          listItems: testListItemIDs,
        };

        const {
          body: { ID: ruleID },
        } = await Fields.addVisibilityRule(testField.ID, newRule, 200);
        const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
        testField = testFieldBody;

        expect(testField.visibilityRules).to.have.lengthOf(2);

        const updatedRule = {
          if: "any",
          conditions: [
            {
              operator: "neq",
              property: testOrgField3.property,
              value: false,
            },
          ],

          // @ts-expect-error TS18048
          listItems: [testField.values[0].ID, testField.values[2].ID],
        };
        await Fields.updateVisibilityRule(testField.ID, ruleID, updatedRule, 200);

        const { body: updatedField } = await Fields.getByID(testField.ID, 200);

        const [newRuleID] = updatedField.values[2].ruleIDs;

        expect(updatedField.visibilityRules)
          .to.have.lengthOf(3)
          .and.to.deep.include.members([
            {
              if: newRule.if,
              conditions: newRule.conditions,
              ID: ruleID,
            },
            {
              if: updatedRule.if,
              conditions: updatedRule.conditions,
              ID: newRuleID,
            },
          ]);

        expect(updatedField.values[0].ruleIDs)
          .to.be.an("array")
          .and.to.have.lengthOf(2)
          .and.include(newRuleID)
          .and.not.include(ruleID);

        expect(updatedField.values[1].ruleIDs)
          .to.be.an("array")
          .and.to.have.lengthOf(2)
          .and.include(ruleID)
          .and.not.include(newRuleID);

        expect(updatedField.values[2].ruleIDs)
          .to.be.an("array")
          .and.to.have.lengthOf(1)
          .and.include(newRuleID)
          .and.not.include(ruleID);
      });
    });
  });

  describe("DELETE /v3.0/fields/{fieldID}/visibilityRules", function () {
    let orgFields: IField[];
    let visibilityConditionAllowedFields: IField[];
    let testField: IField;
    let listItems: Partial<IListItem>[];
    let testOrgField2: IField;
    let testOrgField3: IField;
    let newRule1: Partial<IFieldEvaluation>;
    let newRule2: Partial<IFieldEvaluation>;
    let newRule3: Partial<IFieldEvaluation>;

    beforeEach(async () => {
      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      visibilityConditionAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          _.isArray(canBeUsedOn) && canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionAllowedFields.length).to.not.equal(0);
      const [testListItem1, testListItem2, testListItems3] = [
        { name: "Value 1" },
        { name: "Value 2" },
        { name: "Value 3" },
      ];

      const fieldBody = {
        values: [testListItem1, testListItem2, testListItems3],
        name: "Visibility rules (bulk delete)",
        uiType: FieldUIType.list,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(newFieldResponse.body.ID, 200);
      testField = createdField;
      listItems = [...testField.values];

      // @ts-expect-error TS2322
      testOrgField2 = visibilityConditionAllowedFields.find((field) => field.ID !== testField.ID);

      // @ts-expect-error TS2322
      testOrgField3 = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID && field.ID !== testOrgField2.ID,
      );
      newRule1 = {
        if: LogicalOperator.All,
        conditions: [
          {
            operator: ConditionOperator.EQ,
            property: testOrgField2.property,
            value: "value",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID, listItems[2].ID],
      };

      newRule2 = {
        if: LogicalOperator.Any,
        conditions: [
          {
            operator: ConditionOperator.NEQ,
            property: testOrgField3.property,
            value: "value",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID, listItems[1].ID, listItems[2].ID],
      };

      newRule3 = {
        if: LogicalOperator.Any,
        conditions: [
          {
            operator: ConditionOperator.NEQ,
            property: testOrgField3.property,
            value: "value3",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID, listItems[1].ID],
      };

      await Fields.addVisibilityRule(testField.ID, newRule1, 200);
      await Fields.addVisibilityRule(testField.ID, newRule2, 200);
      await Fields.addVisibilityRule(testField.ID, newRule3, 200);

      const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
      expect(testFieldBody.visibilityRules.length).to.equal(3);
      expect(testFieldBody.values[0].ruleIDs.length).to.equal(3);
      expect(testFieldBody.values[1].ruleIDs.length).to.equal(2);
      expect(testFieldBody.values[2].ruleIDs.length).to.equal(2);
    });

    it("shouldn't allow to delete field rules for invalid field", async function () {
      const { body } = await Fields.deleteVisibilityRules(
        "testFieldID",
        // @ts-expect-error TS2532
        [listItems[0].ID],
        404,
      );
      expect(body.errorMessage).to.include("Invalid fieldID");
    });

    it("should allow to delete visibility rules from one field list item", async function () {
      testLog("should allow to delete visibility rule from the field");

      // @ts-expect-error TS2532
      await Fields.deleteVisibilityRules(testField.ID, [listItems[0].ID], 204);
      const { body: updatedField1 } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      let firstListItem = updatedField1.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      let secondListItem = updatedField1.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      let thirdListItem = updatedField1.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField1.visibilityRules.length).to.equal(3);
      expect(firstListItem.ruleIDs.length).to.equal(0);
      expect(secondListItem.ruleIDs.length).to.equal(2);
      expect(thirdListItem.ruleIDs.length).to.equal(2);

      // @ts-expect-error TS2532
      await Fields.deleteVisibilityRules(testField.ID, [listItems[1].ID], 204);
      const { body: updatedField2 } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      firstListItem = updatedField2.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      secondListItem = updatedField2.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      thirdListItem = updatedField2.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField2.visibilityRules.length).to.equal(2);
      expect(firstListItem.ruleIDs.length).to.equal(0);
      expect(secondListItem.ruleIDs.length).to.equal(0);
      expect(thirdListItem.ruleIDs.length).to.equal(2);

      // @ts-expect-error TS2532
      await Fields.deleteVisibilityRules(testField.ID, [listItems[2].ID], 204);
      const { body: updatedField3 } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      firstListItem = updatedField3.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      secondListItem = updatedField3.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      thirdListItem = updatedField3.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField3.visibilityRules.length).to.equal(0);
      expect(firstListItem.ruleIDs.length).to.equal(0);
      expect(secondListItem.ruleIDs.length).to.equal(0);
      expect(thirdListItem.ruleIDs.length).to.equal(0);
    });

    it("should allow to delete visibility rules from many field list items", async function () {
      testLog("should allow to delete visibility rule from the field");

      // @ts-expect-error TS2532
      await Fields.deleteVisibilityRules(testField.ID, [listItems[0].ID, listItems[1].ID], 204);
      const { body: updatedField } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      const firstListItem = updatedField.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      const secondListItem = updatedField.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      const thirdListItem = updatedField.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField.visibilityRules.length).to.equal(2);
      expect(firstListItem.ruleIDs.length).to.equal(0);
      expect(secondListItem.ruleIDs.length).to.equal(0);
      expect(thirdListItem.ruleIDs.length).to.equal(2);
    });
  });

  describe("DELETE /v3.0/fields/{fieldID}/visibilityRules/{ruleID}", function () {
    let orgFields: IField[];
    let visibilityConditionAllowedFields: IField[];
    let testField: IField;
    let listItems: Partial<IListItem>[];
    // also stores order of rules
    let testRuleIDs: string[] = [];
    let testOrgField2: IField;
    let testOrgField3: IField;

    beforeEach(async () => {
      // get existing org fields
      const { body: orgFieldsBody } = await Fields.getAll(200);
      orgFields = orgFieldsBody;
      expect(orgFields.length).to.not.equal(0);

      visibilityConditionAllowedFields = orgFields.filter(
        ({ canBeUsedOn }) =>
          _.isArray(canBeUsedOn) && canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule),
      );
      expect(visibilityConditionAllowedFields.length).to.not.equal(0);
      const [testListItem1, testListItem2, testListItem3] = [
        { name: "Value 1" },
        { name: "Value 2" },
        { name: "Value 3" },
      ];

      const fieldBody = {
        values: [testListItem1, testListItem2, testListItem3],
        name: "Visibility rules",
        uiType: FieldUIType.list,
      };

      const newFieldResponse = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(newFieldResponse.body.ID, 200);
      testField = createdField;
      listItems = [...testField.values];

      // @ts-expect-error TS2322
      testOrgField2 = visibilityConditionAllowedFields.find((field) => field.ID !== testField.ID);

      // @ts-expect-error TS2322
      testOrgField3 = visibilityConditionAllowedFields.find(
        (field) => field.ID !== testField.ID && field.ID !== testOrgField2.ID,
      );
      const newRule1 = {
        if: LogicalOperator.All,
        conditions: [
          {
            operator: ConditionOperator.EQ,
            property: testOrgField2.property,
            value: "value",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID],
      };

      const newRule2 = {
        if: LogicalOperator.Any,
        conditions: [
          {
            operator: ConditionOperator.NEQ,
            property: testOrgField3.property,
            value: "value2",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID, listItems[1].ID],
      };

      const newRule3 = {
        if: LogicalOperator.Any,
        conditions: [
          {
            operator: ConditionOperator.EQ,
            property: testOrgField3.property,
            value: "value3",
            isExclusion: false,
          },
        ],

        // @ts-expect-error TS2532
        listItems: [listItems[0].ID, listItems[1].ID, listItems[2].ID],
      };

      const {
        body: { ID: rule1 },
      } = await Fields.addVisibilityRule(testField.ID, newRule1, 200);
      const {
        body: { ID: rule2 },
      } = await Fields.addVisibilityRule(testField.ID, newRule2, 200);
      const {
        body: { ID: rule3 },
      } = await Fields.addVisibilityRule(testField.ID, newRule3, 200);

      testRuleIDs = [rule1, rule2, rule3];

      const { body: testFieldBody } = await Fields.getByID(testField.ID, 200);
      expect(testFieldBody.visibilityRules.length).to.equal(3);
      expect(testFieldBody.values[0].ruleIDs.length).to.equal(3);
      expect(testFieldBody.values[1].ruleIDs.length).to.equal(2);
      expect(testFieldBody.values[2].ruleIDs.length).to.equal(1);
    });

    it("shouldn't allow to delete field rule with invalid 'ruleID'", async function () {
      const { body } = await Fields.deleteVisibilityRule(
        testField.ID,
        "ruleID",
        // @ts-expect-error TS2532
        [listItems[0].ID],
        404,
      );
      expect(body.errorMessage).to.include("Invalid ruleID");
    });

    it("should allow to delete visibility rule from one field list item", async function () {
      testLog("should allow to delete visibility rule from one field list item");

      const [, rule2ID, rule3ID] = testRuleIDs;

      // @ts-expect-error TS2345
      await Fields.deleteVisibilityRule(testField.ID, rule2ID, [listItems[1].ID], 204);
      const { body: updatedField1 } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      let listItem1 = updatedField1.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      let listItem2 = updatedField1.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      let listItem3 = updatedField1.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField1.visibilityRules.length).to.equal(3);
      expect(listItem1.ruleIDs.length).to.equal(3);
      expect(listItem2.ruleIDs.length).to.equal(1);
      expect(listItem3.ruleIDs.length).to.equal(1);

      // @ts-expect-error TS2345
      await Fields.deleteVisibilityRule(testField.ID, rule3ID, [listItems[2].ID], 204);
      const { body: updatedField2 } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      listItem1 = updatedField2.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      listItem2 = updatedField2.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      listItem3 = updatedField2.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField2.visibilityRules.length).to.equal(3);
      expect(listItem1.ruleIDs.length).to.equal(3);
      expect(listItem2.ruleIDs.length).to.equal(1);
      expect(listItem3.ruleIDs.length).to.equal(0);
    });

    it("should allow to delete visibility rule from many field list items", async function () {
      testLog("should allow to delete visibility rule from many field list items");
      const [, , rule3ID] = testRuleIDs;

      await Fields.deleteVisibilityRule(
        testField.ID,

        // @ts-expect-error TS2345
        rule3ID,

        // @ts-expect-error TS2532
        [listItems[0].ID, listItems[1].ID],
        204,
      );
      const { body: updatedField } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      const listItem1 = updatedField.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      const listItem2 = updatedField.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      const listItem3 = updatedField.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField.visibilityRules.length).to.equal(3);
      expect(listItem1.ruleIDs.length).to.equal(2);
      expect(listItem2.ruleIDs.length).to.equal(1);
      expect(listItem3.ruleIDs.length).to.equal(1);
    });

    it("should allow to delete visibility rule from all field list items (delete rule entirely)", async function () {
      testLog(
        "should allow to delete visibility rule from all field list items (delete rule entirely)",
      );
      const [, , rule3ID] = testRuleIDs;

      await Fields.deleteVisibilityRule(
        testField.ID,

        // @ts-expect-error TS2345
        rule3ID,

        // @ts-expect-error TS2532
        [listItems[0].ID, listItems[1].ID, listItems[2].ID],
        204,
      );
      const { body: updatedField } = await Fields.getByID(testField.ID, 200);

      // @ts-expect-error TS2532
      const listItem1 = updatedField.values.find((item) => item.ID === listItems[0].ID);

      // @ts-expect-error TS2532
      const listItem2 = updatedField.values.find((item) => item.ID === listItems[1].ID);

      // @ts-expect-error TS2532
      const listItem3 = updatedField.values.find((item) => item.ID === listItems[2].ID);
      expect(updatedField.visibilityRules.length).to.equal(2);
      expect(listItem1.ruleIDs.length).to.equal(2);
      expect(listItem2.ruleIDs.length).to.equal(1);
      expect(listItem3.ruleIDs.length).to.equal(0);
    });
  });
});
