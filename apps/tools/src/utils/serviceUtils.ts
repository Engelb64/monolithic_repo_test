import type { IExpense, IOrganization } from "@core/center-sdk";
import { Utils } from "@core/common";

import { Invoker } from "./Invoker";

export async function getOrgByAccountCode(
  accountCode: string,
  env = "dev",
): Promise<IOrganization> {
  const invoker = new Invoker("organizations", "stable", env);
  const query = {
    accountcode: accountCode,
  };

  const result: any = await Utils.retry(
    async () => invoker.send("GET", "/v3.0", { query }),
    () => true,
    3,
  );

  return result.items[0];
}

export async function getExpensesByTransactionID({
  orgID,
  transactionID,
  env = "dev",
  expenses = [],
  offset = null,
}: {
  env: string;
  orgID: string;
  transactionID: string;
  expenses?: IExpense[];
  offset?: string | null;
}): Promise<IExpense[]> {
  let expensesByTransID = expenses;
  const invoker = new Invoker("expenses", "stable", env);
  const query: { limit: number; orgid: string; transactionid: string; offset?: string | null } = {
    orgid: orgID,
    transactionid: transactionID,
    limit: 1000,
  };

  if (offset) {
    query.offset = offset;
  }

  const result: any = await Utils.retry(
    async () => invoker.send("GET", "/v3.0", { query }),
    () => true,
    3,
  );

  if (result.items?.length) {
    expensesByTransID = [...expensesByTransID, ...result.items];
  }

  if (result.pagination?.offset) {
    return getExpensesByTransactionID({
      orgID,
      transactionID,
      env,
      expenses: expensesByTransID,
      offset: result.pagination.offset,
    });
  }

  return expensesByTransID;
}
