import { beforeAll, describe, expect, it } from "vitest";

import { testLog } from "@core/test-utils";

import { RuleType } from "../rules";
import { allFields } from "./fields";
import { approver1, Rules, setup, spender, spender3 } from "./setup-unit-tests";

describe("Getting rules tests", { timeout: 20000 }, () => {
  describe("Approval rules from DynamoDB", () => {
    let ruleBody1;
    let ruleBody2;
    let ruleBody3;
    let ruleBody4;
    let ruleID1;

    beforeAll(async () => {
      await setup();
      const standardField = allFields.find((item) => !item.isUserDefined);
      ruleBody1 = {
        type: RuleType.autoApproval,
        description: "Simple auto appoval rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "lte",
              property: "amount",
              value: 5,
            },
          ],
          actions: [
            {
              operator: "autoApprove",
            },
          ],
        },
      };
      ruleBody2 = {
        type: RuleType.customApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              property: "amount",
              isExclusion: false,
              value: 2600,
              operator: "gte",
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };
      ruleBody3 = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender3.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };
      ruleBody4 = {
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
                standardField.property,
              ],
              operator: "multiSetElastic",
              defaultValue: { ID: "defaultValueID", name: "defaultValueName" },
            },
          ],
        },
      };

      let response = await Rules.create(ruleBody1, 200);
      ruleID1 = response.body.ID;

      response = await Rules.create(ruleBody2, 200);
      response = await Rules.create(ruleBody3, 200);

      response = await Rules.create(ruleBody4, 200);
    });

    describe("GET /v3.0/rules", () => {
      it("Should get approval rules", async () => {
        testLog("Getting all...");
        let response: any;
        response = await Rules.getAll(200);
        expect(response.body.length).to.equal(5);

        testLog(`Getting approval rules, ${RuleType.autoApproval} type`);
        response = await Rules.getByType(RuleType.autoApproval, 200);
        expect(response.body.length).to.equal(1);

        testLog(`Getting approval rules, ${RuleType.customApprovalRouting} type`);
        response = await Rules.getByType(RuleType.customApprovalRouting, 200);
        expect(response.body.length).to.equal(1);

        testLog(`Getting approval rules, ${RuleType.defaultApprovalRouting} type`);
        response = await Rules.getByType(RuleType.defaultApprovalRouting, 200);
        expect(response.body.length).to.equal(1);

        testLog(`Getting approval rules, ${RuleType.mappingConfiguration} type`);
        response = await Rules.getByType(RuleType.mappingConfiguration, 200);
        expect(response.body.length).to.equal(1);

        testLog(`Getting approval rules, ${RuleType.directReimbursable} type`);
        response = await Rules.getByType(RuleType.directReimbursable, 200);
        expect(response.body.length).to.equal(1);
      });
    });

    describe("GET /v3.0/rules/{ruleID}", () => {
      it("Should get approval rule by ruleID", async () => {
        const response = await Rules.getByID(ruleID1, 200);
        expect(response.body.evaluation).to.deep.equal(ruleBody1.evaluation);
        expect(response.body.evaluation).not.to.deep.equal(ruleBody2.evaluation);

        testLog("Getting error by incorrect ruleID...");
        await Rules.getByID("incorrect-ID", 404);
      });
    });
  });
});
