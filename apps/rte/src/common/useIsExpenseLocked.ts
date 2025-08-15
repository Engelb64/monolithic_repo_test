import { useContext } from "react";

import { ExpenseLockContext } from "./ExpenseLockProvider";

export type ExpenseRecord = {
  ID: string;
  lockInfo?: {
    isLocked: boolean;
    originatorId?: string;
  };
};

// Checks if an expense has been locked in memory via a pusher update or if an expense has been
// returned from a query in a locked state
export const useIsExpenseLocked = (record?: ExpenseRecord) => {
  const { lockedExpenseMap } = useContext(ExpenseLockContext);
  if (!record) return { isLocked: false, originatorId: null };
  const isExpenseLocked = record.lockInfo?.isLocked;
  const { isLocked: isLockedLocally, originatorId } = lockedExpenseMap?.get(record.ID) || {};

  return { isLocked: isLockedLocally ?? isExpenseLocked, originatorId };
};
