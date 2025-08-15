import type { MyExpenseFlag } from "../../hooks/useMyExpenseFlags";
import type { Expense, OrgDwollaCustomerData } from "../../types";

export type ColumnProps = {
  expense: Expense;
};

export type MerchantColumnProps = ColumnProps & {
  orgDwollaCustomerData?: OrgDwollaCustomerData;
};

export type OverlineProps = ColumnProps & {
  expense: Expense;
  flags: MyExpenseFlag[];
};

export type ExpenseTypeColumnProps = {
  expenseType?: string;
};
