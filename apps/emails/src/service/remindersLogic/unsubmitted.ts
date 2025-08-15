import { getExpenses, type GetExpensesParams } from "../helpers";

export const getUsersWithUnsubmittedExpenses = async (orgID, ctx, searchBarFilter) => {
  const userCounts = {};
  const params: GetExpensesParams = {
    status: "unsubmitted,readyToSubmit",
    orgid: orgID,
  };
  if (searchBarFilter) {
    params.filter = searchBarFilter;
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
