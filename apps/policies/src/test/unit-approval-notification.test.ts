import _ from "lodash";
import { beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { overrideService } from "@core/cache-injector";
import {
  REVIEWED_STATUSES,
  UNSUBMITTED_STATUSES,
  type ExpenseStatusType,
  type IExpense,
} from "@core/center-sdk";
import { RoleCode, type IContext } from "@core/common";
import { Expect } from "@core/test-utils";

import { DEFAULT_APPROVER_LOOKUP_KEY } from "../engine/Actions";
import { RuleType } from "../rules";
import { SNSPublisher } from "../SNSPublisher";
import { ExpenseEventType } from "../Types";
import { Expenses, Users } from "./external-services";
import {
  approver1,
  approver2,
  approver3,
  chainRuleSpender,
  ctx,
  evalAndGetApproverIDInActionOn,
  evalAndGetExpense,
  evalAndValidateExpense,
  evaluateExpense,
  ExpensePolicies,
  financeManager,
  Rules,
  setContextUser,
  setup,
  spender,
} from "./setup-unit-tests";

// Keep track of this so we can call it from within the publisherStub mock implementation
// Can't find a better way to do this like we could with sinon's wrappedMethod property.
const origPublishApproverNotification = SNSPublisher.publishApproverNotification.bind(SNSPublisher);

const setupSNSPublisherStub = (
  expense: IExpense,
  approvers: { ID: string; fullName: string | undefined }[],
  currentCtx: IContext,
): MockInstance => {
  const publisherStub: MockInstance = vi.spyOn(SNSPublisher, "publishApproverNotification");
  for (const approver of approvers || []) {
    if (!approver.fullName) {
      throw new Error(`Bad test data: approver without fullName: ${JSON.stringify(approver)}`);
    }
    publisherStub.mockImplementationOnce(async () => {
      const testEvent = SNSPublisher.createSendNotificationToApproverEvent(expense, approver);
      // Call the original
      await origPublishApproverNotification(testEvent, currentCtx);
    });
  }
  return publisherStub;
};

const setupSNSServiceStub = (thisCtx: IContext): MockInstance => {
  Expect.exists(thisCtx.params?.SNS);
  return vi.spyOn(thisCtx.params.SNS.prototype, "publish").mockImplementation(() => {
    return {
      promise: () => Promise.resolve(),
    };
  });
};

const verifyNotificationEvent = ({
  publisher,
  sns,
  expense,
  approver,
  callCount = 1,
}: {
  approver: { ID: string; fullName?: string };
  expense: IExpense;
  publisher: MockInstance;
  sns: MockInstance;
  callCount?: number;
}) => {
  verifySNSPublisherCall({
    stub: publisher,
    expense,
    approver,
    callCount,
  });
  verifySNSCall({
    stub: sns,
    expense,
    approver,
    callCount,
  });
};

const verifySNSPublisherCall = ({
  stub: currStub,
  expense,
  approver,
  callCount,
}: {
  approver: { ID: string; fullName?: string };
  callCount: number;
  expense: IExpense;
  stub: MockInstance;
}) => {
  expect(currStub).toHaveBeenCalledTimes(callCount);

  const isFlaggedExpense = _.isArray(expense.flags) && !_.isEmpty(expense.flags);
  expect(currStub).toHaveBeenCalledWith(
    expect.objectContaining({
      // @fixme why does approver.fullName often show up as "undefined undefined"?
      approver: expect.objectContaining({ ID: approver.ID }),
      ID: expense.ID,
      amount: expense.amount,
      flagged: isFlaggedExpense,

      spender: expect.objectContaining({ ID: expense.userID, fullName: expense.userFullName }),
    }),
    expect.anything(), // ctx
  );
};

const verifySNSCall = ({
  stub: currStub,
  expense,
  approver,
  callCount,
}: {
  approver: { ID: string; fullName?: string };
  callCount: number;
  expense: IExpense;
  stub: MockInstance;
}) => {
  // expect(currStub.mock.calls).toHaveLength(callCount);
  expect(currStub).toHaveBeenCalledTimes(callCount);
  expect(currStub).toHaveBeenLastCalledWith(
    expect.objectContaining({ Message: expect.any(String) }),
  );

  // @ts-expect-error TS2339
  const [{ Message: message }] = currStub.mock.calls.at(-1) as { Message: string }[];
  const messageData: Record<string, any> = JSON.parse(message);
  expect(messageData).to.exist;
  // check general event details
  expect(messageData.entityType).to.equal("expense");
  expect(messageData.eventType).to.equal(ExpenseEventType.SendNotificationToApprover);
  expect(messageData.data).to.exist;
  // check approver
  expect(messageData.data?.approver).to.exist;
  expect(messageData.data?.approver?.ID).to.equal(approver.ID);
  // check expense ID
  expect(messageData.data?.ID).to.exist;
  expect(messageData.data?.ID).to.equal(expense.ID);
  // check amount
  expect(messageData.data?.amount).to.exist;
  expect(messageData.data?.amount).to.equal(expense.amount);
  // check flagged
  const isFlaggedExpense = _.isArray(expense.flags) && !_.isEmpty(expense.flags);
  expect(messageData.data?.flagged).to.exist;
  expect(messageData.data?.flagged).to.equal(isFlaggedExpense);
  // check spender
  expect(messageData.data?.spender).to.exist;
  expect(messageData.data?.spender).to.deep.equal({
    ID: expense.userID,
    fullName: expense.userFullName,
  });
};

describe("Approver notification tests", { sequential: false }, () => {
  describe("Approval rules from DynamoDB", () => {
    beforeAll(() => {
      overrideService(ctx.user.orgID, "users", () => Promise.resolve(Users.allUsers));
    });

    describe("Restricted expense statuses notification tests", { sequential: true }, () => {
      // @ts-expect-error TS2322
      let ruleID: string = null;
      // @ts-expect-error TS2322
      let expense: IExpense = null;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;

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
                ],
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);
        ruleID = newRuleResponse.body.ID;
        const resp1 = await Rules.getByID(ruleID, 200);
        persistedRuleBody = resp1.body;

        expect(persistedRuleBody.evaluation.actions[0].approvers[0].ID).to.equal(approver1.ID);
      });

      beforeEach(async () => {
        // if rule is already created
        if (ruleID && persistedRuleBody) {
          // restore rule
          await Rules.update(ruleID, persistedRuleBody, 204);
          // create new default expense for each test
          setContextUser(ctx, chainRuleSpender);
          expense = Expenses.create(ctx.user.orgID, ctx.user);
          // create new stub for SNSPublisher
          snsPublisherStub = vi.spyOn(SNSPublisher, "publishApproverNotification");
        }

        return () => {
          snsPublisherStub.mockRestore();
        };
      });

      it("Should not send notification if an expense is unsubmitted", async () => {
        for (const status of UNSUBMITTED_STATUSES) {
          expense = Expenses.create(ctx.user.orgID, ctx.user);
          expense.status = status as ExpenseStatusType;

          expense = await evalAndGetExpense(expense, ctx);
          expect(snsPublisherStub).not.toHaveBeenCalled();
        }
      });

      it("Should not send notification if an expense is unsubmitted and not settled", async () => {
        for (const status of UNSUBMITTED_STATUSES) {
          expense = Expenses.create(ctx.user.orgID, ctx.user);
          expense.status = status as ExpenseStatusType;
          expense.isTransactionSettled = false;

          expense = await evalAndGetExpense(expense, ctx);
          expect(snsPublisherStub).not.toHaveBeenCalled();
        }
      });

      it("Should not send notification if an expense is submitted but not settled", async () => {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
        expense.isTransactionSettled = false;

        expense = await evalAndGetExpense(expense, ctx);
        expect(snsPublisherStub).not.toHaveBeenCalled();
      });

      it("Should not send notification if an expense is new approved", async () => {
        for (const status of REVIEWED_STATUSES) {
          expense = Expenses.create(ctx.user.orgID, ctx.user);
          expense.status = status as ExpenseStatusType;
          expense.isTransactionSettled = true;

          expense = await evalAndGetExpense(expense, ctx);
          expect(snsPublisherStub).not.toHaveBeenCalled();
        }
      });
    });

    describe("Default Approver rule tests", { sequential: true }, () => {
      // @ts-expect-error TS2322
      let expense: IExpense = null;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;
      let snsServiceStub: MockInstance;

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
          type: RuleType.defaultApprovalRouting,
          description: "Simple default rule",
          evaluation: {
            if: "all",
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
                  firstName: approver3.firstName,
                  ID: approver3.ID,
                  lastName: approver3.lastName,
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
        persistedRuleBody = newRuleBody;
      });

      beforeEach(() => {
        setContextUser(ctx, spender);
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
        expense.isTransactionSettled = true;
        // create new stub for SNS service
        snsServiceStub = setupSNSServiceStub(ctx);

        return () => {
          snsPublisherStub.mockRestore();
          snsServiceStub.mockRestore();
        };
      });

      it("should send notification to default approver", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: approver3.ID, fullName: approver3.fullName }],
          ctx,
        );
        const currentApproverID = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApproverID).to.equal(persistedRuleBody.evaluation.actions[0].approver.ID);

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver3.ID,
            fullName: approver3.fullName,
          },
        });
      });
    });

    describe("Auto approve notification tests", { sequential: true }, () => {
      // @ts-expect-error TS2322
      let ruleID: string = null;
      // @ts-expect-error TS2322
      let expense: IExpense = null;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;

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
        ruleID = newRuleResponse.body.ID;
        const resp1 = await Rules.getByID(ruleID, 200);
        persistedRuleBody = resp1.body;

        expect(persistedRuleBody.evaluation.actions.length).to.equal(1);
        expect(persistedRuleBody.evaluation.conditions.length).to.equal(1);
        expect(persistedRuleBody.evaluation.actions[0].operator).to.equal("autoApprove");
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
          expense.isTransactionSettled = true;
          // create new stub for SNSPublisher
          snsPublisherStub = vi.spyOn(SNSPublisher, "publishApproverNotification");
        }

        return () => {
          snsPublisherStub.mockRestore();
        };
      });

      it("Should not send notification if an expense is auto approved", async () => {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
        expense.isTransactionSettled = true;

        await evaluateExpense(expense, ctx);

        expect(snsPublisherStub).not.toHaveBeenCalled();
      });
    });

    describe("Custom approval notification tests", { sequential: true }, () => {
      // @ts-expect-error TS2322
      let ruleID: string = null;
      // @ts-expect-error TS2322
      let expense: IExpense = null;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;
      let snsServiceStub: MockInstance;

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
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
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
                  firstName: financeManager.firstName,
                  ID: financeManager.ID,
                  lastName: financeManager.lastName,
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);
        ruleID = newRuleResponse.body.ID;
        const { body } = await Rules.getByID(ruleID, 200);

        expect(body.evaluation.actions[0].approver.ID).to.equal(financeManager.ID);

        persistedRuleBody = body;
      });

      beforeEach(async () => {
        // if rule is already created
        if (ruleID && persistedRuleBody) {
          // restore rule
          await Rules.update(ruleID, persistedRuleBody, 204);
          // create new default expense for each test
          setContextUser(ctx, spender);
          expense = Expenses.create(ctx.user.orgID, ctx.user);
          expense.status = "submitted";
          expense.isTransactionSettled = true;
          // create new stub for SNS service
          snsServiceStub = setupSNSServiceStub(ctx);
        }

        return () => {
          snsPublisherStub.mockRestore();
          snsServiceStub.mockRestore();
        };
      });

      it("Should send notification for approver which is pending status only", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: financeManager.ID, fullName: financeManager.fullName }],
          ctx,
        );

        const currentApprover = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApprover).to.equal(financeManager.ID);

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: financeManager.ID,
            fullName: financeManager.fullName,
          },
        });
      });
    });

    describe("Flagged expense notification tests", { sequential: true }, () => {
      // @ts-expect-error TS2322
      let ruleID: string = null;
      // @ts-expect-error TS2322
      let expense: IExpense = null;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;
      let snsServiceStub: MockInstance;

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
          description: "Simple custom rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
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
                  firstName: financeManager.firstName,
                  ID: financeManager.ID,
                  lastName: financeManager.lastName,
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        };

        const newRuleResponse = await Rules.create(ruleBody, 200);
        ruleID = newRuleResponse.body.ID;
        const { body } = await Rules.getByID(ruleID, 200);

        expect(body.evaluation.actions[0].approver.ID).to.equal(financeManager.ID);

        persistedRuleBody = body;
      });

      beforeEach(async () => {
        // if rule is already created
        if (ruleID && persistedRuleBody) {
          // restore rule
          await Rules.update(ruleID, persistedRuleBody, 204);
          // create new default expense for each test
          setContextUser(ctx, spender);
          // create new stub for SNS service
          snsServiceStub = setupSNSServiceStub(ctx);
        }

        return () => {
          snsPublisherStub.mockRestore();
          snsServiceStub.mockRestore();
        };
      });

      it("Should send notification for approver with a flagged expense", async () => {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
        expense.isTransactionSettled = true;

        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: financeManager.ID, fullName: financeManager.fullName }],
          ctx,
        );

        const currentApprover = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApprover).to.equal(financeManager.ID);

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: financeManager.ID,
            fullName: financeManager.fullName,
          },
        });
      });

      it("Should send notification for approver with a new expense", async () => {
        expense = Expenses.create(ctx.user.orgID, ctx.user);
        expense.status = "submitted";
        expense.isTransactionSettled = true;

        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: financeManager.ID, fullName: financeManager.fullName }],
          ctx,
        );

        const currentApprover = await evalAndGetApproverIDInActionOn(expense, ctx);
        expect(currentApprover).to.equal(financeManager.ID);

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: financeManager.ID,
            fullName: financeManager.fullName,
          },
        });
      });
    });

    describe("Approval chain notification tests", { sequential: true }, () => {
      let ruleID: string;
      let defaultApprovalRuleID: string;
      let expense: IExpense;
      let persistedRuleBody: any;
      let snsPublisherStub: MockInstance;
      let snsServiceStub: MockInstance;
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
                  firstName: chainRuleSpender.defaultApprover.name,
                  lastName: chainRuleSpender.defaultApprover.name,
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

        expect(persistedDefaultApprovalRuleBody.evaluation.actions[0].approver.ID).to.equal(
          chainRuleSpender.defaultApprover.ID,
        );
        expect(persistedRuleBody.evaluation.actions[0].approvers[0].ID).to.equal(approver1.ID);
        expect(persistedRuleBody.evaluation.actions[0].approvers[1].ID).to.equal(approver2.ID);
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
          expense.isTransactionSettled = true;
          // create new stub for SNS service
          snsServiceStub = setupSNSServiceStub(ctx);
        }

        return () => {
          snsPublisherStub.mockRestore();
          snsServiceStub.mockRestore();
        };
      });

      it("Should send notification for approver which is pending status only", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            { ID: approver1.ID, fullName: approver1.fullName },
            { ID: approver2.ID, fullName: approver2.fullName },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver2.ID, fullName: approver2.fullName },
          callCount: 2,
        });

        // @ts-expect-error TS18048
        approver = expense.approvers.find((a) => a.status == "pending");
        // @ts-expect-error TS18048
        approver.status = "approved";

        snsPublisherStub.mockReset();
        snsServiceStub.mockReset();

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

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      it("Submitted expense should send notification for each pending approver in approval chain", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            { ID: approver1.ID, fullName: approver1.fullName },
            { ID: approver2.ID, fullName: approver2.fullName },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver2.ID, fullName: approver2.fullName },
          callCount: 2,
        });

        // @ts-expect-error TS18048
        approver = expense.approvers.find((a) => a.status == "pending");
        // @ts-expect-error TS18048
        approver.status = "approved";

        snsPublisherStub.mockReset();
        snsServiceStub.mockReset();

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

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      it("Should not send notification to next approver if current approver does a reject", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: approver1.ID, fullName: approver1.fullName }],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
        });

        // @ts-expect-error TS18048
        const approver = expense.approvers.find((a) => a.status == "pending");
        // @ts-expect-error TS18048
        approver.status = "rejected";

        snsPublisherStub.mockReset();
        snsServiceStub.mockReset();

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

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      it("Should send notification if the approval chain is modified (already approved approver replaced)", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            { ID: approver1.ID, fullName: approver1.fullName },
            { ID: approver2.ID, fullName: approver2.fullName },
            { ID: approver3.ID, fullName: approver3.fullName },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver2.ID, fullName: approver2.fullName },
          callCount: 2,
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver3.ID, fullName: approver3.fullName },
          callCount: 3,
        });
      });

      it("Should send notification if the approval chain is modified (one of approvers removed)", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            { ID: approver1.ID, fullName: approver1.fullName },
            { ID: approver2.ID, fullName: approver2.fullName },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver2.ID, fullName: approver2.fullName },
          callCount: 2,
        });
      });

      it("Should send notification if the approval chain is modified (approval order changed)", async () => {
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            { ID: approver1.ID, fullName: approver1.fullName },
            { ID: approver2.ID, fullName: approver2.fullName },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver1.ID,
            fullName: approver1.fullName,
          },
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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: { ID: approver2.ID, fullName: approver2.fullName },
          callCount: 2,
        });
      });

      it("Should not send notification if approver has no an approver role", async () => {
        const user = Users.getByID(approver1.ID);
        Expect.exists(user);
        // Take away approver role from 1st approver
        user.roles = [RoleCode.SP];

        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: approver2.ID, fullName: approver2.fullName }],
          ctx,
        );

        expense = await evalAndGetExpense(expense, ctx);

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver2.ID,
            fullName: approver2.fullName,
          },
        });

        // restore approver role for the 1st approver
        user.roles = [RoleCode.SP, RoleCode.EA];

        snsPublisherStub.mockReset();
        snsServiceStub.mockReset();

        // run again with roles restored
        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approver2.ID, status: "pending" }],
          currentApprover: approver2.ID,
          currentCtx: ctx,
        });

        // should not send notification to the 1st approver, it is already skipped
        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      it("Should not send notification if approver is disabled", async () => {
        const user = Users.getByID(approver1.ID);
        // @ts-expect-error TS18048
        user.archived = true;

        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: approver2.ID, fullName: approver2.fullName }],
          ctx,
        );

        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approver2.ID, status: "pending" }],
          currentApprover: approver2.ID,
          currentCtx: ctx,
        });

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver2.ID,
            fullName: approver2.fullName,
          },
        });

        // @ts-expect-error TS18048
        user.archived = false;

        snsPublisherStub.mockReset();
        snsServiceStub.mockReset();

        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approver2.ID, status: "pending" }],
          currentApprover: approver2.ID,
          currentCtx: ctx,
        });

        // should not send notification to the 1st approver, it is already skipped
        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      it("Shound not send notification to FM if all approvers in chain are disabled", async () => {
        const user1 = Users.getByID(approver1.ID);
        const user2 = Users.getByID(approver2.ID);
        // disable all users in approval chain
        // @ts-expect-error TS18048
        user1.archived = true;
        // @ts-expect-error TS18048
        user2.archived = true;

        snsPublisherStub = setupSNSPublisherStub(expense, [], ctx);

        expense = await evalAndGetExpense(expense, ctx);

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();

        // @ts-expect-error TS18048
        user1.archived = false;
        // @ts-expect-error TS18048
        user2.archived = false;
      });

      it("Shound not send notification to FM if there are no approvers and no default approver", async () => {
        const user1 = Users.getByID(approver1.ID);
        const user2 = Users.getByID(approver2.ID);
        // @ts-expect-error TS18048
        user1.roles = [RoleCode.SP];
        // @ts-expect-error TS18048
        user2.roles = [RoleCode.SP];

        snsPublisherStub = setupSNSPublisherStub(expense, [], ctx);

        expense = await evalAndGetExpense(expense, ctx);

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();

        // @ts-expect-error TS18048
        user1.roles = [RoleCode.SP, RoleCode.EA];
        // @ts-expect-error TS18048
        user2.roles = [RoleCode.SP, RoleCode.EA];

        // run again with roles restored
        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [],
          currentApprover: "",
          currentCtx: ctx,
        });

        expect(snsPublisherStub).not.toHaveBeenCalled();
        expect(snsServiceStub).not.toHaveBeenCalled();
      });

      // fixme broken
      it("should lookup default approver and sent notification", async () => {
        // modify rule
        const ruleBody = _.cloneDeep(persistedRuleBody);
        ruleBody.evaluation.actions[0].approvers.splice(0, 1, {
          ID: DEFAULT_APPROVER_LOOKUP_KEY,
          fullName: "Default approver",
        });
        await Rules.update(ruleID, ruleBody, 204);

        Expect.exists(chainRuleSpender.defaultApprover?.ID);
        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [
            {
              ID: chainRuleSpender.defaultApprover.ID,
              fullName: chainRuleSpender.defaultApprover.name!,
            },
          ],
          ctx,
        );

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

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: chainRuleSpender.defaultApprover.ID,
            fullName: chainRuleSpender.defaultApprover.name!,
          },
        });
      });

      it("should skip default approver as approver action if none exists", async () => {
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

        snsPublisherStub = setupSNSPublisherStub(
          expense,
          [{ ID: approver2.ID, fullName: approver2.fullName }],
          ctx,
        );

        expense = await evalAndValidateExpense({
          expense,
          status: "submitted",
          approvers: [{ ID: approver2.ID, status: "pending" }],
          currentApprover: approver2.ID,
          currentCtx: ctx,
        });

        verifyNotificationEvent({
          publisher: snsPublisherStub,
          sns: snsServiceStub,
          expense,
          approver: {
            ID: approver2.ID,
            fullName: approver2.fullName,
          },
        });

        // restore default approver for test spender
        // @ts-expect-error TS18048
        user.defaultApprover = defaultApprover;
      });
    });
  });
});
