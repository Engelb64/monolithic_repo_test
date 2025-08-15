import { Ellipsis } from "@core/ui-legacy";

import { GrayCell } from "./styles";
import type { ExpenseTypeColumnProps } from "./types";

const ExpenseTypeColumn = ({ expenseType }: ExpenseTypeColumnProps) => (
  <GrayCell>
    <Ellipsis {...{ lines: 1 }}>{expenseType || "Add expense type"}</Ellipsis>
  </GrayCell>
);

export default ExpenseTypeColumn;
