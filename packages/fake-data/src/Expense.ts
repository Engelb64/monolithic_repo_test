import { ALL_EXPENSE_STATUSES, type ExpenseStatusType, type IExpense } from "@core/center-sdk";

import type { CIDFaker } from ".";

export class Expenses {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public expenseStatusType = (): ExpenseStatusType => {
    return this.fake.helpers.arrayElement(ALL_EXPENSE_STATUSES);
  };

  /**
   * This method is good enough for very basic tests but still needs a lot of work to support
   * different kinds of expenses in different states (approved, credits, splits, etc).
   */
  public expense = (): IExpense => {
    const dates = [
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 2 })),
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 2 })),
    ].sort();

    const merchantName = this.fake.company.name();
    const state = this.fake.location.state({ abbreviated: true });
    const city = this.fake.location.city();
    return {
      ID: this.fake.cid.ID(),
      amount: this.fake.number.int({ min: 100, max: 10000 }),
      approvals: [],
      card: {
        type: "credit", // All cards should now be credit
        referenceID: this.fake.helpers.replaceSymbols("###?##?#?#").toUpperCase(),
        last4: this.fake.finance.creditCardNumber("mastercard").slice(-4),
      },
      costCenterID: this.fake.cid.ID(),
      costCenterName: "",
      currencyCode: "USD",
      customFields: {},
      dateTime: dates[0] ?? "",
      expenseTypeID: this.fake.cid.ID(),
      fields: {},
      flags: [],
      hasSplits: false,
      isApproved: false,
      isASplit: false,
      isDraft: false,
      isMileage: false,
      isOOP: false,
      isPersonal: false,
      isTransactionSettled: false,
      merchant: {
        categoryCode: this.fake.helpers.replaceSymbols("####"),
        name: merchantName,
        ID: this.fake.cid.ID(),
        rawName: merchantName,
      },
      merchantData: {
        name: merchantName,
        addressLine1: this.fake.location.streetAddress(),
        city,
        state,
        zip: this.fake.location.zipCode({ state }),
      },
      orgID: this.fake.cid.ID(),
      postedDateTime: dates[1],
      requiresAttention: false,
      splits: [],
      status: this.expenseStatusType(),
      transactionID: this.fake.cid.ID(),
      userFullName: `${this.fake.person.firstName()} ${this.fake.person.lastName()}`,
      userFirstName: this.fake.person.firstName(),
      userLastName: this.fake.person.lastName(),
      userID: this.fake.cid.ID(),
    };
  };
}
