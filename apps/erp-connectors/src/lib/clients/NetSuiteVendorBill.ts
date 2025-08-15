import assert from "assert";

export type VendorBillExpenseLine = {
  accountID: string;
  amount: number;
  classID: string;
  memo: string;
  customFields?: Record<string, string>;
  customerID?: string;
  departmentID?: string;
  description?: string;
  locationID?: string;
};

type NetSuiteVendorBillConstructorInput = {
  accountID: string;
  externalID: string;
  transactionDate: Date;
  vendorID: string;
  customFormID?: string;
};

type AddExpenseInput = {
  accountID: string;
  amount: number;
  memo: string;
  classID?: string;
  customFields?: Record<string, string>;
  locationID?: string;
};

export class NetSuiteVendorBill {
  // @ts-expect-error TS2564
  accountID: string;
  // @ts-expect-error TS2564
  classID: string;
  creditAccountID: string;
  customFormID: string;
  expenses: VendorBillExpenseLine[];
  externalID: string;
  // @ts-expect-error TS2564
  ID: string;
  // @ts-expect-error TS2564
  locationID: string;
  // @ts-expect-error TS2564
  memo: string;
  // @ts-expect-error TS2564
  subsidiaryID: string;
  transactionDate: string;
  vendorID: string;

  constructor({
    externalID,
    transactionDate,
    vendorID,
    accountID,
    customFormID,
  }: NetSuiteVendorBillConstructorInput) {
    assert(externalID, "Missing externalID.");
    assert(transactionDate, "Missing transactionDate.");
    assert(vendorID, "Missing vendorID.");

    this.creditAccountID = accountID;
    // @ts-expect-error TS2322
    this.customFormID = customFormID;
    this.expenses = [];
    this.externalID = externalID;
    this.transactionDate = transactionDate.toISOString();
    this.vendorID = vendorID;
  }

  addExpense({
    amount,
    accountID,
    memo,
    classID,
    locationID,
    customFields,
  }: AddExpenseInput): VendorBillExpenseLine {
    const expense: VendorBillExpenseLine = {
      amount,
      accountID,
      // @ts-expect-error TS2322
      classID,
      customerID: undefined,
      customFields,
      departmentID: undefined,
      locationID,
      memo,
    };
    this.expenses.push(expense);

    return expense;
  }
}
