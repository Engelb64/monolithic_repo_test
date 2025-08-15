import { FormattedNumber } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../../../utils/expense";
import { GrayCell } from "./styles";
import type { ColumnProps } from "./types";

const AmountColumn = ({ expense }: ColumnProps) => {
  if (
    expense.status === ExpenseStatuses.PendingSettlement ||
    (expense.isOOP && expense.amount === 0) ||
    !expense.isTransactionSettled
  ) {
    return (
      <GrayCell>
        <FormattedNumber {...{ value: expense.amount, currencyCode: expense.currencyCode }} />
      </GrayCell>
    );
  }

  return <FormattedNumber {...{ value: expense.amount, currencyCode: expense.currencyCode }} />;
};

export default AmountColumn;
