import type { IExpense } from "../expenses/IExpense";

/**
 * Variant of IExpense that ensures erpconnectors ChangeList does not try to interact with
 * fields removed by removeIgnoredForExportExpenseFields
 */
export type IExpenseForExport = Omit<
  IExpense,
  "events" | "relatedTransactions" | "comments" | "fields" | "splits" | "parent"
> & {
  splits: IExpenseForExport[];
};

/**
 * Remove fields that will be ignored during ERP export. This is done mostly to reduce
 * the size of the API response so larger batches can be requested and avoid 1-2s
 * additional API Gateway overhead per paginated request.
 *
 * Verify properties here line up with those used in erpconnectors#ChangeList.build()
 * to build IChangeData types.
 */
export function removeIgnoredForExportExpenseFields(expenses: IExpense[]): IExpenseForExport[] {
  const stripUnwantedProps = (expense: IExpense) => {
    delete expense.events;
    delete expense.relatedTransactions;
    delete expense.comments;
    delete expense.fields;
    delete expense.transactionData;
    delete expense.parent;
    // The following aren't supposed to be on IExpense but occasionally exist in the database
    delete (expense as { form?: unknown }).form;
    return expense;
  };

  for (const expense of expenses) {
    stripUnwantedProps(expense);
    for (const split of expense.splits) {
      stripUnwantedProps(split);
    }
  }
  return expenses as IExpenseForExport[];
}
