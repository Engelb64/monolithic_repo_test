import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import { RepositoryProvider } from "../repository/RepositoryProvider";
import {
  mockCtx as ctx,
  EventBus,
  Expenses,
  Receipts,
  setup,
  setupLegacyPolicies,
  testET,
  testLog,
  testUsers,
  viewExpense,
} from "./setup-unit-tests";

describe("Expense Approval Scenarios", function () {
  setup(setupLegacyPolicies); // Approval rules are defined in legacy policies

  it("FM or approver should not be able to route an expense to an approver when it hasn't settled", async function () {
    ctx.user = testUsers.spender;

    testLog("Receive an authorization...");
    const amountInPennies = 950;
    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-10-31T12:00:00",
      mcc: "5411",
      amount: amountInPennies,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    const response = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    const expense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);
    expect(expense.amount).to.equal(amountInPennies);
    expect(expense.status).to.equal("pendingSettlement");

    testLog("As a finance manager, try to assign the expense to Approver One for approval.");
    ctx.user = testUsers.financeManager;
    await Expenses.setApprover({
      expenseID: expense.ID,
      user: testUsers.approver1,
      expectedStatusCode: 400,
    });
  });

  it("FM or approver should be able to route the expense to another approver", async function () {
    ctx.user = testUsers.spender;

    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Quick E-Mart Gas",
      purpose: "Gas",
      isTransactionSettled: true,
    };
    let response: any = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    const expense = response.body;

    testLog("Make sure the approver can't see the expense, since it hasn't been assigned yet.");
    response = await viewExpense(testUsers.approver1, expenseID, ctx);
    expect(response).to.be.false;

    testLog("As a finance manager, assign the expense to Approver One for approval.");
    ctx.user = testUsers.financeManager;

    expense.orgID = ctx.user.orgID;
    const updates: Partial<IExpense> = {
      ID: expenseID,
      approvers: [
        {
          userID: testUsers.approver1.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
      currentApprover: {
        user: {
          name: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });
    await EventBus.receiveEvent(expenseID);
    testLog("Make sure the approver can see the expense.");
    response = await viewExpense(testUsers.approver1, expenseID, ctx);
    expect(response).to.be.true;

    await Expenses.sendBackExpense(expenseID, 204);
  });

  it("when a policy is configured correctly, an expense should be auto approved", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    const request = { purpose: "Car wash before driving customer around." };
    await Expenses.update(expense.ID, request, 200);
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    await Expenses.submit(expense.ID, 200);

    response = await Expenses.getByID(expense.ID, 200, "approved");
    expect(response.body.requiresAttention).to.be.false;
  });
});
