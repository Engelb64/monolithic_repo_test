import type { DateTime } from "luxon";

import type { IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";

export abstract class ExpenseRepository {
  setCtx(ctx: IContext) {
    this.ctx = ctx;
  }

  constructor(protected ctx: IContext) {}

  abstract getExpensesByTransactionID(
    ctx: IContext,
    orgID: string,
    transactionID: string,
  ): Promise<IExpense[]>;

  abstract getSpendAmountByDateRange({
    ctx,
    endDate,
    startDate,
    orgID,
  }: {
    ctx: IContext;
    endDate: DateTime;
    orgID: string;
    startDate: DateTime;
  }): Promise<{ amount: number; totalCount: number } | undefined>;
}
