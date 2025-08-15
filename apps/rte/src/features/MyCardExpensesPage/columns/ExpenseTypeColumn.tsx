import { ExpenseStatuses } from "../../../utils/expense";
import { EllipsisStyled } from "./styles";
import type { ColumnProps } from "./types";

const ExpenseTypeColumn = ({ expense }: ColumnProps) => (
  <EllipsisStyled
    {...{
      lines: 1,
      isDim: !expense.expenseType?.name || expense.status === ExpenseStatuses.PendingSettlement,
    }}
  >
    {expense.expenseType?.name ?? "Add expense type"}
  </EllipsisStyled>
);

export default ExpenseTypeColumn;
