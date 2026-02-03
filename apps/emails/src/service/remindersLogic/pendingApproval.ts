import _ from "lodash";

import type { IContext } from "@core/common";

import { getExpenses, type GetExpensesParams } from "../helpers";

export const getUsersWithExpensesPendingApproval = async (
  orgID: string,
  ctx: IContext,
  searchBarFilter?: string,
) => {
  ctx.logger.verbose("Getting users with pending approvals");
  const userCounts = {};
  const expensesForApprovals = {};
  const params: GetExpensesParams = {
    status: "submitted",
    orgid: orgID,
  };
  if (searchBarFilter) {
    params.filter = searchBarFilter;
  }
  const expenses = await getExpenses(ctx, params);
  expenses.forEach((expense) => {
    const approvers = expense.approvers ?? [];
    const pendingApprover = approvers.find((approver) => approver.status === "pending");
    if (!expense.currentApprover && pendingApprover) {
      expense.currentApprover = {
        user: {
          // @ts-expect-error TS2339
          name: pendingApprover.userFullName,
          fullName: pendingApprover.userFullName,
          ID: pendingApprover.userID,
        },
      };
    }
    const approverID = expense.currentApprover?.user?.ID ?? null;
    if (
      !approverID ||
      expense.isPendingSettle ||
      approvers.some(({ status, userID }) => status === "approved" && userID === approverID)
    )
      return;
    if (userCounts[approverID]) {
      userCounts[approverID].count += 1;
    } else {
      userCounts[approverID] = { count: 1 };
    }
    // For logging
    if (expensesForApprovals[approverID]) {
      expensesForApprovals[approverID].push(expense.ID);
    } else {
      expensesForApprovals[approverID] = [expense.ID];
    }
  });

  for (const [userID, expensesArray] of Object.entries(expensesForApprovals)) {
    ctx.logger.verbose("User has these pending approvals", {
      expensesArray,
      userID,
    });
  }
  return userCounts;
};
