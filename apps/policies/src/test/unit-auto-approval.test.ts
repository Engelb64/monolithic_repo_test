import { beforeAll, describe, expect, it } from "vitest";

import { RuleType } from "../rules";
import { approver1, Rules, setup } from "./setup-unit-tests";

describe("Auto Approval rule type", () => {
  describe("Approval rules from DynamoDB", () => {
    beforeAll(async () => {
      await setup();
    });

    it("POST /v3.0: should create an auto approval routing rule", async () => {
      const ruleBody = {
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

      const newRuleResponse = await Rules.create(ruleBody, 200);
      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.actions[0].operator).to.equal("autoApprove");
    });

    it("should return an error on create auto approval routing rule without 'autoApprove' operator", async () => {
      const ruleBody = {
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
              operator: "nonAutoApprove",
            },
          ],
        },
      };

      const response = await Rules.create(ruleBody, 400);
      expect(response.body.errorMessage).to.include('"autoApprove" operator');
    });

    it("should return an error on create auto approval routing rule with 'setApproverToSpecificUser' operator", async () => {
      const ruleBody = {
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

      const response = await Rules.create(ruleBody, 400);
      expect(response.body.errorMessage).to.include("approver");
    });

    it("should return an error on create auto approval routing rule with 'setApproverToSpecificUser' and 'setApproverToUserInCostCenter' operators", async () => {
      const ruleBody = {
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
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToUserInCostCenter",
            },
          ],
        },
      };

      const response = await Rules.create(ruleBody, 400);
      expect(response.body.errorMessage).to.include("approver");
    });
  });
});
