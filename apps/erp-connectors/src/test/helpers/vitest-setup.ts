/**
 * This file is included via vitest.config.mts with definitions installed in types/vitest.d.ts
 */
import _ from "lodash";
import { expect } from "vitest";

import type { IChange } from "../../lib/changelist/ChangeList";

/**
 * Vitest doesn't expose this interface/type, so we need our own copy
 * @see https://vitest.dev/guide/extending-matchers
 */
type ExpectationResult = {
  message: () => string;
  pass: boolean;
  // If you pass these, they will automatically appear inside a diff when
  // the matcher does not pass, so you don't need to print the diff yourself
  actual?: unknown;
  expected?: unknown;
};

/**
 * Another helper type. Essentially a variation of ExpectationResult but message is a string instead of a function.
 */
type Expectation = { message: string; pass: boolean; actual?: unknown; expected?: unknown };

/**
 * Allows us to make a bunch of comparisons and return a failure for the first that fails.
 */
function chainedExpect(expectations: Expectation[], passMessage: string): ExpectationResult {
  for (const check of expectations) {
    if (!check.pass) {
      return {
        ...check,
        message: () => check.message,
      };
    }
  }
  return {
    pass: true,
    message: () => passMessage,
  };
}

/**
 * Extended expectation checks for vitest.
 * If you change/add to this, don't forget to update ../../../types/vitest.d.ts
 * @see https://vitest.dev/guide/extending-matchers
 */
expect.extend({
  toBeAChangeList(changeList, expectedAmount?: number) {
    const { isNot, equals } = this;
    const not = isNot ? " not" : "";

    const expectations: Expectation[] = [
      { pass: _.isPlainObject(changeList), message: `Should${not} exist` },
      {
        pass: _.isNumber(changeList.totalAmountInPennies),
        message: `expected totalAmountInPennies to${not} exist`,
      },
      {
        pass: _.isArray(changeList.changeSets),
        message: `expected changeSets to${not} be an array`,
      },
    ];

    if (expectedAmount) {
      const actualAmount = changeList.totalAmountInPennies;
      expectations.push({
        pass: equals(actualAmount, expectedAmount),
        message: isNot
          ? `expected totalAmountInPennies to not be ${expectedAmount}`
          : `expected totalAmountInPennies to be ${expectedAmount} but got ${actualAmount}`,
        expected: expectedAmount,
        actual: actualAmount,
      });
    }

    return chainedExpect(expectations, "is a valid changeList");
  },

  toBeAChangeSet(
    changeSet,
    {
      expenseID,
      expectedChangeCount,
      expectedErrorCount,
    }: { expectedChangeCount?: number; expectedErrorCount?: number; expenseID?: string },
  ) {
    const { isNot, equals } = this;
    const not = isNot ? " not" : "";

    const expectations: Expectation[] = [
      { pass: _.isPlainObject(changeSet), message: `Should${not} exist` },
      {
        pass: _.isString(changeSet.expenseID),
        message: `expected expenseID to${not} be a string`,
      },
      {
        pass: _.isArray(changeSet.changes),
        message: `expected changeSet.changes to${not} be an array`,
      },
      {
        pass: _.isArray(changeSet.errors),
        message: `expected changeSet.errors to${not} be an array`,
      },
    ];

    if (expenseID) {
      expectations.push({
        pass: equals(expenseID, changeSet.expenseID),
        message: isNot
          ? `expected expenseID to not equal ${expenseID}`
          : `expected expenseID to equal ${expenseID} but got ${changeSet.expenseID}`,
        expected: expenseID,
        actual: changeSet.expenseID,
      });
    }

    if (expectedChangeCount) {
      const changeCount = changeSet.changes.length;
      expectations.push({
        pass: equals(expectedChangeCount, changeCount),
        message: isNot
          ? `expected change set to not have ${expectedChangeCount} changes`
          : `expected change set to have ${expectedChangeCount} changes but it has ${changeCount}`,
        expected: expectedChangeCount,
        actual: changeSet.changes.length,
      });
    }

    if (expectedErrorCount) {
      const errorCount = changeSet.errors.length;
      expectations.push({
        pass: equals(expectedErrorCount, errorCount),
        message: isNot
          ? `expected change set to not have ${expectedErrorCount}`
          : `expected change set to have ${expectedErrorCount} errors but it has ${errorCount}`,
        expected: expectedErrorCount,
        actual: errorCount,
      });
    }

    return chainedExpect(expectations, "is a valid changeSet");
  },

  toBeAnExpenseChange(
    change,
    {
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    }: {
      expectedAmount?: number;
      expectedExpenseAccount?: unknown;
      expectedPaymentAccount?: unknown;
    },
  ) {
    return validateChange({
      passMessage: "is a valid expenseChange",
      isNot: this.isNot,
      equals: this.equals,
      change,
      expectedTarget: "ERP",
      expectedEntityType: "expense",
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    });
  },

  toBeAJournalEntryChange(
    change,
    {
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    }: {
      expectedAmount?: number;
      expectedExpenseAccount?: unknown;
      expectedPaymentAccount?: unknown;
    },
  ) {
    return validateChange({
      passMessage: "is a valid journalEntryChange",
      isNot: this.isNot,
      equals: this.equals,
      change,
      expectedTarget: "ERP",
      expectedEntityType: "journalEntry",
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    });
  },

  toBeAVendorBillChange(
    change,
    {
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    }: {
      expectedAmount?: number;
      expectedExpenseAccount?: unknown;
      expectedPaymentAccount?: unknown;
    },
  ) {
    return validateChange({
      passMessage: "is a valid vendorBillChange",
      isNot: this.isNot,
      equals: this.equals,
      change,
      expectedTarget: "ERP",
      expectedEntityType: "vendorBill",
      expectedAmount,
      expectedExpenseAccount,
      expectedPaymentAccount,
    });
  },
});

