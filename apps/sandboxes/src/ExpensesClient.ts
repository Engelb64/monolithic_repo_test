import type { IContext } from "@core/common";

import { ExpenseRequests } from "./ExpenseRequests";

export class ExpensesClient {
  static async deleteAll(orgID: string, ctx: IContext): Promise<void> {
    await ExpenseRequests.deleteAllExpenses(orgID, ctx).send();
  }
}
