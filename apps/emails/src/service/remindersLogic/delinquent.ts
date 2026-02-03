import type { IContext } from "@core/common";

import { getExpenses, type GetExpensesParams } from "../helpers";

export type UserCounts = Record<string, { count: number }>;

export const getUsersWithDelinquentExpenses = async (
  orgID: string,
  ctx: IContext,
  searchBarFilter?: string,
): Promise<UserCounts> => {
  const params: GetExpensesParams = {
    orgid: orgID,
    status: "unsubmitted,readyToSubmit",
    filter: "flags.type[eq]:delinquentSubmission",
  };
  if (searchBarFilter) {
    params.filter += `;${searchBarFilter}`;
  }
  const expenses = await getExpenses(ctx, params);

  const userCounts: UserCounts = {};
  for (const expense of expenses) {
    const { userID } = expense;
    if (userCounts[userID]) {
      userCounts[userID]!.count += 1;
    } else {
      userCounts[userID] = { count: 1 };
    }
  }
  return userCounts;
};
