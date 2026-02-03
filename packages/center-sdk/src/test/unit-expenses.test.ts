import { describe, expect, it } from "vitest";

import { getCtx, Utils, type IContext } from "@core/common";

import type { IExpenseSummary } from "../acxscraper";
import { Expenses } from "../expenses";

// adding cid-fake-data would make a circular dependency, so generate a UUID the old way
const ctx: IContext = getCtx({ orgID: Utils.newID() } as any, undefined, undefined, undefined);

describe("Expenses", () => {
  describe("filterExpensesByTransactions", () => {
    it("should not fail with empty webhook transactions", () => {
      // adding cid-fake-data would make a circular dependency, so generate a fake expense by hand
      const fakeExpense: IExpenseSummary = {
        controlNumber: 0,
        last4: "",
        cardToken: "",
        idMatchNumber: "",
        internalTransactionNumber: "",
        type: "Credit", // all cards are credit now
        product: [] as any,
        level2Data: {} as any,
        approvalCode: 1234,
        transactionDateTime: "",
        postedDateTime: "",
      };
      const empty = Expenses.filterExpensesByTransactions(ctx, {
        summary: fakeExpense,
        expenses: [],
        webhooks: [],
      });
      expect(empty, "empty input should be empty output").to.have.lengthOf(0);
    });
  });
});
