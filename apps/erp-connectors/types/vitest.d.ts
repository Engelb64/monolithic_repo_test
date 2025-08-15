/**
 * @see https://vitest.dev/guide/extending-matchers
 */
import "vitest";

/**
 * The source code for these is in ../src/test/helpers/vitest-setup.ts
 */
type CustomMatchers<R = unknown> = {
  toBeAChangeList(expectedAmount?: number): R;
  toBeAChangeSet(expected: {
    expectedChangeCount?: number;
    expectedErrorCount?: number;
    expenseID?: string;
  }): R;
  toBeAJournalEntryChange(expected: {
    expectedAmount?: number;
    expectedExpenseAccount?: unknown;
    expectedPaymentAccount?: unknown;
  }): R;
  toBeAVendorBillChange(expected: {
    expectedAmount?: number;
    expectedExpenseAccount?: unknown;
    expectedPaymentAccount?: unknown;
  }): R;
  toBeAnExpenseChange(expected: {
    expectedAmount?: number;
    expectedExpenseAccount?: unknown;
    expectedPaymentAccount?: unknown;
  }): R;
};

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions, @typescript-eslint/no-empty-interface
  interface Assertion<T = unknown> extends CustomMatchers<T> {}
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions, @typescript-eslint/no-empty-interface
  interface AsymmetricMatchersContaining extends CustomMatchers {}
}