function validateChange({
  passMessage,
  isNot,
  equals,
  change,
  expectedTarget,
  expectedEntityType,
  expectedAmount,
  expectedExpenseAccount,
  expectedPaymentAccount,
}: {
  change: IChange;
  equals: (a: unknown, b: unknown) => boolean;
  expectedEntityType: string;
  expectedTarget: string;
  isNot: boolean;
  passMessage: string;
  expectedAmount?: number;
  expectedExpenseAccount?: unknown;
  expectedPaymentAccount?: unknown;
}) {
  const not = isNot ? " not" : "";

  const expectations: Expectation[] = [
    { pass: Boolean(change.data), message: `expected data to${not} exist` },
    { pass: Boolean(change.entityType), message: `expected entityType to${not} exist` },
    { pass: Boolean(change.target), message: `expected target to${not} exist` },
    {
      pass: equals(change.target, expectedTarget),
      message: isNot
        ? `expected change.target to not be ${expectedTarget}`
        : `expected change.target to be ${expectedTarget} but got ${change.target}`,
      expected: expectedTarget,
      actual: change.target,
    },
    {
      pass: equals(change.entityType, expectedEntityType),
      message: `expected entityType to be ${expectedEntityType} but got ${change.entityType}`,
    },
  ];

  if (expectedAmount) {
    expectations.push({
      pass: equals(change.data.amount, expectedAmount),
      message: isNot
        ? `expected change.data.amount to not be ${expectedAmount}`
        : `expected change.data.amount to be ${expectedAmount} but got ${change.data.amount}`,
      expected: expectedAmount,
      actual: change.data.amount,
    });
  }

  //Make sure the expense and payment accounts exist.
  for (const prop of ["expenseAccount", "paymentAccount"]) {
    const account = _.get(change, `data.${prop}`) as undefined | Record<string, unknown>;
    expectations.push(
      {
        pass: Boolean(account?.externalID),
        message: `expected change.data.${prop}.externalID to${not} exist`,
      },
      { pass: Boolean(account?.name), message: `expected change.data.${prop}.name to${not} exist` },
    );
  }

  if (expectedExpenseAccount) {
    for (const prop of ["externalID", "name"]) {
      const expectedValue = _.get(expectedExpenseAccount, prop) as string;
      const actualValue = _.get(change, `data.expenseAccount.${prop}`);
      expectations.push({
        pass: equals(actualValue, expectedValue),
        message: isNot
          ? `expected data.expenseAccount.${prop} to not be ${expectedValue}}`
          : `expected data.expenseAccount.${prop} to be ${expectedValue} but got ${actualValue}`,
        expected: expectedValue,
        actual: actualValue,
      });
    }
  }

  if (expectedPaymentAccount) {
    for (const prop of ["externalID", "name"]) {
      const expectedValue = _.get(expectedPaymentAccount, prop) as string;
      const actualValue = _.get(change, `data.paymentAccount.${prop}`);

      expectations.push({
        pass: equals(actualValue, expectedValue),
        message: isNot
          ? `expected data.paymentAccount.${prop} to not be ${expectedValue}`
          : `expected data.paymentAccount.${prop} to be ${expectedValue} but got ${actualValue}`,
        expected: expectedValue,
        actual: actualValue,
      });
    }
  }

  return chainedExpect(expectations, passMessage);
}
