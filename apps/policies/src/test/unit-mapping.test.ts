import _ from "lodash";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { RuleType, type IEvaluatedRuleListItem } from "../rules";
import { Expenses } from "./external-services";
import { allFields } from "./fields";
import { ctx, evalAndGetUpdates, Rules, setup, spender1 } from "./setup-unit-tests";

const DEFAULT_SIZE_LIMIT = 5;

const testField = allFields.find((item) => item.creatorID === "TEST_RULE_ITEMS");
const conditionsField = "costCenterID";

describe("Mapping rule type", { sequential: true, timeout: 50000 }, () => {
  beforeAll(setup);

  describe("POST /v3.0", () => {
    it("should create a mapping rule", async () => {
      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: ["costCenterID"],
              // @ts-expect-error TS18048
              setValueToField: testField.property,
              operator: "multiSetElastic",
              defaultValue: { ID: "defaultValueID", name: "defaultValueName" },
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);
      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);

      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.actions[0].operator).to.equal("multiSetElastic");
      expect(newRuleBody.body.evaluation.actions[0].andSetValuesFrom).to.be.an("array");
      expect(newRuleBody.body.evaluation.actions[0].andSetValuesFrom.length).to.equal(1);
      // @ts-expect-error TS18048
      expect(newRuleBody.body.evaluation.actions[0].setValueToField).to.equal(testField.property);
      expect(newRuleBody.body.evaluation.actions[0].defaultValue).to.deep.equal({
        ID: "defaultValueID",
        name: "defaultValueID",
      });
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);
      await Rules.validateRule(newRuleResponse.body.ID, 200);
    });
  });

  describe("GET /v3.0/rules/{ruleID}", () => {
    it("should get rule with correct defaultValue", async () => {
      const defaultValueTestID = "defaultValueTestID";

      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              property: "status",
              value: "pendingSettlement",
              operator: "neq",
            },
          ],
          actions: [
            {
              andSetValuesFrom: ["costCenterID"],
              operator: "multiSetElastic",
              defaultValue: defaultValueTestID,
              // @ts-expect-error TS18048
              setValueToField: testField.property,
            },
          ],
        },
      };
      const newRuleResponse = await Rules.create(ruleBody, 200);
      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);
      // @ts-expect-error TS18048
      expect(newRuleBody.body.evaluation.actions[0].setValueToField).to.equal(testField.property);
      expect(newRuleBody.body.evaluation.actions[0].operator).to.equal("multiSetElastic");
      expect(newRuleBody.body.evaluation.actions[0].defaultValue).to.deep.equal({
        ID: defaultValueTestID,
        name: defaultValueTestID,
      });

      // check delete
      await Rules.delete(newRuleResponse.body.ID, 204);
    });
  });

  describe("DELETE and RESTORE rule /v3.0/rules", () => {
    it("Create new rule, check Delete and Restore", async () => {
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              property: "status",
              value: "pendingSettlement",
              operator: "neq",
            },
          ],
          actions: [
            {
              andSetValuesFrom: ["costCenterID"],
              operator: "multiSetElastic",
            },
          ],
        },
      };
      const newRuleResponse = await Rules.create(ruleBody, 200);
      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.actions[0].operator).to.equal("multiSetElastic");
      // check delete
      await Rules.delete(newRuleResponse.body.ID, 204);

      // check restore
      await Rules.restore(newRuleResponse.body.ID, 204);
    });
  });

  describe("PUT /v3.0/rules/{ruleID}", () => {
    it("should update a mapping rule and conditions", async () => {
      const standardFields = allFields.filter((item) =>
        item.canBeUsedOn?.includes("mappingConfiguration"),
      );
      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [
                // @ts-expect-error TS2532
                standardFields[0].property,
                // @ts-expect-error TS2532
                standardFields[1].property,
                // @ts-expect-error TS2532
                standardFields[2].property,
              ],
              operator: "multiSetElastic",
            },
          ],
        },
      };

      const ruleItem1Body = {
        conditions: {
          // @ts-expect-error TS2532
          [standardFields[0].property]: [{ ID: "property 1", name: "property 1" }],
          // @ts-expect-error TS2532
          [standardFields[1].property]: [{ ID: "property 2", name: "property 2" }],
        },
        set: {
          // @ts-expect-error TS2532
          [standardFields[2].property]: [{ ID: "value 6", name: "value 6" }],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      const { body: newRuleBody } = await Rules.getByID(newRuleResponse.ID, 200);
      expect(newRuleBody.evaluation.actions[0].andSetValuesFrom.length).to.equal(3);

      await Rules.createRuleItem(newRuleResponse.ID, ruleItem1Body, 200);
      const { body: ruleItemsBody } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: newRuleBody.ID,
      });
      expect(Object.keys(ruleItemsBody.items[0].conditions).length).to.equal(2);

      const deleteColumnRuleBody = {
        ...ruleBody,
        evaluation: {
          ...ruleBody.evaluation,
          actions: [
            {
              andSetValuesFrom: [
                // @ts-expect-error TS2532
                standardFields[0].property,
              ],
              operator: "multiSetElastic",
            },
          ],
        },
      };

      await Rules.update(newRuleResponse.ID, deleteColumnRuleBody, 204);

      const { body: updatedRuleBody } = await Rules.getByID(newRuleResponse.ID, 200);
      expect(updatedRuleBody.evaluation.actions.length).to.equal(1);
      expect(updatedRuleBody.evaluation.actions[0].andSetValuesFrom).to.be.an("array");
      expect(updatedRuleBody.evaluation.actions[0].andSetValuesFrom.length).to.equal(1);

      const { body: updateRuleItemsBody } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: updatedRuleBody.ID,
      });
      expect(Object.keys(updateRuleItemsBody.items[0].conditions).length).to.equal(1);
    });
  });

  describe("GET /v3.0/rules/{ruleID}/items", () => {
    let standardFields;
    let testRuleID;
    let sortedConditions;
    const additionalItems = DEFAULT_SIZE_LIMIT + 3;
    const totalRuleItemsCount = DEFAULT_SIZE_LIMIT + additionalItems;
    beforeAll(async () => {
      standardFields = allFields.filter((item) =>
        item.canBeUsedOn?.includes("mappingConfiguration"),
      );

      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [standardFields[0].property],
              operator: "multiSetElastic",
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;
      const conditions = [];
      for (let i = 0; i < totalRuleItemsCount; i++) {
        const condition = { ID: `value ${i}`, name: `value ${i}` };
        // @ts-expect-error TS2345
        conditions.push(condition);
        await Rules.createRuleItem(
          testRuleID,
          {
            conditions: {
              [standardFields[0].property]: [condition],
            },
            set: {
              [standardFields[1].property]: `value ${i * 100}`,
            },
          },
          200,
        );
      }
      sortedConditions = _.sortBy(conditions, ["name"]);
    }, 20000);

    it("should return rule items", async () => {
      const { body: response } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(response.items).to.be.an("array");
      expect(response.items.length).to.equal(totalRuleItemsCount);
      expect(response.pagination.totalItems).to.equal(totalRuleItemsCount);
      expect(response.pagination.offset).to.equal(null);
      expect(response.pagination.previousOffset).to.equal(null);
    });

    it("should be able to paginate when 'dropdown-list' response is too large and search should work.", async () => {
      let paginatedResponse = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
        offset: undefined,
        limit: DEFAULT_SIZE_LIMIT,
      });
      expect(paginatedResponse.body.pagination.offset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT - 1].name),
      );
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalRuleItemsCount);

      // Should get second page
      paginatedResponse = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
        offset: paginatedResponse.body.pagination.offset,
        limit: DEFAULT_SIZE_LIMIT,
      });
      expect(paginatedResponse.body.pagination.offset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT * 2 - 1].name),
      );
      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sortedConditions.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);

      // Should get last page
      paginatedResponse = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
        offset: paginatedResponse.body.pagination.offset,
        limit: DEFAULT_SIZE_LIMIT,
      });
      expect(paginatedResponse.body.pagination.offset).to.equal(null);
      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT * 2].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sortedConditions.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(3);

      // Should get second page using previousOffset
      paginatedResponse = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
        offset: paginatedResponse.body.pagination.previousOffset,
        limit: DEFAULT_SIZE_LIMIT,
      });
      expect(paginatedResponse.body.pagination.offset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT * 2 - 1].name),
      );
      expect(paginatedResponse.body.pagination.previousOffset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT].name),
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sortedConditions.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);

      // Should get first page using previousOffset
      paginatedResponse = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
        offset: paginatedResponse.body.pagination.previousOffset,
        limit: DEFAULT_SIZE_LIMIT,
      });
      expect(paginatedResponse.body.pagination.offset).to.include(
        encodeURIComponent(sortedConditions[DEFAULT_SIZE_LIMIT - 1].name),
      );
      expect(paginatedResponse.body.pagination.previousOffset).to.equal(null);
      expect(paginatedResponse.body.pagination.totalItems).to.equal(sortedConditions.length);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(DEFAULT_SIZE_LIMIT);
    });

    it("should not return hashes for rule items", async () => {
      const { body: response } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(response.items).to.be.an("array");
      response.items.forEach((ruleItem) => {
        expect(ruleItem.hashes).to.not.exist;
      });
    });

    it("should return error for non-existing rule", async () => {
      const { body: responseBody } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 404,
        ruleID: "non-existing rule",
      });
      expect(responseBody.errorMessage).to.include("rule ID");
    });
  });

  describe("GET /v3.0/rules/{ruleID}/items/{itemID}", () => {
    let standardFields;
    let testRuleID;
    let testRuleItemID;

    beforeAll(async () => {
      standardFields = allFields.filter((item) => item.creatorID === "TEST_RULE_ITEMS");

      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [standardFields[0].property],
              operator: "multiSetElastic",
              // @ts-expect-error TS18048
              setValueToField: testField.property,
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;

      const ruleItem1Body = {
        conditions: {
          [standardFields[0].property]: [
            { ID: "value 1", name: "value 1" },
            { ID: "value 2", name: "value 2" },
          ],
        },
        set: {
          // @ts-expect-error TS18048
          [testField.property]: "value 3",
        },
      };

      const { body: createdRuleItem } = await Rules.createRuleItem(testRuleID, ruleItem1Body, 200);
      testRuleItemID = createdRuleItem.ID;
    });

    it("should return rule item", async () => {
      const { body: ruleItem } = await Rules.getRuleItemByID(testRuleID, testRuleItemID, 200);
      expect(ruleItem).to.exist;
      expect(ruleItem.ID).to.equal(testRuleItemID);
    });

    it("should not return hashes for rule item", async () => {
      const { body: ruleItem } = await Rules.getRuleItemByID(testRuleID, testRuleItemID, 200);
      expect(ruleItem).to.exist;
      expect(ruleItem.hashes).to.not.exist;
    });

    it("should return error for non-existing rule", async () => {
      const { body: responseBody } = await Rules.getRuleItemByID(
        "non-existing rule ID",
        testRuleItemID,
        404,
      );
      expect(responseBody.errorMessage).to.include("rule ID");
    });

    it("should return error for non-existing rule item", async () => {
      const { body: responseBody } = await Rules.getRuleItemByID(
        testRuleID,
        "non-existing rule item ID",
        404,
      );
      expect(responseBody.errorMessage).to.include("item ID");
    });
  });

  describe("POST /v3.0/rules/{ruleID}/items", () => {
    let standardFields;
    let testRuleID;

    beforeAll(async () => {
      standardFields = allFields.filter((item) =>
        item.canBeUsedOn?.includes("mappingConfiguration"),
      );

      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [standardFields[0].property],
              operator: "multiSetElastic",
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;
    });

    it("should create a mapping rule item for mappingConfiguration rule", async () => {
      const ruleItemBody = {
        conditions: {
          [standardFields[0].property]: [{ ID: "value 1", name: "value 1" }],
          [standardFields[1].property]: null,
        },
        set: {
          [standardFields[2].property]: "value 2",
        },
      };
      const { body: newRuleItemResponse } = await Rules.createRuleItem(
        testRuleID,
        ruleItemBody,
        200,
      );
      const { body: newRuleItemBody } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItemResponse.ID,
        200,
      );
      expect(newRuleItemBody.ID).to.equal(newRuleItemResponse.ID);
      expect(newRuleItemBody.set).to.exist;
      expect(newRuleItemBody.conditions).to.exist;
    });

    it("should allow create rule item with empty 'conditions' section", async () => {
      const ruleItemBody = {
        conditions: {},
        set: {
          [standardFields[1].property]: "value 1",
        },
      };

      await Rules.createRuleItem(testRuleID, ruleItemBody, 200);
    });

    it("should allow create rule item with empty 'set' section", async () => {
      const ruleItemBody = {
        conditions: {
          [standardFields[0].property]: ["value 1"],
        },
        set: {},
      };

      await Rules.createRuleItem(testRuleID, ruleItemBody, 200);
    });

    it("should return error for non-existing rule", async () => {
      const ruleItemBody = {
        conditions: {
          [standardFields[0].property]: [{ ID: "value 1", name: "value 1" }],
        },
        set: {
          [standardFields[1].property]: "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.createRuleItem(
        "non-existing ruleID",
        ruleItemBody,
        404,
      );
      expect(newRuleItemResponse.errorMessage).to.include("rule ID");
    });

    it("should return error for invalid rule item with reference to non-existing field in conditions", async () => {
      const ruleItemBody = {
        conditions: {
          "non-existing fieldID1": [{ ID: "value 1", name: "value 1" }],
        },
        set: {
          [standardFields[1].property]: "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.createRuleItem(
        testRuleID,
        ruleItemBody,
        400,
      );
      expect(newRuleItemResponse.errorMessage).to.include("Invalid rule item body");
      expect(newRuleItemResponse.errorMessage).to.include("non-existing fieldID1");
    });

    it("should return error for invalid rule item with reference to non-existing field in set", async () => {
      const ruleItemBody = {
        conditions: {
          [standardFields[0].property]: [{ ID: "value 1", name: "value 1" }],
        },
        set: {
          "non-existing fieldID2": "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.createRuleItem(
        testRuleID,
        ruleItemBody,
        400,
      );
      expect(newRuleItemResponse.errorMessage).to.include("Invalid rule item body");
      expect(newRuleItemResponse.errorMessage).to.include("non-existing fieldID2");
    });

    it("should return error for rule item with invalid values 'in conditions' section", async () => {
      const ruleItemBody = {
        conditions: {
          [standardFields[0].property]: "string value",
        },
        set: {
          [standardFields[1].property]: "value 1",
        },
      };

      const { body: newRuleItemResponse } = await Rules.createRuleItem(
        testRuleID,
        ruleItemBody,
        400,
      );
      expect(newRuleItemResponse.errorMessage).to.include(
        "condition values must be an array or null",
      );

      const ruleItem2Body = {
        conditions: {
          [standardFields[0].property]: 123,
        },
        set: {
          [standardFields[1].property]: "value 1",
        },
      };

      const { body: newRuleItem2Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem2Body,
        400,
      );
      expect(newRuleItem2Response.errorMessage).to.include(
        "condition values must be an array or null",
      );
    });
  });

  describe("PUT /v3.0/rules/{ruleID}/items/{itemID}", () => {
    let testRuleID;
    let testRuleItem1;
    let ruleItem1Body;

    beforeAll(async () => {
      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [conditionsField],
              operator: "multiSetElastic",
              // @ts-expect-error TS18048
              setValueToField: testField.property,
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;
    });

    beforeEach(async () => {
      // create test rule items
      ruleItem1Body = {
        conditions: {
          costCenterID: [{ ID: "value 1", name: "value 1" }],
        },
        set: {},
      };

      const { body: newRuleItem1Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem1Body,
        200,
      );
      const { body: newRuleItem1Body } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItem1Response.ID,
        200,
      );
      expect(newRuleItem1Body.set).to.exist;
      expect(newRuleItem1Body.conditions).to.exist;
      testRuleItem1 = newRuleItem1Body;
    });

    it("should update a mapping rule item for mappingConfiguration rule", async () => {
      ruleItem1Body.ID = testRuleItem1.ID;
      const { body: ruleItemBody } = await Rules.getRuleItemByID(testRuleID, testRuleItem1.ID, 200);
      expect(ruleItemBody).to.deep.equal(ruleItem1Body);

      const ruleItemUpdateBody = {
        conditions: {
          [conditionsField]: [{ ID: "value 5", name: "value 5" }],
        },
        set: {
          // @ts-expect-error TS18048
          [testField.property]: { ID: "value 2", name: "value 2" },
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 200,
      });
      const checkUpdateBody = { ...ruleItemUpdateBody, ID: testRuleItem1.ID };
      expect(newRuleItemResponse).to.deep.equal(checkUpdateBody);
      const { body: updatedRuleItemBody } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItemResponse.ID,
        200,
      );
      expect(updatedRuleItemBody).to.deep.equal(checkUpdateBody);
    });

    it("should return error for non-existing rule", async () => {
      const ruleItemUpdateBody = {
        conditions: {
          [conditionsField]: [{ ID: "value 5", name: "value 5" }],
        },
        set: {
          // @ts-expect-error TS18048
          [testField.property]: { ID: "value 2" },
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: "non-existing ruleID",
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 404,
      });
      expect(newRuleItemResponse.errorMessage).to.include("rule ID");
    });

    it("should return error for non-existing rule item", async () => {
      const ruleItemUpdateBody = {
        conditions: {
          [conditionsField]: ["value 1"],
        },
        set: {
          // @ts-expect-error TS18048
          [testField.property]: "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: "non-existing rule itemID",
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 404,
      });
      expect(newRuleItemResponse.errorMessage).to.include("item ID");
    });

    it("should return error for invalid rule item with reference to non-existing field in conditions", async () => {
      const ruleItemUpdateBody = {
        conditions: {
          "non-existing fieldID1": [{ ID: "value 1" }],
        },
        set: {
          // @ts-expect-error TS18048
          [testField.property]: "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 400,
      });
      expect(newRuleItemResponse.errorMessage).to.include("Invalid rule item body");
      expect(newRuleItemResponse.errorMessage).to.include("non-existing fieldID1");
    });

    it("should return error for invalid rule item with reference to non-existing field in set", async () => {
      const ruleItemUpdateBody = {
        conditions: {
          [conditionsField]: ["value 1"],
        },
        set: {
          "non-existing fieldID2": "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 400,
      });
      expect(newRuleItemResponse.errorMessage).to.include("Invalid rule item body");
      expect(newRuleItemResponse.errorMessage).to.include("non-existing fieldID2");
    });

    it("should return error for the missing set in update rule item body", async () => {
      const ruleItemUpdateBody = {
        conditions: {
          [conditionsField]: ["value 1"],
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 400,
      });
      expect(newRuleItemResponse.errorMessage).to.include('requires property "set"');
    });

    it("should return error for the missing conditions in update rule item body", async () => {
      const ruleItemUpdateBody = {
        set: {
          // @ts-expect-error TS18048
          [testField.property]: "value 2",
        },
      };

      const { body: newRuleItemResponse } = await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: testRuleItem1.ID,
        requestBody: ruleItemUpdateBody,
        expectedStatusCode: 400,
      });
      expect(newRuleItemResponse.errorMessage).to.include('requires property "conditions"');
    });
  });

  describe("DELETE /v3.0/rules/{ruleID}/items", () => {
    let standardFields;
    let testRuleID;
    let testRuleItem1;

    beforeAll(async () => {
      standardFields = allFields.filter((item) =>
        item.canBeUsedOn?.includes("mappingConfiguration"),
      );

      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [standardFields[0].property],
              operator: "multiSetElastic",
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;

      // create test rule items
      const ruleItem1Body = {
        conditions: {
          [standardFields[0].property]: [{ ID: "value 1", name: "value1" }],
        },
        set: {
          [standardFields[1].property]: { ID: "value 2", name: "value 2" },
        },
      };
      const ruleItem2Body = {
        conditions: {
          [standardFields[0].property]: [{ ID: "value 3", name: "value3" }],
        },
        set: {
          [standardFields[1].property]: { ID: "value 4", name: "value 4" },
        },
      };

      const { body: newRuleItem1Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem1Body,
        200,
      );
      const { body: newRuleItem1Body } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItem1Response.ID,
        200,
      );
      expect(newRuleItem1Body.set).to.exist;
      expect(newRuleItem1Body.conditions).to.exist;
      testRuleItem1 = newRuleItem1Body;

      const { body: newRuleItem2Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem2Body,
        200,
      );
      const { body: newRuleItem2Body } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItem2Response.ID,
        200,
      );
      expect(newRuleItem2Body.set).to.exist;
      expect(newRuleItem2Body.conditions).to.exist;
    });

    it("should delete a mapping rule item from mappingConfiguration rule", async () => {
      await Rules.deleteRuleItem(testRuleID, [testRuleItem1.ID], 204);
      const { body: response } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });

      expect(response.items.length).to.be.equal(1);
      expect(response.items.map(({ ID }) => ID)).not.include(testRuleItem1.ID);
    });

    it("should return error for non-existing rule", async () => {
      const { body: result } = await Rules.deleteRuleItem("wrong-rule-id", [testRuleItem1.ID], 404);
      expect(result.errorMessage).to.include("rule ID");
    });

    it("should not return error for non-existing rule item", async () => {
      await Rules.deleteRuleItem(testRuleID, [testRuleItem1.ID], 204);
    });
  });

  describe("POST /v3.0/expense/workflow/execution", () => {
    const currTestField = allFields.find((item) => item.property === "customFields.projectCode");
    let testRuleID = null;
    let expense = null;
    const ruleItem1 = {
      conditions: {},
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "100-00-00 {NAME}",
      },
    };
    const ruleItem2 = {
      conditions: {
        expenseTypeID: [
          {
            ID: "ffff58f4-d35d-48e4-b103-fea2f990a903 {ID}",
            name: "ffff58f4-d35d-48e4-b103-fea2f990a903 {NAME}",
          },
        ],
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "100-01-00 {ID}",
      },
    };
    const ruleItem3 = {
      conditions: {
        expenseTypeID: null,
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "100-blank-00 {ID}",
      },
    };
    const ruleItem4 = {
      conditions: {
        expenseTypeID: [
          {
            ID: "ffff58f4-d35d-48e4-b103-fea2f990a903 {ID}",
            name: "ffff58f4-d35d-48e4-b103-fea2f990a903 {NAME}",
          },
        ],
        costCenterID: null,
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "100-01-blank {ID}",
      },
    };
    const ruleItem5 = {
      conditions: {
        expenseTypeID: [
          {
            ID: "ffff58f4-d35d-48e4-b103-fea2f990a903 {ID}",
            name: "ffff58f4-d35d-48e4-b103-fea2f990a903 {NAME}",
          },
        ],
        costCenterID: [
          {
            ID: "88a4b4db-21eb-44e1-bc5c-01c723684eee {ID}",
            name: "88a4b4db-21eb-44e1-bc5c-01c723684eee {NAME}",
          },
        ],
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "100-01-01 {ID}",
      },
    };
    const ruleItem6 = {
      conditions: {
        expenseTypeID: [
          {
            ID: "ffff58f4-d35d-48e4-b103-fea2f990a903 {ID}",
            name: "ffff58f4-d35d-48e4-b103-fea2f990a903 {NAME}",
          },
        ],
        costCenterID: null,
        "customFields.project": [{ ID: "Project 2 {ID}", name: "Project 2 {NAME}" }],
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "102-01-blank {ID}",
      },
    };
    const ruleItem7 = {
      conditions: {
        expenseTypeID: null,
        costCenterID: null,
        "customFields.project": [{ ID: "Project 2 {ID}", name: "Project 2 {NAME}" }],
        amount_gt: 0,
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "102-blank-blank {ID}",
      },
    };
    const ruleItem8 = {
      conditions: {
        expenseTypeID: [
          {
            ID: "ffff58f4-d35d-48e4-b103-fea2f990a903 {ID}",
            name: "ffff58f4-d35d-48e4-b103-fea2f990a903 {NAME}",
          },
        ],
        costCenterID: [
          {
            ID: "88a4b4db-21eb-44e1-bc5c-01c723684eee {ID}",
            name: "88a4b4db-21eb-44e1-bc5c-01c723684eee {NAME}",
          },
        ],
        "customFields.project": null,
        amount_gt: 0,
      },
      set: {
        // @ts-expect-error TS18048
        [currTestField.property]: "blank-01-01 {ID}",
      },
    };

    const runTestSuite = async (data) => {
      for (const testItem of data) {
        if (testItem.testRuleItem) {
          await Rules.createRuleItem(testRuleID, testItem.testRuleItem, 200);
        }
        const testedExpense = _.merge(_.cloneDeep(expense), testItem.updateExpense);
        const update = await evalAndGetUpdates(testedExpense, ctx);

        if (testItem.expectedValue === undefined) {
          expect(update).to.not.exist;
        } else {
          expect(update).to.exist;
          const { projectCode } = update.customFields;
          expect(projectCode).to.equal(testItem.expectedValue);
        }
      }
    };

    const ruleBody = {
      type: RuleType.mappingConfiguration,
      description: "Test apply mapping rules",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "neq",
            property: "status",
            value: "pendingSettlement",
          },
        ],
        actions: [
          {
            andSetValuesFrom: ["customFields.project", "expenseTypeID", "costCenterID", "amount"],
            operator: "multiSetElastic",
            defaultValue: "N/A {ID}",
            // @ts-expect-error TS18048
            setValueToField: currTestField.property,
          },
        ],
      },
    };

    beforeAll(async () => {
      const allRulesRes = await Rules.getAll(200);
      for (const rule of allRulesRes.body) {
        await Rules.delete(rule.ID, 204, { hardDelete: true });
      }
      ctx.user = spender1;
      const newRuleResponse = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.body.ID;
      // @ts-expect-error TS18048
      currTestField.useMultiSetMap = true;
      // @ts-expect-error TS18048
      currTestField.mappingRuleID = testRuleID;
      // @ts-expect-error TS2322
      expense = Expenses.create(ctx.user.orgID);
      // @ts-expect-error TS18047
      expense.status = "submitted";
      // @ts-expect-error TS18047
      expense.expenseTypeID = `${expense.expenseTypeID} {ID}`;
      // @ts-expect-error TS18047
      expense.costCenterID = `${expense.costCenterID} {ID}`;
      await Rules.validateRule(testRuleID, 200);
    });

    it("should apply default value when any rule items are not applicable", async () => {
      const testData = [
        {
          testRuleItem: null,
          updateExpense: { customFields: { project: "Default project" } },
          expectedValue: "N/A {NAME}",
        },
      ];
      await runTestSuite(testData);
    });

    it("should return default value when splits are in a draft mode and no rule can apply", async () => {
      const expensesWithSplits = Expenses.createWithSplits({
        orgID: ctx.user.orgID,
        split1: { status: "submitted", expenseTypeID: "", isDraft: true },
        split2: {
          status: "submitted",
          expenseTypeID: "",
          costCenterID: "",
          customFields: { project: "Project 2 {NAME}" },
          isDraft: true,
        },
      });
      expensesWithSplits.costCenterID = "anyValue {ID}";
      expensesWithSplits.expenseTypeID = "ffff58f4-d35d-48e4-b103-fea2f990a912 {ID}";
      expensesWithSplits.customFields = { project: "Project any" };
      expensesWithSplits.status = "submitted";
      expensesWithSplits.areSplitsInDraft = true;
      const update = await evalAndGetUpdates(expensesWithSplits, ctx);

      expect(update).to.exist;
      const { projectCode } = update.customFields;
      expect(projectCode).to.equal("N/A {NAME}");
    });

    it("should return default value when splits are not in a draft mode and no rule can apply", async () => {
      const expensesWithSplits = Expenses.createWithSplits({
        orgID: ctx.user.orgID,
        split1: {
          status: "submitted",
          expenseTypeID: "",
          isDraft: false,
          customFields: { project: "Project 12 {NAME}", projectCode: "100-blank-00 {NAME}" },
        },
        split2: {
          status: "submitted",
          expenseTypeID: "",
          costCenterID: "",
          customFields: { project: "Project 12 {NAME}", projectCode: "102-blank-blank {NAME}" },
          isDraft: false,
        },
      });
      expensesWithSplits.status = "submitted";
      expensesWithSplits.areSplitsInDraft = false;
      const update = await evalAndGetUpdates(expensesWithSplits, ctx);
      expect(update).to.exist;
      expect(update.customFields).to.not.exist;
      expect(update.splits).to.exist;
      expect(update.splits[0]).to.exist;
      expect(update.splits[1]).to.exist;
      expect(update.splits[0].customFields.projectCode).to.exist;
      expect(update.splits[1].customFields.projectCode).to.exist;
      const projectCode1 = update.splits[0].customFields.projectCode;
      const projectCode2 = update.splits[1].customFields.projectCode;
      expect(projectCode1).to.equal("N/A {NAME}");
      expect(projectCode2).to.equal("N/A {NAME}");
    });

    it("should apply rule by priority", async () => {
      const testData = [
        {
          testRuleItem: ruleItem1,
          updateExpense: { customFields: { project: "Project any", projectCode: "any" } },
          expectedValue: "100-00-00 {NAME}",
        },
        {
          testRuleItem: ruleItem2,
          updateExpense: {},
          expectedValue: "100-01-00 {NAME}",
        },
        {
          testRuleItem: ruleItem3,
          updateExpense: { expenseTypeID: null },
          expectedValue: "100-blank-00 {NAME}",
        },
        {
          testRuleItem: ruleItem4,
          updateExpense: { costCenterID: null },
          expectedValue: "100-01-blank {NAME}",
        },
        {
          testRuleItem: ruleItem5,
          updateExpense: { customFields: { project: "Any project" } },
          expectedValue: "100-01-01 {NAME}",
        },
        {
          testRuleItem: ruleItem6,
          updateExpense: { costCenterID: null, customFields: { project: "Project 2 {NAME}" } },
          expectedValue: "102-01-blank {NAME}",
        },
        {
          testRuleItem: ruleItem7,
          updateExpense: {
            costCenterID: null,
            expenseTypeID: null,
            customFields: { project: "Project 2 {NAME}" },
            amount: 100,
          },
          expectedValue: "102-blank-blank {NAME}",
        },
        {
          testRuleItem: ruleItem8,
          updateExpense: { customFields: { project: null } },
          expectedValue: "blank-01-01 {NAME}",
        },
        {
          testRuleItem: null,
          updateExpense: {
            costCenterID: "anyValue {ID}",
            expenseTypeID: "anyValue {ID}",
            customFields: { project: "Project 4 {NAME}" },
          },
          expectedValue: "100-00-00 {NAME}",
        },
      ];
      await runTestSuite(testData);
    });

    it("should apply rules for splits when they are not in a draft mode", async () => {
      const expensesWithSplits = Expenses.createWithSplits({
        orgID: ctx.user.orgID,
        split1: { status: "submitted", expenseTypeID: null, isDraft: false },
        split2: {
          status: "submitted",
          expenseTypeID: null,
          // @ts-expect-error TS2322s
          costCenterID: null,
          customFields: { project: "Project 2 {NAME}" },
          isDraft: false,
        },
      });
      expensesWithSplits.status = "submitted";
      expensesWithSplits.areSplitsInDraft = false;
      const update = await evalAndGetUpdates(expensesWithSplits, ctx);

      expect(update).to.exist;
      expect(update.customFields).to.not.exist;
      expect(update.splits).to.exist;
      expect(update.splits[0]).to.exist;
      expect(update.splits[1]).to.exist;
      expect(update.splits[0].customFields.projectCode).to.exist;
      expect(update.splits[1].customFields.projectCode).to.exist;
      const projectCode1 = update.splits[0].customFields.projectCode;
      const projectCode2 = update.splits[1].customFields.projectCode;
      expect(projectCode1).to.equal("100-blank-00 {NAME}");
      expect(projectCode2).to.equal("102-blank-blank {NAME}");
    });

    it("should apply rules for parent expense when splits are in a draft mode", async () => {
      const expensesWithSplits = Expenses.createWithSplits({
        orgID: ctx.user.orgID,
        split1: { status: "submitted", expenseTypeID: "", isDraft: true },
        split2: {
          status: "submitted",
          expenseTypeID: "",
          costCenterID: "",
          customFields: { project: "Project 2 {NAME}" },
          isDraft: true,
        },
      });

      expensesWithSplits.expenseTypeID = null;
      // @ts-expect-error TS2322
      expensesWithSplits.costCenterID = null;
      _.set(expensesWithSplits, ["customFields", "project"], "Project 2 {NAME}");
      expensesWithSplits.status = "submitted";
      expensesWithSplits.areSplitsInDraft = true;
      const update = await evalAndGetUpdates(expensesWithSplits, ctx);

      expect(update).to.exist;
      expect(update.splits).to.not.exist;
      expect(update.customFields.projectCode).to.equal("102-blank-blank {NAME}");
    });

    it("should apply default value when rule has no condition columns (andSetValuesFrom is empty)", async () => {
      const allRulesRes = await Rules.getAll(200);
      for (const rule of allRulesRes.body) {
        await Rules.delete(rule.ID, 204, { hardDelete: true });
      }
      const currRuleBody = {
        type: RuleType.mappingConfiguration,
        description: "Test apply mapping rules",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [],
              operator: "multiSetElastic",
              defaultValue: { ID: "DEFAULT VALUE {ID}", name: "DEFAULT VALUE {NAME}" },
              // @ts-expect-error TS18048
              setValueToField: currTestField.property,
            },
          ],
        },
      };
      const newRuleResponse = await Rules.create(currRuleBody, 200);
      const testEmptyRuleID = newRuleResponse.body.ID;
      // @ts-expect-error TS18048
      currTestField.useMultiSetMap = true;
      // @ts-expect-error TS18048
      currTestField.mappingRuleID = testEmptyRuleID;
      const originalTestExpense = Expenses.create(ctx.user.orgID);
      originalTestExpense.status = "submitted";
      await Rules.validateRule(testEmptyRuleID, 200);

      const testData = {
        testRuleItem: null,
        updateExpense: { amount: 1000 },
        // @ts-expect-error TS2532
        expectedValue: currRuleBody.evaluation.actions[0].defaultValue.name,
      };

      const updatedTestedExpense = _.merge(
        _.cloneDeep(originalTestExpense),
        testData.updateExpense,
      );
      const update = await evalAndGetUpdates(updatedTestedExpense, ctx);

      expect(update).to.exist;
      const { projectCode } = update.customFields;
      expect(projectCode).to.equal(testData.expectedValue);

      // reset test data
      // @ts-expect-error TS18048
      currTestField.mappingRuleID = testRuleID;
    });
  });

  describe("PUT /v3.0/rules/{ruleID}/items/bulksetvalue", () => {
    let testRuleID;
    let testRuleItem1;
    let ruleItem1Body;
    let testRuleItem2;
    let ruleItem2Body;

    beforeAll(async () => {
      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [conditionsField],
              operator: "multiSetElastic",
              // @ts-expect-error TS18048
              setValueToField: testField.property,
            },
          ],
        },
      };

      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;
    });

    beforeEach(async () => {
      // create test rule items
      ruleItem1Body = {
        conditions: {
          [conditionsField]: [{ ID: "value 1", name: "value 1" }],
        },
        set: {},
      };
      ruleItem2Body = {
        conditions: {
          [conditionsField]: [{ ID: "value 2", name: "value 2" }],
        },
        set: {},
      };

      const { body: newRuleItem1Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem1Body,
        200,
      );
      const { body: newRuleItem2Response } = await Rules.createRuleItem(
        testRuleID,
        ruleItem2Body,
        200,
      );
      const { body: newRuleItem1Body } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItem1Response.ID,
        200,
      );
      const { body: newRuleItem2Body } = await Rules.getRuleItemByID(
        testRuleID,
        newRuleItem2Response.ID,
        200,
      );

      expect(newRuleItem1Body.set).to.exist;
      expect(newRuleItem2Body.set).to.exist;

      expect(newRuleItem1Body.conditions).to.exist;
      expect(newRuleItem2Body.conditions).to.exist;

      testRuleItem1 = newRuleItem1Body;
      testRuleItem2 = newRuleItem2Body;
    });

    it("should update a set mapping rule items for mappingConfiguration rules", async () => {
      ruleItem1Body.ID = testRuleItem1.ID;
      let response = await Rules.getRuleItemByID(testRuleID, testRuleItem1.ID, 200);
      expect(response.body).to.deep.equal(ruleItem1Body);

      const itemIDs = [testRuleItem1.ID, testRuleItem2.ID];

      const set = {
        // @ts-expect-error TS18048
        [testField.property]: { ID: "value 1", name: "value 1" },
      };

      await Rules.updateMappingRuleItems(testRuleID, { itemIDs, set }, 204);
      response = await Rules.getRuleItemByID(testRuleID, testRuleItem1.ID, 200);
      let checkUpdateBody = { ...testRuleItem1, set };
      expect(response.body).to.deep.equal(checkUpdateBody);

      response = await Rules.getRuleItemByID(testRuleID, testRuleItem2.ID, 200);
      checkUpdateBody = { ...testRuleItem2, set };
      expect(response.body).to.deep.equal(checkUpdateBody);
    });

    it("should return error for not-existing rule", async () => {
      const wrongTestRuleID = "wrong-rule-id";
      const set = {
        // @ts-expect-error TS18048
        [testField.property]: { ID: "value 1", name: "value 1" },
      };
      const itemIDs = [testRuleItem1.ID];

      const response = await Rules.updateMappingRuleItems(wrongTestRuleID, { itemIDs, set }, 404);
      expect(response.body.errorMessage).to.include("ruleID");
    });

    it("should return error for wrong item ids in request body", async () => {
      const set = {
        // @ts-expect-error TS18048
        [testField.property]: { ID: "value 1", name: "value 1" },
      };
      const itemIDs = "wrong-item-ids";

      const response = await Rules.updateMappingRuleItems(testRuleID, { itemIDs, set }, 400);
      expect(response.body.errorMessage).to.include("Invalid request");
    });

    it("should return error for wrong set object in request body", async () => {
      const set = "wrong-set-mapping";
      const itemIDs = [testRuleItem1.ID];

      const response = await Rules.updateMappingRuleItems(testRuleID, { itemIDs, set }, 400);
      expect(response.body.errorMessage).to.include("Invalid request");
    });
  });

  describe("POST /v3.0/rules/{ruleID}/items/validate", () => {
    let standardFields;
    let testRuleID;
    let testRuleItemsSet: Record<string, Partial<IEvaluatedRuleListItem>[]>;
    let testRuleItemsAmount = 0;

    beforeAll(async () => {
      standardFields = allFields.filter((item) =>
        item.canBeUsedOn?.includes("mappingConfiguration"),
      );
      // create mapping rule
      const ruleBody = {
        type: RuleType.mappingConfiguration,
        description: "Simple mapping rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "neq",
              property: "status",
              value: "pendingSettlement",
            },
          ],
          actions: [
            {
              andSetValuesFrom: [
                standardFields[0].property,
                standardFields[1].property,
                standardFields[2].property,
                standardFields[3].property,
                "amount",
              ],
              operator: "multiSetElastic",
              // @ts-expect-error TS18048
              setValueToField: testField.property,
            },
          ],
        },
      };
      const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
      testRuleID = newRuleResponse.ID;

      const ruleItemsSets: Record<string, Partial<IEvaluatedRuleListItem>[]> = {
        duplicated: [
          {
            conditions: {
              [standardFields[0].property]: [
                { ID: "value 1", name: "value 1" },
                { ID: "value 2", name: "value 2" },
              ],
              [standardFields[1].property]: [
                { ID: "value 3", name: "value 3" },
                { ID: "value 4", name: "value 4" },
              ],
              [standardFields[2].property]: [
                { ID: "value 5", name: "value 5" },
                { ID: "value 6", name: "value 6" },
              ],
              [standardFields[3].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 11",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [
                { ID: "value 1", name: "value 1" },
                { ID: "value 2", name: "value 2" },
              ],
              [standardFields[1].property]: [
                { ID: "value 3", name: "value 3" },
                { ID: "value 4", name: "value 4" },
              ],
              [standardFields[2].property]: [
                { ID: "value 5", name: "value 5" },
                { ID: "value 6", name: "value 6" },
              ],
              [standardFields[3].property]: [
                { ID: "value 7", name: "value 7" },
                { ID: "value 8", name: "value 8" },
              ],
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [
                { ID: "value 1", name: "value 1" },
                { ID: "value 2", name: "value 2" },
              ],
              [standardFields[1].property]: [
                { ID: "value 3", name: "value 3" },
                { ID: "value 4", name: "value 4" },
              ],
              [standardFields[2].property]: [
                { ID: "value 5", name: "value 5" },
                { ID: "value 6", name: "value 6" },
              ],
              [standardFields[3].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [{ ID: "value 2", name: "value 2" }],
              [standardFields[1].property]: [{ ID: "value 3", name: "value 3" }],
              [standardFields[2].property]: [{ ID: "value 6", name: "value 6" }],
              [standardFields[3].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [{ ID: "value 1", name: "value 1" }],
              [standardFields[1].property]: [{ ID: "value 4", name: "value 4" }],
              [standardFields[2].property]: [{ ID: "value 5", name: "value 5" }],
              [standardFields[3].property]: [{ ID: "value 8", name: "value 8" }],
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 13",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 14",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: null,
              [standardFields[1].property]: null,
              [standardFields[2].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 15",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: null,
              [standardFields[1].property]: null,
              [standardFields[2].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 16",
            },
          },
        ],
        invalid: [
          {
            conditions: {
              [standardFields[0].property]: [{ ID: "value 1", name: "value 1" }],
            },
            set: {},
          },
          {
            conditions: {},
            set: {},
          },
        ],
        invalidDuplicated: [
          {
            conditions: {
              [standardFields[0].property]: [
                { ID: "value 10", name: "value 10" },
                { ID: "value 12", name: "value 12" },
              ],
              [standardFields[1].property]: [{ ID: "value 11", name: "value 11" }],
            },
            set: {},
          },
          {
            conditions: {
              [standardFields[0].property]: [
                { ID: "value 9", name: "value 9" },
                { ID: "value 10", name: "value 10" },
              ],
              [standardFields[1].property]: [
                { ID: "value 11", name: "value 11" },
                { ID: "value 14", name: "value 14" },
              ],
            },
            set: {},
          },
        ],
        valid: [
          {
            conditions: {},
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [{ ID: "value 10", name: "value 10" }],
              [standardFields[1].property]: [{ ID: "value 4", name: "value 4" }],
              [standardFields[2].property]: [{ ID: "value 5", name: "value 5" }],
              [standardFields[3].property]: [{ ID: "value 8", name: "value 8" }],
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 12",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: [{ ID: "value 10", name: "value 10" }],
              [standardFields[1].property]: [{ ID: "value 4", name: "value 4" }],
              [standardFields[2].property]: [{ ID: "value 5", name: "value 5" }],
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 15",
            },
          },
          {
            conditions: {
              [standardFields[0].property]: null,
              [standardFields[1].property]: null,
              [standardFields[3].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 16",
            },
          },
          {
            conditions: {
              [standardFields[3].property]: null,
            },
            set: {
              // @ts-expect-error TS18048
              [testField.property]: "value 17",
            },
          },
        ],
      };
      for (const ruleItems of _.values(ruleItemsSets)) {
        testRuleItemsAmount += ruleItems.length;
        for (const ruleItem of ruleItems) {
          const { body: createdRuleItem } = await Rules.createRuleItem(testRuleID, ruleItem, 200);
          // save IDs of created rule items for next testing steps
          ruleItem.ID = createdRuleItem.ID;
        }
      }

      testRuleItemsSet = ruleItemsSets;
    }, 20000);

    afterAll(async () => {
      await Rules.delete(testRuleID, 204);
    });

    it("should validate rule items", async () => {
      const { body: validationResult } = await Rules.validateRule(testRuleID, 200);
      expect(validationResult).to.exist;
      expect(validationResult.hasInvalidRuleItems).to.equal(true);

      const { body: validatedResponse } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(validatedResponse.items).to.be.an("array");
      expect(validatedResponse.items.length).to.equal(testRuleItemsAmount);

      Rules.checkValidatedRuleItems(validatedResponse.items, testRuleItemsSet);
    });

    it("should clear validation errors for rule items those were made valid", async () => {
      // update rule items
      // make first duplicated element valid and move to list of valid items
      // @ts-expect-error TS18048
      const firstDuplicatedItem = testRuleItemsSet.duplicated.shift();
      // @ts-expect-error TS18048
      firstDuplicatedItem.conditions = {
        [standardFields[0].property]: [
          { ID: "value 21", name: "value 21" },
          { ID: "value 22", name: "value 22" },
        ],
        [standardFields[1].property]: [
          { ID: "value 3", name: "value 3" },
          { ID: "value 4", name: "value 4" },
        ],
        [standardFields[2].property]: [
          { ID: "value 5", name: "value 5" },
          { ID: "value 6", name: "value 6" },
        ],
      };
      await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: firstDuplicatedItem?.ID || "",
        requestBody: firstDuplicatedItem,
        expectedStatusCode: 200,
      });
      // @ts-expect-error TS18048
      testRuleItemsSet.valid.push(firstDuplicatedItem);

      // make last invalid item valid and move to list of valid items
      // @ts-expect-error TS18048
      const lastInvalidItem = testRuleItemsSet.invalid.pop();
      // @ts-expect-error TS18048
      lastInvalidItem.conditions = {
        [standardFields[0].property]: [
          { ID: "value 21", name: "value 21" },
          { ID: "value 22", name: "value 22" },
        ],
        [standardFields[1].property]: [
          { ID: "value 23", name: "value 23" },
          { ID: "value 24", name: "value 24" },
        ],
      };
      // @ts-expect-error TS18048
      lastInvalidItem.set = {
        // @ts-expect-error TS18048
        [testField.property]: "value 25",
      };

      await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: lastInvalidItem?.ID || "",
        requestBody: lastInvalidItem,
        expectedStatusCode: 200,
      });
      // @ts-expect-error TS18048
      testRuleItemsSet.valid.push(lastInvalidItem);

      const { body: validationResult } = await Rules.validateRule(testRuleID, 200);
      expect(validationResult).to.exist;
      expect(validationResult.hasInvalidRuleItems).to.equal(true);

      const { body: validatedRuleItems } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(validatedRuleItems.items).to.be.an("array");
      expect(validatedRuleItems.items.length).to.equal(testRuleItemsAmount);

      Rules.checkValidatedRuleItems(validatedRuleItems.items, testRuleItemsSet);
    });

    it("should add validation errors for rule items those were made invalid", async () => {
      // update rule items
      // make first valid item broken and move it to the list with invali rule items
      // @ts-expect-error TS18048
      const firstValidItem = testRuleItemsSet.valid.shift();
      // @ts-expect-error TS18048
      firstValidItem.set = {};
      await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: firstValidItem?.ID || "",
        requestBody: firstValidItem,
        expectedStatusCode: 200,
      });
      // @ts-expect-error TS18048
      testRuleItemsSet.invalid.push(firstValidItem);

      const { body: validationResult } = await Rules.validateRule(testRuleID, 200);
      expect(validationResult).to.exist;
      expect(validationResult.hasInvalidRuleItems).to.equal(true);

      const { body: validatedRuleItems } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(validatedRuleItems.items).to.be.an("array");
      expect(validatedRuleItems.items.length).to.equal(testRuleItemsAmount);

      Rules.checkValidatedRuleItems(validatedRuleItems.items, testRuleItemsSet);
    });

    it("should add validation errors for rule items those were made duplicates", async () => {
      // update rule items
      // make last duplicated and invalid item just duplicated but valid
      // @ts-expect-error TS18048
      const lastInvalidDuplicatedItem = testRuleItemsSet.invalidDuplicated.pop();
      // @ts-expect-error TS18048
      lastInvalidDuplicatedItem.set = {
        // @ts-expect-error TS18048
        [testField.property]: "value 12",
      };
      await Rules.updateRuleItem({
        ruleID: testRuleID,
        itemID: lastInvalidDuplicatedItem?.ID || "",
        requestBody: lastInvalidDuplicatedItem,
        expectedStatusCode: 200,
      });
      // @ts-expect-error TS18048
      testRuleItemsSet.duplicated.push(lastInvalidDuplicatedItem);

      const { body: validationResult } = await Rules.validateRule(testRuleID, 200);
      expect(validationResult).to.exist;
      expect(validationResult.hasInvalidRuleItems).to.equal(true);

      const { body: validatedRuleItems } = await Rules.getRuleItemsByRuleID({
        expectedStatusCode: 200,
        ruleID: testRuleID,
      });
      expect(validatedRuleItems.items).to.be.an("array");
      expect(validatedRuleItems.items.length).to.equal(testRuleItemsAmount);

      Rules.checkValidatedRuleItems(validatedRuleItems.items, testRuleItemsSet);
    });
  });
});
