import { getExpenses, type GetExpensesParams } from "../helpers";

export const getUsersWithDelinquentExpenses = async (orgID, ctx, searchBarFilter) => {
  const userCounts = {};
  const params: GetExpensesParams = {
    orgid: orgID,
    status: "unsubmitted,readyToSubmit",
    filter: "flags.type[eq]:delinquentSubmission",
  };
  if (searchBarFilter) {
    params.filter += `;${searchBarFilter}`;
  }
  const expenses = await getExpenses(ctx, params);
  expenses.forEach((expense) => {
    const { userID } = expense;
    if (userCounts[userID]) {
      userCounts[userID].count += 1;
    } else {
      userCounts[userID] = { count: 1 };
    }
  });
  return userCounts;
};
