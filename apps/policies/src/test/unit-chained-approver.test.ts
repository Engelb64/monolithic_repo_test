import _ from "lodash";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  REVIEWED_STATUSES,
  UNSUBMITTED_STATUSES,
  type ExpenseStatusType,
  type IExpense,
} from "@core/center-sdk";
import { Expect } from "@core/test-utils";

import { DEFAULT_APPROVER_LOOKUP_KEY } from "../engine/Actions";
import { RuleType } from "../rules";
import { Expenses, Users } from "./external-services";
import {
  approver1,
  approver2,
  approver3,
  chainRuleSpender,
  ctx,
  evalAndGetExpense,
  evalAndValidateExpense,
  ExpensePolicies,
  Rules,
  setContextUser,
  setup,
  spender,
  validateExpense,
} from "./setup-unit-tests";

describe("Chained Approver approval tests", () => {
  describe("Approval rules from DynamoDB", () => {
    // @ts-expect-error TS2322
    let ruleID: string = null;
    // @ts-expect-error TS2322
    let expense: IExpense = null;
    let persistedRuleBody: any;

    // @ts-expect-error TS2322
    let defaultApprovalRuleID: string = null;
    let persistedDefaultApprovalRuleBody: any;

    beforeAll(async () => {
      await setup();

      const policies = await ExpensePolicies.getAll(200);
      expect(policies.body.length).to.be.greaterThan(0);

      const originalPolicy = _.find(
        policies.body,
        (policy) => policy.name === "Default Expense Policy",
      );
      expect(originalPolicy).to.exist;

      const ruleBody = {
        type: RuleType.customApprovalRouting,
        description: "Simple chained approval rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: chainRuleSpender.ID,
            },
          ],
          actions: [
            {
              operator: "setApprover",
              approvers: [
                {
                  ID: approver1.ID,
                  firstName: approver1.firstName,
                  lastName: approver1.lastName,
                },
                {
                  ID: approver2.ID,
                  firstName: approver2.firstName,
                  lastName: approver2.lastName,
                },
              ],
            },
          ],
        },
      };
      Expect.exists(chainRuleSpender.defaultApprover?.ID);
      const defaultApprovalRuleBodyForChainRuleSpender = {
        type: RuleType.defaultApprovalRouting,
        description: `Default approver rule for ${chainRuleSpender.fullName}`,
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: chainRuleSpender.ID,
            },
          ],
          actions: [
            {
              operator: "setApproverToSpecificUser",
              approver: {
                ID: chainRuleSpender.defaultApprover.ID,
              },
            },
          ],
        },
      };

      let newRuleResponse = await Rules.create(ruleBody, 200);
      ruleID = newRuleResponse.body.ID;
      const resp1 = await Rules.getByID(ruleID, 200);
      persistedRuleBody = resp1.body;

      newRuleResponse = await Rules.create(defaultApprovalRuleBodyForChainRuleSpender, 200);
      defaultApprovalRuleID = newRuleResponse.body.ID;
      const resp2 = await Rules.getByID(defaultApprovalRuleID, 200);
      persistedDefaultApprovalRuleBody = resp2.body;

      expect(persistedRuleBody.evaluation.actions[0].approvers[0].ID).to.equal(approver1.ID);
      expect(persistedRuleBody.evaluation.actions[0].approvers[1].ID).to.equal(approver2.ID);
      expect(persistedDefaultApprovalRuleBody.evaluation.actions[0].approver.ID).to.equal(
        chainRuleSpender.defaultApprover.ID,
      );
    });

    beforeEach(async () => {
      // if rule is already created
      if (ruleID && persistedRuleBody) {
        // restore rule
        await Rules.update(ruleID, persistedRuleBody, 204);
        // create new default expense for each test
        setContextUser(ctx, chainRuleSpender);
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
      }
    });

    it("New unsubmitted Expense should have approvers assigned", async () => {
      for (const status of UNSUBMITTED_STATUSES) {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = status as ExpenseStatusType;

        expense = await evalAndValidateExpense({
          expense,
          status,
          approvers: [
            { ID: approver1.ID, status: "conditional" },
            { ID: approver2.ID, status: "conditional" },
          ],
          currentApprover: null,
          currentCtx: ctx,
        });
      }
    });

    it("New approved Expense should be skipped", async () => {
      for (const status of REVIEWED_STATUSES) {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = status as ExpenseStatusType;

        expense = await evalAndValidateExpense({
          expense,
          status,
          approvers: null,
          currentApprover: null,
          currentCtx: ctx,
        });
      }
    });

    it("Submitted expense should pass through approval chain", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      let approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "approved";

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "approved" },
          { ID: approver2.ID, status: "pending" },
        ],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "approved";

      expense = await evalAndValidateExpense({
        expense,
        status: "approved",
        approvers: [
          { ID: approver1.ID, status: "approved" },
          { ID: approver2.ID, status: "approved" },
        ],
        currentApprover: "",
        currentCtx: ctx,
      });
    });

    it("Status should be unsubmitted after an approver sends expense back", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      const approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "unsubmitted";

      expense = await evalAndValidateExpense({
        expense,
        status: "unsubmitted",
        approvers: [
          { ID: approver1.ID, status: "conditional" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: "",
        currentCtx: ctx,
      });
      expect(expense.requiresAttention).to.be.true;
    });

    it("Status should be rejected after an approver does a reject", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      const approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "rejected";

      expense = await evalAndValidateExpense({
        expense,
        status: "rejected",
        approvers: [
          { ID: approver1.ID, status: "rejected" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: "",
        currentCtx: ctx,
      });
    });

    it("Approvers should be recalculated after the approval chain is modified (already approved approver replaced)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      const approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "approved";

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "approved" },
          { ID: approver2.ID, status: "pending" },
        ],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1, approver3);
      await Rules.update(ruleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver3.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver3.ID,
        currentCtx: ctx,
      });
    });

    it("Approvers should be recalculated after the approval chain is modified (one of approvers replaced with spender)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1, spender);
      await Rules.update(ruleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });
    });

    it("Approvers should be recalculated after the approval chain is modified (one of approvers removed)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1);
      await Rules.update(ruleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });
    });

    it("Approvers should be recalculated after the approval chain is modified (approval order changed)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.reverse();
      await Rules.update(ruleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver2.ID, status: "pending" },
          { ID: approver1.ID, status: "conditional" },
        ],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });
    });

    it("Approver should be ignored if not in an approver role", async () => {
      const [{ approvers }] = persistedRuleBody.evaluation.actions;

      for (let i = 0; i < approvers.length; i++) {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";

        const user = Users.getByID(approvers[i].ID);
        // @ts-expect-error TS18048
        user.roles = ["SP"];

        expense = await evalAndGetExpense(expense, ctx);

        // @ts-expect-error TS18048
        user.roles = ["SP", "EA"];

        validateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
        });

        // Run again with roles restored
        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
          currentCtx: ctx,
        });
      }
    });

    it("Approver should be ignored if approver role was revoked, even if given back later", async () => {
      const [{ approvers }] = persistedRuleBody.evaluation.actions;
      for (let i = 0; i < approvers.length; i++) {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";

        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [
            { ID: approver1.ID, status: "pending" },
            { ID: approver2.ID, status: "conditional" },
          ],
          currentApprover: approver1.ID,
          currentCtx: ctx,
        });

        const user = Users.getByID(approvers[i].ID);
        // @ts-expect-error TS18048
        user.roles = ["SP"];

        expense = await evalAndGetExpense(expense, ctx);

        // @ts-expect-error TS18048
        user.roles = ["SP", "EA"];

        validateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
        });

        // Run again with roles restored
        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
          currentCtx: ctx,
        });
      }
    });

    it("Approver should be ignored if disabled", async () => {
      const [{ approvers }] = persistedRuleBody.evaluation.actions;
      for (let i = 0; i < approvers.length; i++) {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";

        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [
            { ID: approver1.ID, status: "pending" },
            { ID: approver2.ID, status: "conditional" },
          ],
          currentApprover: approver1.ID,
          currentCtx: ctx,
        });

        const user = Users.getByID(approvers[i].ID);
        // @ts-expect-error TS18048
        user.archived = true;

        expense = await evalAndGetExpense(expense, ctx);

        // @ts-expect-error TS18048
        user.archived = false;

        validateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
        });

        // Run again with user restored
        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approvers[i ? 0 : 1].ID, status: "pending" }],
          currentApprover: approvers[i ? 0 : 1].ID,
          currentCtx: ctx,
        });
      }
    });

    it("Expense should be approved if approved partially and rest of approvers if disabled", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // @ts-expect-error TS18048
      const approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "approved";

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "approved" },
          { ID: approver2.ID, status: "pending" },
        ],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      const user = Users.getByID(approver2.ID);
      // @ts-expect-error TS18048
      user.archived = true;

      expense = await evalAndGetExpense(expense, ctx);

      // @ts-expect-error TS18048
      user.archived = false;

      validateExpense({
        expense,
        status: "approved",
        approvers: [{ ID: approver1.ID, status: "approved" }],
        currentApprover: "",
      });

      // Run again with user restored
      expense = await evalAndValidateExpense({
        expense,
        status: "approved",
        approvers: [{ ID: approver1.ID, status: "approved" }],
        currentApprover: "",
        currentCtx: ctx,
      });
    });

    it("Expense should wait for FMs approval if there are no approvers", async () => {
      const user1 = Users.getByID(approver1.ID);
      const user2 = Users.getByID(approver2.ID);
      // @ts-expect-error TS18048
      user1.roles = ["SP"];
      // @ts-expect-error TS18048
      user2.roles = ["SP"];

      expense = await evalAndGetExpense(expense, ctx);

      // @ts-expect-error TS18048
      user1.roles = ["SP", "EA"];
      // @ts-expect-error TS18048
      user2.roles = ["SP", "EA"];

      validateExpense({
        expense,
        status: "submitted",
        approvers: [],
        currentApprover: "",
      });

      // Run again with roles restored

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [],
        currentApprover: "",
        currentCtx: ctx,
      });
    });

    it("Expense should wait for FMs approval if all approvers were disabled (even after partial approval)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });
      // @ts-expect-error TS18048
      const approver = expense.approvers.find((a) => a.status == "pending");
      // @ts-expect-error TS18048
      approver.status = "approved";

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "approved" },
          { ID: approver2.ID, status: "pending" },
        ],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      let user = Users.getByID(approver1.ID);
      // @ts-expect-error TS18048
      user.roles = ["SP"];

      expense = await evalAndGetExpense(expense, ctx);

      // @ts-expect-error TS18048
      user.roles = ["SP", "EA"];

      validateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
      });

      // Run again with user restored
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      user = Users.getByID(approver2.ID);
      // @ts-expect-error TS18048
      user.roles = ["SP"];

      expense = await evalAndGetExpense(expense, ctx);

      // @ts-expect-error TS18048
      user.roles = ["SP", "EA"];

      validateExpense({
        expense,
        status: "submitted",
        approvers: [],
        currentApprover: "",
      });

      // Run again with user restored
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [],
        currentApprover: "",
        currentCtx: ctx,
      });
    });

    it("should lookup default approver", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1, {
        ID: DEFAULT_APPROVER_LOOKUP_KEY,
        fullName: "Default approver",
      });
      await Rules.update(ruleID, ruleBody, 204);

      Expect.exists(chainRuleSpender.defaultApprover?.ID);
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: chainRuleSpender.defaultApprover.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver3.ID,
        currentCtx: ctx,
      });
    });

    it("should skip previously seen approvers", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });
      // modify rule
      const ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 0, {
        ID: DEFAULT_APPROVER_LOOKUP_KEY,
        fullName: "Default approver",
      });
      await Rules.update(ruleID, ruleBody, 204);

      Expect.exists(chainRuleSpender.defaultApprover?.ID);
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: chainRuleSpender.defaultApprover.ID, status: "pending" },
          { ID: approver1.ID, status: "conditional" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver3.ID,
        currentCtx: ctx,
      });
    });

    it("should skip default approver as approver action if none exists", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      let ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1, {
        ID: DEFAULT_APPROVER_LOOKUP_KEY,
        fullName: "Default approver",
      });
      await Rules.update(ruleID, ruleBody, 204);

      const user = Users.getByID(chainRuleSpender.ID);
      // @ts-expect-error TS18048
      const { defaultApprover } = user;
      // @ts-expect-error TS18048
      user.defaultApprover = null;

      // update default approval rule for test spender
      ruleBody = _.cloneDeep(persistedDefaultApprovalRuleBody);
      ruleBody.evaluation.actions[0].approver = {
        ID: null,
      };
      await Rules.update(defaultApprovalRuleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      // restore default approver for test spender
      // @ts-expect-error TS18048
      user.defaultApprover = defaultApprover;
      ruleBody = _.cloneDeep(persistedDefaultApprovalRuleBody);
      ruleBody.evaluation.actions[0].approver = {
        ID: defaultApprover.ID,
      };
      await Rules.update(defaultApprovalRuleID, ruleBody, 204);
    });

    it("should skip default approver as approver action if only ruleID in defaultApprover (unassigned user)", async () => {
      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [
          { ID: approver1.ID, status: "pending" },
          { ID: approver2.ID, status: "conditional" },
        ],
        currentApprover: approver1.ID,
        currentCtx: ctx,
      });

      // modify rule
      let ruleBody = _.cloneDeep(persistedRuleBody);
      ruleBody.evaluation.actions[0].approvers.splice(0, 1, {
        ID: DEFAULT_APPROVER_LOOKUP_KEY,
        fullName: "Default approver",
      });
      await Rules.update(ruleID, ruleBody, 204);

      const user = Users.getByID(chainRuleSpender.ID);
      // @ts-expect-error TS18048
      const { defaultApprover } = user;
      // @ts-expect-error TS18048
      user.defaultApprover = { ruleID: "xxx" };

      // update default approval rule for test spender
      ruleBody = _.cloneDeep(persistedDefaultApprovalRuleBody);
      ruleBody.evaluation.actions[0].approver = {
        ID: null,
      };
      await Rules.update(defaultApprovalRuleID, ruleBody, 204);

      expense = await evalAndValidateExpense({
        expense,
        status: "submitted",
        approvers: [{ ID: approver2.ID, status: "pending" }],
        currentApprover: approver2.ID,
        currentCtx: ctx,
      });

      // restore default approver for test spender
      // @ts-expect-error TS18048
      user.defaultApprover = defaultApprover;
      ruleBody = _.cloneDeep(persistedDefaultApprovalRuleBody);
      ruleBody.evaluation.actions[0].approver = {
        ID: defaultApprover.ID,
      };
      // @ts-expect-error TS18048
      user.defaultApprover = defaultApprover;
    });
  });
});
