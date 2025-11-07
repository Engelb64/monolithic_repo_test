import _ from "lodash";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";

import { Expenses as ExpensesHelper } from "../Expenses";
import { mockCtx as ctx, ExpenseSeeder, FeatureFlags, setup } from "./setup-unit-tests";

describe("Recalculate billing currency according to remaining pennies", function () {
  setup();

  beforeEach(() => {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
  });

  afterEach(() => {
    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
  });

  const expenseSource = ExpenseSeeder.createBody({
    fields: {
      forex: {
        originatingCurrency: ExpenseSeeder.currencyField(9000, 10000, "DOGE"),
        billingCurrency: ExpenseSeeder.currencyField(13500, 15000, "WOW"),
        exchangeRate: 1.4998,
      },
    },
    amount: 15000,
  });

  it("should not add remaining pennies if split originatingCurrency amountRaw does not equal to the parent originatingCurrency amountRaw ", function () {
    const expense = _.cloneDeep(expenseSource);

    expense.splits.push(
      ExpenseSeeder.createBody({
        ID: "123",
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(5000, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(7499, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );
    expect(expense.splits.at(-1)?.fields?.forex?.billingCurrency?.amountRaw).to.equal(7499);
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense?.splits.at(-1)?.fields?.forex?.billingCurrency?.amountRaw).to.equal(7499);
  });

  it("should add the remaining pennies on the last split", function () {
    const expense = _.cloneDeep(expenseSource);

    expense.splits.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(5000, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(7499, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    expense.splits?.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(5000, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(7499, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(7499);
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(7501);
  });

  it("Should remove the other offset if other split's originatingCurrency amountRaw has been edited", function () {
    const expense = _.cloneDeep(expenseSource);

    expense.splits.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(6666, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(9998, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    expense.splits?.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(3334, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(5000, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(5000);
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(5002);

    // Update the other split, to decrease the remaining pennies to be offset
    expense.splits[0].fields.forex.originatingCurrency.amountRaw = 6667; // prev 6666
    expense.splits[0].fields.forex.billingCurrency.amountRaw = 9999; // prev 9998

    // // Remove offset added to the last split's billingCurrency amountRaw if other split is edited
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(9999);
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(5000);
  });

  it("4 splits - should add the offset on the last split", function () {
    const data = ExpenseSeeder.createBody({
      fields: {
        forex: {
          originatingCurrency: ExpenseSeeder.currencyField(9000, 10000, "DOGE"),
          billingCurrency: ExpenseSeeder.currencyField(13500, 15000, "WOW"),
          exchangeRate: 1.4998,
        },
      },
      amount: 15000,
    });
    const expense = _.cloneDeep(data);

    expense.splits.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(3300, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(4949, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );
    expense.splits?.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(3300, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(4949, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );
    expense.splits?.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(3300, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(4949, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );
    expense.splits?.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(100, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(150, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(150);
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(153);

    expense.splits[0].fields.forex.originatingCurrency.amountRaw = 3301; // prev 3300
    expense.splits[0].fields.forex.billingCurrency.amountRaw = 4951; // prev 4949
    expense.splits[1].fields.forex.originatingCurrency.amountRaw = 3299; // prev 3300
    expense.splits[1].fields.forex.billingCurrency.amountRaw = 4948; // prev 4949
    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(152);
  });

  it("should not offset if the total originatingCurrency amountRaw is more than parent originatingCurrency amountRaw ", function () {
    const expense = _.cloneDeep(expenseSource);
    expense.splits.push(
      ExpenseSeeder.createBody({
        fields: {
          forex: {
            originatingCurrency: ExpenseSeeder.currencyField(80000, null, "DOGE"),
            billingCurrency: ExpenseSeeder.currencyField(119984, null, "WOW"),
            exchangeRate: 1.4998,
          },
        },
      }),
    );

    ExpensesHelper.distributeForexOffsetAmountInSplits(ctx, {
      expense: expense as unknown as IExpense,
      updatedExpense: expense,
      splitID: "123",
    });
    expect(expense.splits.at(-1).fields.forex.billingCurrency.amountRaw).to.equal(119984);
  });
});

describe("normalizeDateTime()", function () {
  it("should return null for an invalid date inputs.", function () {
    expect(ExpensesHelper.normalizeDateTime("")).to.equal(null);
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T##")).to.equal(null);
    expect(ExpensesHelper.normalizeDateTime("2022-02-15Thh:mm")).to.equal(null);
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T.00Z")).to.equal(null);
    expect(ExpensesHelper.normalizeDateTime("2022-04-31T00:00:00.000Z")).to.equal(null);
  });

  it("should return formatted ISO date for a valid date input.", function () {
    expect(ExpensesHelper.normalizeDateTime("2022-02-15")).to.equal(
      new Date("2022-02-15").toISOString(),
    );
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T01:00Z")).to.equal(
      new Date("2022-02-15T01:00Z").toISOString(),
    );
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T11:11:00Z")).to.equal(
      new Date("2022-02-15T11:11:00Z").toISOString(),
    );
  });

  it("should return formatted ISO date for a valid todate(end date on the date range) input.", function () {
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T01:00Z")).to.equal(
      "2022-02-15T01:00:00.000Z",
    );
    expect(ExpensesHelper.normalizeDateTime("2022-02-15T11:11:00Z")).to.equal(
      "2022-02-15T11:11:00.000Z",
    );
    expect(ExpensesHelper.normalizeDateTime("2022-02-15")).to.equal("2022-02-15T00:00:00.000Z");
  });
});

describe("normalizeDateFilter()", function () {
  const filterName = "postedDateTime";
  it("should return null for null filter value.", function () {
    const newFilter = ExpensesHelper.normalizeDateTimeFilterValues("", "", ctx);
    expect(newFilter).to.not.exist;
  });
  it("should return the filter string as is if 'postedDateTime' filter is not present", function () {
    const filter = "status[eq]:approved";
    const newFilter = ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    expect(newFilter).to.exist;
    expect(newFilter).to.equal(filter);
  });
  it("should return an error if 'postedDateTime' doesn't have any values.", function () {
    const filter = "status[eq]:approved;postedDateTime[eq]:";
    try {
      ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    } catch (err) {
      expect(err).to.exist;
      expect(err).to.contain("Filter postedDateTime doesn't have any values.");
    }
  });
  it("should return an error if 'postedDateTime' doesn't have any values.", function () {
    const filter = "status[eq]:approved;postedDateTime[range]";
    try {
      ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    } catch (err) {
      expect(err).to.exist;
      expect(err).to.contain("Filter postedDateTime doesn't have any values.");
    }
  });
  it("should return an error if 'postedDateTime' has an invalid date.", function () {
    const filter =
      "status[eq]:approved;postedDateTime[range]:2022-04-31T00:00:00.000Z,2022-07-01T23:59:59.000Z";
    try {
      ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    } catch (err) {
      expect(err).to.exist;
      expect(err).to.contain(
        "Date 2022-04-31T00:00:00.000Z is not valid for filter postedDateTime.",
      );
    }
  });
  it("should treat the end date as end of day when time is not provided", function () {
    const filter = "status[eq]:approved;postedDateTime[range]:2022-07-01,2022-07-01";
    const newFilter = ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    expect(newFilter).to.equal(
      "status[eq]:approved;postedDateTime[range]:2022-07-01T00:00:00.000Z,2022-07-01T23:59:59.999Z",
    );
  });
  it("should normalize the dates in date filter", function () {
    let filter =
      "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-16T23:59:59.999Z";
    let newFilter = ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    expect(newFilter).to.exist;
    expect(newFilter).to.equal(filter);

    // Seconds are missing in the first postedDateTime value, that should get fixed after normalizeDateTimeFilter function is called
    filter = "status[eq]:approved;postedDateTime[range]:2022-05-15T00:00Z,2022-05-18T23:59:59.999Z";
    newFilter = ExpensesHelper.normalizeDateTimeFilterValues(filter, filterName, ctx);
    expect(newFilter).to.exist;
    expect(newFilter).to.equal(
      "status[eq]:approved;postedDateTime[range]:2022-05-15T00:00:00.000Z,2022-05-18T23:59:59.999Z",
    );
  });

  describe("validateDateTimeFilter()", function () {
    it("should return null for null inputs.", function () {
      const newFilter = ExpensesHelper.validateDateTimeFilter(null, ctx);
      expect(newFilter).to.not.exist;
    });

    it("should return normalized date filters.", function () {
      const filter =
        "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-16T23:59:59.999Z;dateTime[eq]:2021-2-16T23:59:59.999Z;approvedDateTime[eq]:2021-01-01T00:00Z";
      const newFilter = ExpensesHelper.validateDateTimeFilter(filter, ctx);
      expect(newFilter).to.exist;
      expect(newFilter).to.equal(
        "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-16T23:59:59.999Z;dateTime[eq]:2021-02-16T23:59:59.999Z;approvedDateTime[eq]:2021-01-01T00:00:00.000Z",
      );
    });

    it("should return normalized date filters.", function () {
      const filter =
        "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-16T23:59:59.999Z;dateTime[eq]:2021-2-16T23:59:59.999Z;approvedDateTime[eq]:2021-01-01T00:00Z";
      const newFilter = ExpensesHelper.validateDateTimeFilter(filter, ctx);
      expect(newFilter).to.exist;
      expect(newFilter).to.equal(
        "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-16T23:59:59.999Z;dateTime[eq]:2021-02-16T23:59:59.999Z;approvedDateTime[eq]:2021-01-01T00:00:00.000Z",
      );
    });

    it("should return normalized multiple occurances of same date filters.", function () {
      const filter =
        "postedDateTime[gte]:2021-01-01T00:00Z;postedDateTime[lte]:2021-02-16T23:59:59.999Z;";
      const newFilter = ExpensesHelper.validateDateTimeFilter(filter, ctx);
      expect(newFilter).to.exist;
      expect(newFilter).to.equal(
        "postedDateTime[gte]:2021-01-01T00:00:00.000Z;postedDateTime[lte]:2021-02-16T23:59:59.999Z;",
      );
    });

    it("should throw an error if one of the filter dates are invalid", function () {
      const filter =
        "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-02-28T24:59:59.999Z";
      try {
        ExpensesHelper.validateDateTimeFilter(filter, ctx);
      } catch (err) {
        expect(err).to.exist;
        expect(err).to.equal(
          "Date 2021-02-28T24:59:59.999Z is not valid for filter postedDateTime.",
        );
      }
    });

    it("should throw an error for invalid date filters.", function () {
      const filter =
        "status[eq]:approved;dateTime[eq]:2021-02-16T29:59:59.999Z;approvedDateTime[eq]:2021-01-32T00:00Z";
      try {
        ExpensesHelper.validateDateTimeFilter(filter, ctx);
      } catch (err) {
        expect(err).to.contain("Date 2021-01-32T00:00Z is not valid for filter approvedDateTime.");
      }
    });
    it("should throw an error if operator is 'range' and first(from) dateTime is greater than second(to) dateTime.", function () {
      const filter = "dateTime[range]:2021-02-16T23:59:59.999Z,2021-01-31T00:00:00.000Z";
      try {
        ExpensesHelper.validateDateTimeFilter(filter, ctx);
      } catch (err) {
        expect(err).to.contain(
          "Filter dateTime should have dateTime values in ascending order('from' dateTime should be less than 'to' dateTime).",
        );
      }
    });
  });
});
