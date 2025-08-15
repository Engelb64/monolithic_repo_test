import * as fs from "fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RuleType } from "../rules";
import { allFields } from "./fields";
import { Rules, setup } from "./setup-unit-tests";

describe("Download CSV with mapping rules", { timeout: 30000 }, () => {
  const dir = `${__dirname}/filesForTests`;
  const fileName = "test-fileName.csv";
  const filePath = `${dir}/${fileName}`;
  let ruleID = "";
  let testField;

  beforeAll(async () => {
    await setup();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir);
    }
    testField = allFields.find((item) => item.creatorID === "TEST_RULE_ITEMS");
  });
  afterAll(async () => {
    ruleID && (await Rules.delete(ruleID, 204));
    try {
      fs.existsSync(filePath) && fs.unlinkSync(filePath);
    } catch (err) {
      console.log(err);
    }
  });
  it("should create a buffer suitable for file creation and reading", async () => {
    const andSetValueFrom = ["amount", "costCenterID", "expenseTypeID", "userID"];
    const setValueToField = testField.property;
    const ruleBody = {
      type: RuleType.mappingConfiguration,
      description: "Simple mapping rule test",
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
            andSetValuesFrom: andSetValueFrom,
            operator: "multiSetElastic",
            defaultValue: "defaultValueTestID",
            setValueToField,
          },
        ],
      },
    };

    const { body: newRuleResponse } = await Rules.create(ruleBody, 200);
    ruleID = newRuleResponse.ID;
    const { body: newRuleBody } = await Rules.getByID(ruleID, 200);
    expect(newRuleBody.evaluation.actions.length).to.equal(1);
    const res = await Rules.getRuleItemsByRuleID({
      expectedStatusCode: 200,
      ruleID: newRuleBody.ID,
    });
    expect(res.body.items).to.be.an("array");
    expect(res.body.items.length).to.equal(0);

    const standardFields = allFields.filter((item) =>
      item.canBeUsedOn?.includes("mappingConfiguration"),
    );
    const ruleItemBody0 = {
      conditions: {},
      set: {},
    };
    const ruleItemBody = {
      conditions: {
        // @ts-expect-error TS2464
        [andSetValueFrom[1]]: [
          { ID: "{ID}_1[1]", name: "{NAME}_1" },
          { ID: "{ID}_2[1]", name: "{NAME}_2" },
          { ID: "{ID}_3[1]", name: "{NAME}_3" },
          { ID: "{ID}_4[1]", name: "{NAME}_4" },
          { ID: "{ID}_5[1]", name: "{NAME}_5" },
        ],
        // @ts-expect-error TS2464
        [andSetValueFrom[2]]: [
          { ID: "{ID}_1[2]", name: "{NAME}_1" },
          { ID: "{ID}_2[2]", name: "{NAME}_2" },
        ],
        // @ts-expect-error TS2464
        [andSetValueFrom[3]]: [...Array.from({ length: 2028 })].map((_, i) => ({
          ID: `{ID}_${andSetValueFrom[3]}_${i}`,
          name: `{NAME}_${andSetValueFrom[3]}_${i}`,
        })),
        amount_gt: 0,
        amount_lt: 0,
        amount_eq: 0,
      },
      set: {
        [setValueToField]: { ID: "{ID}_SET", name: "{NAME}_SET" },
      },
    };
    const ruleItemBody1 = {
      conditions: {
        // @ts-expect-error TS2532
        [standardFields[1].property]: [
          { ID: "{ID}_11[1]", name: "{NAME}_11" },
          { ID: "{ID}_12[1]", name: "{NAME}_12" },
          { ID: "{ID}_13[1]", name: "{NAME}_13" },
          { ID: "{ID}_14[1]", name: "{NAME}_14" },
          { ID: "{ID}_15[1]", name: "{NAME}_15" },
        ],
        amount: null,
      },
      set: {
        [setValueToField]: { ID: "{ID}_SET_1", name: "{NAME}_SET_1" },
      },
    };
    const ruleItemBody2 = {
      conditions: {
        // @ts-expect-error TS2464
        [andSetValueFrom[2]]: [
          { ID: "{ID}_21[2]", name: "{NAME}_21" },
          { ID: "{ID}_22[2]", name: "{NAME}_22" },
        ],
      },
      set: {
        [setValueToField]: { ID: "{ID}_SET_2", name: "{NAME}_SET_2" },
      },
    };
    const ruleItemBody3 = {
      conditions: {
        // @ts-expect-error TS2464
        [andSetValueFrom[3]]: [{ ID: "{ID}_31[3]", name: "{NAME}_31" }],
      },
      set: {
        [setValueToField]: { ID: "{ID}_SET_3", name: "{NAME}_SET_3" },
      },
    };
    const ruleItemBody4 = {
      conditions: {
        // @ts-expect-error TS2464
        [andSetValueFrom[2]]: null,
        amount: null,
      },
      set: {
        [setValueToField]: { ID: "{ID}_SET_4", name: "{NAME}_SET_4" },
      },
    };

    await Rules.createRuleItem(ruleID, ruleItemBody0, 200);
    await Rules.createRuleItem(ruleID, ruleItemBody, 200);
    await Rules.createRuleItem(ruleID, ruleItemBody1, 200);
    await Rules.createRuleItem(ruleID, ruleItemBody2, 200);
    await Rules.createRuleItem(ruleID, ruleItemBody3, 200);
    await Rules.createRuleItem(ruleID, ruleItemBody4, 200);

    const res2 = await Rules.getRuleItemsByRuleID({
      expectedStatusCode: 200,
      ruleID: newRuleBody.ID,
    });
    expect(res2.body.items.length).to.equal(6);

    const exportResponse = await Rules.exportRules(newRuleBody.ID);
    expect(exportResponse.body).to.exist;
    expect(exportResponse.body.downloadURI).to.exist;
  });
});
