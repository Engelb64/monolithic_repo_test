import _ from "lodash";
import moment from "moment";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";

import { ExpensesProjector } from "../ExpensesProjector";
import { Snapshots } from "../Snapshots";
import { mockCtx as ctx, rawEvents, setup } from "./setup-unit-tests";

describe("Mega-expense scenario (large item)", function () {
  setup();

  it("should trim audit log", async () => {
    // borrowed from projection test
    const preAuthEvent = rawEvents[0]!;
    const settleEvent = rawEvents[1]!;
    let expenses: IExpense[] = await ExpensesProjector.project(null, [preAuthEvent], ctx);
    //expect(expenses.length).to.equal(1);
    //let expense = expenses[0];
    //expect(expense.merchant.name == "UBR* PENDING.UBER.COM    SAN FRANCISCOCA").to.be.true;

    // apply the settle
    expenses = await ExpensesProjector.project(expenses, [settleEvent], ctx);
    const expense = expenses[0]!;

    let expenseWithShortAuditLog: Partial<IExpense> = _.cloneDeep(expense);
    // @ts-expect-error TS18048
    if (expenseWithShortAuditLog.events.length && expenseWithShortAuditLog.events.length > 5) {
      expenseWithShortAuditLog.events = _.drop(
        expenseWithShortAuditLog.events,
        // @ts-expect-error TS18048
        expenseWithShortAuditLog.events.length - 5,
      );
    }

    const expenseWithLongAuditLog: IExpense = _.cloneDeep(expense);
    const auditLogEntry = {
      type: "update",
      timeStamp: new Date().toISOString(),
      values: {},
    };

    expenseWithLongAuditLog.events = [
      ...(expenseWithLongAuditLog.events ?? []),
      ..._.times(100, () => {
        const copy = _.clone(auditLogEntry);
        copy.timeStamp = moment.utc().toISOString(); // ensure these are removed in the correct order
        return copy;
      }),
    ];

    expect(expenseWithLongAuditLog.events.length > 25).to.be.true;
    // keep last one to ensure it's in the set
    const lastEvent = _.clone(expenseWithLongAuditLog.events.at(-1));

    // trim
    Snapshots.trimExpenseAuditLog(expenseWithLongAuditLog, ctx);
    expect(expenseWithLongAuditLog.events.length < 26).to.be.true;
    // @ts-expect-error TS2532
    expect(expenseWithLongAuditLog.events[24].timeStamp).to.equal(lastEvent.timeStamp);

    const trimNotNeeded = _.clone(expenseWithShortAuditLog);
    expenseWithShortAuditLog = Snapshots.trimExpenseAuditLog(expenseWithShortAuditLog, ctx);
    // @ts-expect-error TS18048
    expect(expenseWithShortAuditLog.events.length).to.equal(trimNotNeeded.events.length);
  });
});
