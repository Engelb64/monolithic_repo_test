import { useMemo } from "react";
import moment from "moment-timezone";

import Colors from "@core/ui-legacy/themes/colors";

import { autoSendBackCheck, ExpenseStatuses } from "../../../utils/expense";
import type { Expense } from "../types";

type MyExpenseStatusTagData = {
  color: string;
  text: string;
};

const useMyExpenseStatusTagData = (expense: Expense): MyExpenseStatusTagData =>
  useMemo(() => {
    if (autoSendBackCheck(expense.sentBack?.type, expense.status)) {
      return {
        text: "Sent Back",
        color: Colors.danger_red,
      };
    }

    if (
      expense.status === ExpenseStatuses.Unsubmitted ||
      expense.status === ExpenseStatuses.ReadyToSubmit
    ) {
      return {
        text: "Unsubmitted",
        color: Colors.dark_gray,
      };
    }

    if (expense.status === ExpenseStatuses.Approved) {
      const approvalDate = moment(expense.approvedDateTime).format("MM/DD/YYYY");

      return {
        text: `Approved on ${approvalDate}`,
        color: Colors.success_green,
      };
    }

    if (expense.status === ExpenseStatuses.Rejected) {
      const rejectionDate = moment(expense.rejectedDateTime).format("MM/DD/YYYY");

      return {
        text: `Denied on ${rejectionDate}`,
        color: Colors.danger_red,
      };
    }

    if (expense.status === ExpenseStatuses.PendingSettlement) {
      return {
        text: "Pending Transaction",
        color: Colors.dark_gray,
      };
    }

    if (expense.status === ExpenseStatuses.Submitted) {
      return {
        text: "Pending Approval",
        color: Colors.dark_gray,
      };
    }

    if (expense.status === ExpenseStatuses.ReadyToPost) {
      return {
        text: "Archived",
        color: Colors.dark_gray,
      };
    }

    return {
      text: "Unknown",
      color: Colors.danger_red,
    };
  }, [expense]);

export default useMyExpenseStatusTagData;
