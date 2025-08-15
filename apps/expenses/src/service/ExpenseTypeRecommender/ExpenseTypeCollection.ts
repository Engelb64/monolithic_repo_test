import _ from "lodash";

import { TextUtils as Text } from "./TextUtils";

export type ICustomerExpenseType = {
  ID: string;
  name: string;
};

export class ExpenseTypeCollection extends Array<ICustomerExpenseType> {
  constructor(expenseTypes: ICustomerExpenseType[]) {
    super(...expenseTypes);
  }

  findWithAllWords(words): ICustomerExpenseType[] {
    const results: ICustomerExpenseType[] = [];

    if (this.length === 0) return results;
    if (_.isNil(words) || words.length === 0) return results;

    this.forEach((expenseType) => {
      if (Text.includesAllWords(expenseType.name.toLowerCase(), words)) {
        //Only add the expense type if it isn't already added.
        const match = _.includes(results, expenseType);
        if (!match) results.push(expenseType);
      }
    });

    return results;
  }

  findWithAnyWord(words): ICustomerExpenseType[] {
    const results: ICustomerExpenseType[] = [];

    if (this.length === 0) return results;
    if (_.isNil(words) || words.length === 0) return results;

    this.forEach((expenseType) => {
      if (Text.includesAnyWords(expenseType.name.toLowerCase(), words)) {
        //Only add the expense type if it isn't already added.
        const match = _.includes(results, expenseType);
        if (!match) results.push(expenseType);
      }
    });

    return results;
  }
}
