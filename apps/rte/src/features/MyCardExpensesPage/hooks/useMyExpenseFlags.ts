import { useMemo } from "react";

import Colors from "@core/ui-legacy/themes/colors";

import { ExpenseStatuses } from "../../../utils/expense";
import type { Expense, Flag, OrgDwollaCustomerData } from "../types";

export type MyExpenseFlag = {
  background: string;
  color: string;
  title: string;
};

const useMyExpenseFlags = (expense: Expense, orgDwollaCustomerData?: OrgDwollaCustomerData) => {
  return useMemo(() => {
    const flags: MyExpenseFlag[] = [];

    const isReimbursable = expense.fields?.reimbursement?.isReimbursable;
    const reimbursementStatus = expense.fields?.reimbursement?.status;
    const isDirectReimbursementPolicy =
      orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable;

    if (expense.isOOP && isReimbursable !== false) {
      flags.push({
        title: "Reimbursable",
        color: Colors.white,
        background: Colors.midnight,
      });
    } else if (expense.isOOP && isReimbursable === false) {
      flags.push({
        title: "Non-Reimbursable",
        color: Colors.white,
        background: Colors.midnight,
      });
    }

    if (isDirectReimbursementPolicy && expense.isOOP && isReimbursable !== false) {
      const isUnpaid =
        expense.status === ExpenseStatuses.Unsubmitted ||
        expense.status === ExpenseStatuses.Submitted ||
        expense.status === ExpenseStatuses.ReadyToSubmit;

      if (isUnpaid) {
        flags.push({
          title: "Unpaid",
          color: Colors.white,
          background: Colors.monumental,
        });
      }

      if (expense.status === ExpenseStatuses.Rejected) {
        flags.push({
          title: "Denied payment",
          color: Colors.white,
          background: Colors.monumental,
        });
      }

      if (reimbursementStatus === "Pending Payment") {
        flags.push({
          title: "Pending payment",
          color: Colors.white,
          background: Colors.monumental,
        });
      }

      if (reimbursementStatus === "Paid - Direct") {
        flags.push({
          title: "Paid - direct",
          color: Colors.white,
          background: Colors.monumental,
        });
      }

      if (reimbursementStatus === "Payment Error") {
        flags.push({
          title: "Payment error",
          color: Colors.white,
          background: Colors.monumental,
        });
      }
    }

    if (expense.hasSplits) {
      flags.push({
        title: "Split",
        color: Colors.white,
        background: Colors.midnight,
      });
    }

    if (expense.isPersonal || expense.hasPersonalSplits) {
      flags.push({
        title: "Personal",
        color: Colors.midnight,
        background: Colors.center_yellow,
      });
    }
    if (
      expense?.flags?.filter((flag: Flag): boolean => flag.group.type === "policyViolation")?.length
    ) {
      flags.push({
        title: "Policy Violation",
        color: Colors.midnight,
        background: Colors.center_yellow,
      });
    }

    if (expense?.flags?.filter((flag: Flag): boolean => flag.group.type === "overdue")?.length) {
      flags.push({
        title: "Overdue",
        color: Colors.midnight,
        background: Colors.center_yellow,
      });
    }

    return flags;
  }, [expense, orgDwollaCustomerData]);
};

export default useMyExpenseFlags;
