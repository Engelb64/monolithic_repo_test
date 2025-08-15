import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { RuleType } from "../rules";
import { Expenses } from "./external-services";
import { allFields } from "./fields";
import {
  approver1,
  approver2,
  ctx,
  evalAndGetApproverIDInActionOn,
  evalAndGetExpense,
  ExpensePolicies,
  financeManager,
  Rules,
  setContextUser,
  setup,
  spender,
  spender1,
  spender2,
  validateExpense,
} from "./setup-unit-tests";

describe("Custom Approval rule type", () => {
  describe("Approval rules from DynamoDB", () => {
    beforeAll(setup);

    describe("POST /v3.0", () => {
      it("should create a custom approval routing rule", async () => {
        const ruleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "gte",
                property: "amount",
                value: 9900,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: approver2.ID,
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);

        const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
        expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
        expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);
      });

      it("should add ruleID to policies when rule is created", async () => {
        const ruleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "gte",
                property: "amount",
                value: 9900,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: approver2.ID,
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);

        await Rules.getByID(newRuleResponse.body.ID, 200);

        // have to be checked only if old architecture is enabled
        // because policy.ruleIDs isn't used anymore in new architecture with ES
        let policies = await ExpensePolicies.getAll(200);
        expect(policies.body.length).to.be.greaterThan(0);

        // all policies should have ID of created rule in ruleIDs
        policies.body.forEach((policy) => {
          expect(policy.ruleIDs).to.be.an("array").that.include(newRuleResponse.body.ID);
        });

        await Rules.delete(newRuleResponse.body.ID, 204);

        // have to be checked only if old architecture is enabled
        // because policy.ruleIDs isn't used anymore in new architecture with ES

        policies = await ExpensePolicies.getAll(200);
        expect(policies.body.length).to.be.greaterThan(0);

        // all policies should have ID of created rule in ruleIDs
        policies.body.forEach((policy) => {
          expect(policy.ruleIDs).to.be.an("array").that.not.include(newRuleResponse.body.ID);
        });
      });

      it("should not create a custom approval routing rule with mapping configuration in conditions", async () => {
        const mappingConfigurationFields = allFields.filter(({ useMultiSetMap }) => useMultiSetMap);
        expect(mappingConfigurationFields).to.be.an("array");
        expect(mappingConfigurationFields.length).to.be.greaterThan(0);

        const [mappingRule] = mappingConfigurationFields;

        const ruleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "gte",
                property: "amount",
                value: 9900,
              },
              {
                operator: "eq",
                // @ts-expect-error TS18048
                property: mappingRule.property,
                value: "some-value",
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: approver2.ID,
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const {
          body: { errorMessage },
        } = await Rules.create(ruleBody, 400);
        expect(errorMessage).to.exist;
        // @ts-expect-error TS18048
        const expectedMessage = `Approval rule contains not allowed fields in conditions: ${mappingRule.property}`;
        expect(errorMessage).to.include(expectedMessage);
      });
    });

    describe("PUT /v3.0/rules/{ruleID}", () => {
      it("should create and then update a rule", async () => {
        const oldSpenderUserID = _.clone(spender.ID);
        spender.ID = Utils.newID();
        const ruleBody = {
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

        const newRuleResponse = await Rules.create(ruleBody, 200);
        const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);

        expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
        expect(newRuleBody.body.evaluation.conditions.length).to.equal(2);

        const updateBody: any = {
          evaluation: {
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "PDP-11",
                  ID: approver1.ID,
                  lastName: "Digital",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };
        await Rules.update(newRuleResponse.body.ID, updateBody, 204);

        const updatedRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);

        expect(updatedRuleBody.body.evaluation.actions.length).to.equal(1);
        expect(updatedRuleBody.body.evaluation.conditions.length).to.equal(1);

        expect(updatedRuleBody.body.evaluation.actions[0].approver.firstName).to.equal(
          updateBody.evaluation.actions[0].approver.firstName,
        );
        expect(updatedRuleBody.body.evaluation.actions[0].approver.lastName).to.equal(
          updateBody.evaluation.actions[0].approver.lastName,
        );
        expect(updatedRuleBody.body.evaluation.actions[0].approver.ID).to.equal(
          updateBody.evaluation.actions[0].approver.ID,
        );

        spender.ID = oldSpenderUserID;
      });

      it("should not update a custom approval routing rule with mapping configuration in conditions", async () => {
        const mappingConfigurationFields = allFields.filter(({ useMultiSetMap }) => useMultiSetMap);
        expect(mappingConfigurationFields).to.be.an("array");
        expect(mappingConfigurationFields.length).to.be.greaterThan(0);

        const [mappingRule] = mappingConfigurationFields;

        const ruleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple rule to update",
          evaluation: {
            if: "all",
            conditions: [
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

        const newRuleResponse = await Rules.create(ruleBody, 200);
        const { body: newRuleBody } = await Rules.getByID(newRuleResponse.body.ID, 200);

        expect(newRuleBody.evaluation.actions.length).to.equal(1);
        expect(newRuleBody.evaluation.conditions.length).to.equal(1);

        const updateBody: any = {
          evaluation: {
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
              },
              {
                operator: "eq",
                // @ts-expect-error TS18048
                property: mappingRule.property,
                value: "some-value",
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "PDP-11",
                  ID: approver1.ID,
                  lastName: "Digital",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const {
          body: { errorMessage },
        } = await Rules.update(newRuleBody.ID, updateBody, 400);
        expect(errorMessage).to.exist;
        // @ts-expect-error TS18048
        const expectedMessage = `Approval rule contains not allowed fields in conditions: ${mappingRule.property}`;
        expect(errorMessage).to.include(expectedMessage);
      });
    });

    describe("POST /v3.0/expense/workflow/execution", () => {
      beforeAll(async () => {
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
        await Rules.getByID(newRuleResponse.body.ID, 200);
      });

      it("should prioritize custom approver", async () => {
        const expense = Expenses.create(ctx.user.orgID);
        expense.userID = spender1.ID;
        expense.status = "submitted";

        setContextUser(ctx, spender1);

        // Adding custom approval routing rule
        const customRuleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule - 1",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender1.ID,
              },
              {
                operator: "gte",
                property: "amount",
                value: 50,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Finance",
                  ID: financeManager.ID,
                  lastName: "Manager",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        await Rules.create(customRuleBody, 200);

        const customRuleBody2 = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule - 2",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender1.ID,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Approver",
                  ID: approver1.ID,
                  lastName: "1",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        await Rules.create(customRuleBody2, 200);

        let currentApprover = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApprover).to.equal(financeManager.ID);

        // We`re creating new default approval routing rule because rules execution is ordered and checking
        // for custom approver set if the custom approval routing rule is last would not cover all the cases
        const ruleBody = {
          type: RuleType.defaultApprovalRouting,
          description: "Simple default rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender1.ID,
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

        await Rules.create(ruleBody, 200);
        currentApprover = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApprover).to.equal(financeManager.ID);
      });

      it("should auto approve (before custom approval rules)", async () => {
        const expense = Expenses.create(ctx.user.orgID);
        expense.userID = spender1.ID;
        expense.status = "submitted";
        expense.isTransactionSettled = true;
        expense.amount = 4;
        // @ts-expect-error TS18048
        const approverID = expense.currentApprover.user.ID;

        setContextUser(ctx, spender1);
        const updatedExpense = await evalAndGetExpense(expense, ctx);

        validateExpense({
          expense: updatedExpense,
          status: "approved",
          approvers: undefined,
          currentApprover: approverID,
        });
      });

      describe("Custom approval routing rules order", () => {
        beforeAll(async () => {
          const { body: existingCustomApprovalRules } = await Rules.getByType(
            RuleType.customApprovalRouting,
            200,
          );
          if (_.isArray(existingCustomApprovalRules) && !_.isEmpty(existingCustomApprovalRules)) {
            for (const rule of existingCustomApprovalRules) {
              await Rules.delete(rule.ID, 204);
            }
          }

          let rulesOrderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);
          expect(rulesOrderResponse?.body?.ruleIDs?.length).to.equal(0);

          setContextUser(ctx, spender1);

          // Adding custom approval routing rules
          const customRuleBody = {
            type: RuleType.customApprovalRouting,
            description: "Simple custom rule - 1",
            evaluation: {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  property: "userID",
                  value: spender1.ID,
                },
                {
                  operator: "eq",
                  property: "amount",
                  value: 55550,
                },
              ],
              actions: [
                {
                  approver: {
                    firstName: approver1.firstName,
                    ID: approver1.ID,
                    lastName: approver1.lastName,
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          };
          await Rules.create(customRuleBody, 200);

          const customRuleBody2 = {
            type: RuleType.customApprovalRouting,
            description: "Simple custom rule - 2",
            evaluation: {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  property: "userID",
                  value: spender1.ID,
                },
                {
                  operator: "eq",
                  property: "amount",
                  value: 55550,
                },
              ],
              actions: [
                {
                  approver: {
                    firstName: approver2.firstName,
                    ID: approver2.ID,
                    lastName: approver2.lastName,
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          };
          await Rules.create(customRuleBody2, 200);

          const customRuleBody3 = {
            type: RuleType.customApprovalRouting,
            description: "Simple custom rule - 3",
            evaluation: {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  property: "userID",
                  value: spender1.ID,
                },
                {
                  operator: "eq",
                  property: "amount",
                  value: 55550,
                },
              ],
              actions: [
                {
                  approver: {
                    firstName: financeManager.firstName,
                    ID: financeManager.ID,
                    lastName: financeManager.lastName,
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          };
          await Rules.create(customRuleBody3, 200);

          rulesOrderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);
          expect(rulesOrderResponse?.body?.ruleIDs?.length).to.equal(3);

          setContextUser(ctx, spender1);
        });

        it("should be able to change custom approval routing rules order of evaluation", async () => {
          const expense = Expenses.create(ctx.user.orgID);

          let rulesOrderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);

          const ruleIDsArray = rulesOrderResponse.body.ruleIDs;

          expense.userID = spender1.ID;
          expense.amount = 55550;
          expense.status = "submitted";

          const currentApproverID = await evalAndGetApproverIDInActionOn(expense, ctx);
          expect(currentApproverID).to.equal(approver1.ID);

          // Swapping
          [ruleIDsArray[0], ruleIDsArray[2]] = [ruleIDsArray[2], ruleIDsArray[0]];

          await Rules.setOrderByType(RuleType.customApprovalRouting, ruleIDsArray, 204);

          rulesOrderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);

          const newApproverID = await evalAndGetApproverIDInActionOn(expense, ctx);
          expect(newApproverID).to.equal(financeManager.ID);
        });
      });
    });

    describe("DELETE /v3.0/{ruleID}", () => {
      beforeAll(async () => {
        const ruleBody = {
          type: RuleType.defaultApprovalRouting,
          description: "Simple rule to test default approval routing",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender2.ID,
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

        await Rules.create(ruleBody, 200);
      });

      it("should delete a rule", async () => {
        let response = await Rules.getByType(RuleType.customApprovalRouting, 200);
        const items = response.body;
        const lengthBeforeDeletion = items.length;

        const ruleIDToDelete = items[0].ID;
        let orderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);
        expect(orderResponse.body.ruleIDs.find((ruleID) => ruleID === ruleIDToDelete)).to.exist;

        await Rules.delete(ruleIDToDelete, 204);
        response = await Rules.getByType(RuleType.customApprovalRouting, 200);
        expect(response.body.length).to.equal(lengthBeforeDeletion - 1);

        orderResponse = await Rules.getOrderByType(RuleType.customApprovalRouting, 200);
        expect(orderResponse.body.ruleIDs.find((ruleID) => ruleID === ruleIDToDelete)).to.not.exist;
      });

      it("should delete ruleID from policies when rule is deleted", async () => {
        const ruleBody = {
          type: RuleType.customApprovalRouting,
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "gte",
                property: "amount",
                value: 9900,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: approver2.ID,
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);
        await Rules.getByID(newRuleResponse.body.ID, 200);

        await Rules.delete(newRuleResponse.body.ID, 204);

        // have to be checked only if old architecture is enabled
        // because policy.ruleIDs isn't used anymore in new architecture with ES

        const policies = await ExpensePolicies.getAll(200);
        // all policies should have ID of created rule in ruleIDs
        policies.body.forEach((policy) => {
          expect(policy.ruleIDs).to.be.an("array").that.not.include(newRuleResponse.body.ID);
        });
      });

      it("CV3-7442: should delete all custom rules and still set default approver", async () => {
        const response = await Rules.getByType(RuleType.customApprovalRouting, 200);
        for (const rule of response.body) {
          await Rules.delete(rule.ID, 204);
        }

        const expense = Expenses.create(ctx.user.orgID);
        expense.userID = spender2.ID;
        expense.status = "submitted";

        const rules = await Rules.getAll(200);
        expect(rules.body.length).to.not.equal(0);
        expect(
          rules.body.filter((rule) => rule.type === RuleType.autoApproval).length,
        ).to.be.greaterThan(0);
        expect(
          rules.body.filter((rule) => rule.type === RuleType.customApprovalRouting).length,
        ).to.equal(0);

        setContextUser(ctx, spender);
        const currentApproverID = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApproverID).to.equal(approver1.ID);
      });
    });
  });
});
