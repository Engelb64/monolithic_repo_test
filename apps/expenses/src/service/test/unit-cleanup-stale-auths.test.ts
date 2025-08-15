import moment from "moment";
import { describe, expect, it } from "vitest";

import { TransactionMessageType, type IExpense } from "@core/center-sdk";
import { ApiResponse, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import * as ExpensesV3 from "../Expenses";
import { MongoExpense } from "../MongoExpense";
import { RepositoryProvider } from "../repository/RepositoryProvider";
import { mockCtx as ctx, Expenses, ExpenseTypes, setup } from "./setup-unit-tests";

const createPreAuthExpense = (age: number, amount: number): IExpense => {
  const dateTime = moment(new Date()).add(-age, "days").toISOString();
  const expenseID = Utils.newID();
  const [expenseType] = ExpenseTypes.allExpenseTypes;
  if (!expenseType) {
    throw new Error("A required expense type was missing");
  }
  return {
    ID: expenseID,
    amount,
    approvals: [],
    costCenterID: Utils.newID(),
    currencyCode: "USD",
    dateTime,
    events: [],
    expenseTypeID: expenseType.ID,
    flags: [],
    hasSplits: false,
    isASplit: false,
    isMileage: false,
    isPersonal: false,
    isPendingSettle: "Y",
    isTransactionSettled: false,
    merchant: {
      categoryCode: "3000",
      name: "United Airlines",
      rawName: "United Airlines",
    },
    orgID: ctx.user.orgID,
    requiresAttention: false,
    splits: [],
    status: "pendingSettlement",
    transactionID: Utils.newID(),
    userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
    userFirstName: ctx.user.firstName,
    userLastName: ctx.user.lastName,
    userID: ctx.user.ID,
  };
};

describe("Expense reaper: cleanup stale auths", () => {
  setup();

  it("Stale auth should be deleted based on expected tolerances", async () => {
    Expect.exists(ctx.user.orgID, "ctx.user.orgID must have a value for this test");

    // 2 of these expenses should be deleted because they're over 8 days old and over $1.00
    const oldExpense1 = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: createPreAuthExpense(9, 10000),
    });
    Expect.exists(oldExpense1?.ID);
    const oldExpense2 = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: createPreAuthExpense(8, 10000),
    });
    Expect.exists(oldExpense2?.ID);
    const notSoOldExpense = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: createPreAuthExpense(7, 10000),
    });
    Expect.exists(notSoOldExpense?.ID);

    // This expense should not be deleted
    const retainedExpense = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: createPreAuthExpense(1, 99),
    });
    Expect.exists(retainedExpense?.ID);

    // This expense should be deleted
    const deletedExpense = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: createPreAuthExpense(2, 100),
    });
    Expect.exists(deletedExpense?.ID);

    // Verify the $1.00 expense was created
    let response = await Expenses.getByID(retainedExpense.ID, 200);
    expect(response.body.ID).to.equal(retainedExpense.ID);

    // Delete the old Authorized expenses
    const counts = await ExpensesV3.Expenses.removeStaleAuthorizedExpenses(
      [
        {
          daysOld: 2,
          amount: 100,
        },
        { daysOld: 8 },
      ],
      ctx,
    );

    // Verify the results
    expect(counts[0]).to.equal(1); // The 2 day, $1.00 rule should delete 1 expense
    expect(counts[1]).to.equal(2); // The 8 day rule should delete 2 expenses

    // The 1 day old $1.00 expense should not be deleted
    response = await Expenses.getByID(retainedExpense.ID, 200);
    expect(response.body.ID).to.equal(retainedExpense.ID);

    // The 2 day old $1.00 expense should be deleted
    response = await Expenses.getByID(deletedExpense.ID, 404);
    expect(response.body.errorMessage).to.equal(ApiResponse.notFound().body);

    // The 7 day old $100 expense should not be deleted
    response = await Expenses.getByID(notSoOldExpense.ID, 200);
    expect(response.body.ID).to.equal(notSoOldExpense.ID);

    // The older $100 expenses should be deleted
    response = await Expenses.getByID(oldExpense1.ID, 404);
    expect(response.body.errorMessage).to.equal(ApiResponse.notFound().body);
    response = await Expenses.getByID(oldExpense2.ID, 404);
    expect(response.body.errorMessage).to.equal(ApiResponse.notFound().body);

    // Verify the soft-deleted database records have the correct audit log entries
    const mongo = new MongoExpense(ctx);
    for (const expectDeletedExpense of [deletedExpense, oldExpense1, oldExpense2]) {
      const expense = await mongo.getById(expectDeletedExpense.ID, { includeDeleted: true });
      Expect.exists(expense?.ID);
      expect(expense.ID).to.equal(expectDeletedExpense.ID);

      const [event] = expense.events?.filter((e) => e.type == "delete") ?? [];
      Expect.exists(event);
      expect(event.values.note).to.equal("stale pendingSettlement");
    }
  });

  it("Settle of pendingSettlement expense should remove isPendingSettle property", async () => {
    Expect.exists(ctx.user.toggles);
    const expense: IExpense = createPreAuthExpense(2, 500);
    const { orgID, ID: expenseID } = expense;
    if (!orgID) {
      throw new Error("A required orgID was not defined");
    }
    expense.relatedTransactions = [
      {
        id: "ZZZZ",
        type: TransactionMessageType.auth,
        amount: 500,
      },
    ];

    const persistedExpense = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID,
      eventType: "create",
      data: expense,
    });

    Expect.exists(persistedExpense);
    expect(persistedExpense.isPendingSettle).to.equal("Y");

    const data = {
      ID: expenseID,
      postedDateTime: new Date().toISOString(),
      merchantName: persistedExpense.merchant.name,
      transactionInfo: {
        id: "ZZZZ",
        type: TransactionMessageType.settle,
        amount: 500,
      },
      merchant: persistedExpense.merchant,
    };

    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID,
      eventType: "settle",
      data,
      snapshot: persistedExpense,
    });

    const response = await Expenses.getByID(expenseID, 200);

    expect(response.body.isPendingSettle).to.equal(undefined);
  });
});
