import { FormattedNumber } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../../utils/expense";
import useMyExpenseStatusTagData from "../hooks/useMyExpenseStatusTagData";
import { AmountColumnContainer, ExpenseStatusTag, GrayCell } from "./styles";
import type { ColumnProps } from "./types";

const Amount = ({ expense }: ColumnProps) => {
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

const AmountColumn = ({ expense }: ColumnProps) => {
  const statusTagData = useMyExpenseStatusTagData(expense);

  return (
    <AmountColumnContainer>
      <Amount {...{ expense }} />
      <ExpenseStatusTag {...{ color: statusTagData.color }}>{statusTagData.text}</ExpenseStatusTag>
    </AmountColumnContainer>
  );
};

export default AmountColumn;
