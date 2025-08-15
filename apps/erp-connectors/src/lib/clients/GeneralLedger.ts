import assert from "assert";

export const GeneralLedger = {
  getAccountFromExpense(allAccounts, allExpenseTypes, expense) {
    assert(allAccounts, "Missing allAccounts.");
    assert(allExpenseTypes, "Missing allExpenseTypes.");
    assert(expense, "Missing expense.");

    const expenseType = allExpenseTypes?.find((et) => et.ID === expense.expenseTypeID);
    if (!expenseType) throw new Error(`Expense type ${expense.expenseTypeID} does not exist.`);

    //This is confusing. glCodeID is actually the ID of the Center GL account, and not the account number/code.
    //Naming the variables so they are true to the real world.
    const accountID = expenseType?.glCodeID;
    if (!accountID)
      throw new Error(
        `Expense type ${expenseType.ID} (${expenseType.name}) is not mapped to a general ledger account.`,
      );

    const account = allAccounts?.find((acc) => acc.ID === accountID);
    if (!account)
      throw new Error(
        `Expense type ${expenseType.ID} (${expenseType.name}) is mapped to a non-existent general ledger account.`,
      );

    //Adding the external ID to the GL account object so it looks like what the final entity will.
    if (!account.externalID) account.externalID = expenseType?.externalID;
    if (!account.externalID)
      throw new Error(
        `General ledger account ${account.ID} (${account.name}) is not mapped to an ERP account.`,
      );

    return {
      ID: account.ID,
      code: account.code,
      externalID: account.externalID,
      name: account.name,
    };
  },
};
