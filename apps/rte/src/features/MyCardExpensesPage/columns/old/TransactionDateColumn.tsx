import { Date } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../../../utils/expense";
import { GrayCell } from "./styles";
import type { ColumnProps } from "./types";

const TransactionDateColumn = ({ expense }: ColumnProps) => {
  if (expense.status === ExpenseStatuses.PendingSettlement || !expense.isTransactionSettled) {
    return (
      <GrayCell>
        <Date {...{ date: expense.dateTime, mode: "horizontal" }} />
      </GrayCell>
    );
  }

  return <Date {...{ date: expense.dateTime, mode: "horizontal" }} />;
};

export default TransactionDateColumn;
