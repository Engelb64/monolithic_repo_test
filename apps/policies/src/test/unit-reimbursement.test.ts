import { zonedTimeToUtc } from "date-fns-tz";
import { beforeAll, describe, expect, it } from "vitest";

import { type IOrganization } from "@core/center-sdk";
import { Utils } from "@core/common";

import { Reimbursement, ReimbursementCadence, ReimbursementDay } from "../engine/reimbursement";
import { RuleType } from "../rules";
import { Expenses, Organizations } from "./external-services";
import {
  addFeatureToggle,
  ctx,
  evalAndGetExpense,
  evaluateExpense,
  EventStore,
  Rules,
  setup,
  spender,
} from "./setup-unit-tests";

describe("Reimbursements: Policy tests", { sequential: true }, () => {
  beforeAll(async () => {
    await setup();

    const ruleBody = {
      type: RuleType.directReimbursable,
      description: "Simple Reimbursement Rule",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "isOOP",
            value: true,
          },
          {
            operator: "neq",
            property: "isMileage",
            value: true,
          },
          {
            operator: "eq",
            property: "status",
            value: "approved",
          },
          {
            operator: "neq",
            property: "isPersonal",
            value: "true",
          },
          {
            operator: "nof",
            property: "fields.reimbursement.status",
            value: ["processing", "paid", "failed"],
          },
        ],
        actions: [
          {
            operator: "reimburseExpense",
            value: "firstAndFifteenth",
          },
        ],
      },
    };

    const response = await Rules.getByType(RuleType.directReimbursable, 200);
    for (const rule of response.body) {
      await Rules.delete(rule.ID, 204);
    }

    await Rules.create(ruleBody, 200);
    Organizations.allOrgs.push({
      ID: spender.orgID,
      createdOn: new Date().toISOString(),
      name: "Dwolla Test",
      cardPrograms: [],
      currencyCode: "USD",
      timeZone: "CST",
      fiscalYearStartDate: "2022-01-01",
      kycAMLComplete: true,
      shippingAddress: {
        address1: "123 Any St",
        city: "Seattle",
        state: "WA",
        postalCode: "98021",
        country: "US",
      },
      partnerFields: {
        dwolla: {
          name: "name",
          label: "label",
          customerID: Utils.newID(),
          isDirectReimbursable: true,
          fundingSources: [{ id: Utils.newID() }],
          wasDirectPolicyEverSelected: false,
          maxExpenseAmount: 1000000,
          paymentSchedule: { cadence: "bimonthly" },
        },
      },
    } as IOrganization);
  });

  it("Should have new Expense Event to set scheduledPaymentDateTime on Direct reimbursement policy Approved expense", async () => {
    addFeatureToggle(ctx.user, "expenses.reimbursement.direct");
    const expense = Expenses.create(spender.orgID, spender);
    expense.status = "approved";
    expense.approvedDateTime = "2023-05-22T08:30:00.000Z";
    expense.isOOP = true;
    expense.isMileage = false;
    expense.fields = {
      ...expense.fields,
      // @ts-expect-error TS2322
      reimbursement: {
        ...expense.fields?.reimbursement,
        isOrgDirectPolicy: true,
      },
    };

    const lastEventBefore = await EventStore.getLastEvent(ctx);
    const updatedExpense = await evalAndGetExpense(expense, ctx);
    const lastEventAfter = await EventStore.getLastEvent(ctx);
    expect(lastEventBefore.entityIDTimeStamp).to.not.equal(lastEventAfter.entityIDTimeStamp);
    // @ts-expect-error TS18048
    expect(updatedExpense.fields.reimbursement.scheduledPaymentDateTime).to.exist;
  });

  it("Should have new Expense Event but NOT set scheduledPaymentDateTime on Indirect reimbursement policy Approved expense", async () => {
    addFeatureToggle(ctx.user, "expenses.reimbursement.direct");
    const expense = Expenses.create(spender.orgID, spender);
    expense.status = "approved";
    expense.approvedDateTime = "2023-05-22T08:30:00.000Z";
    expense.isOOP = true;
    expense.isMileage = false;
    expense.fields = {
      ...expense.fields,
      // @ts-expect-error TS2322
      reimbursement: {
        ...expense.fields?.reimbursement,
        isOrgDirectPolicy: false,
      },
    };

    const lastEventBefore = await EventStore.getLastEvent(ctx);
    const updatedExpense = await evalAndGetExpense(expense, ctx);
    const lastEventAfter = await EventStore.getLastEvent(ctx);
    expect(lastEventBefore.entityIDTimeStamp).to.not.equal(lastEventAfter.entityIDTimeStamp);
    // @ts-expect-error TS18048
    expect(updatedExpense.fields.reimbursement.scheduledPaymentDateTime).to.not.exist;
  });

  it("Should NOT have new Expense Event to set scheduledPaymentDateTime on Submitted expense", async () => {
    addFeatureToggle(ctx.user, "expenses.reimbursement.direct");
    const expense = Expenses.create(spender.orgID, spender);
    // This stops approval rule from triggering changes on expense
    // We don't want approval rules to interfere with our test
    expense.currentApprover = null;
    expense.status = "submitted";
    // @ts-expect-error TS2322
    expense.approvedDateTime = null;
    expense.isOOP = true;
    expense.isMileage = false;
    expense.fields = {
      ...expense.fields,
      // @ts-expect-error TS2322
      reimbursement: {
        ...expense.fields?.reimbursement,
        isOrgDirectPolicy: true,
      },
    };
    const lastEventBefore = await EventStore.getLastEvent(ctx);
    await evaluateExpense(expense, ctx);
    const lastEventAfter = await EventStore.getLastEvent(ctx);

    expect(lastEventAfter).to.deep.equal(lastEventBefore);
  });

  it("Should NOT have new Expense Event to set scheduledPaymentDateTime on Sent Back expense", async () => {
    addFeatureToggle(ctx.user, "expenses.reimbursement.direct");
    const expense = Expenses.create(spender.orgID, spender);
    // This stops approval rule from triggering changes on expense
    // We don't want approval rules to interfere with our test
    expense.currentApprover = null;
    expense.status = "readyToSubmit";
    // @ts-expect-error TS2322
    expense.approvedDateTime = null;
    expense.sentBackDateTime = "2023-05-22T08:30:00.000Z";
    expense.isOOP = true;
    expense.isMileage = false;
    expense.fields = {
      ...expense.fields,
      // @ts-expect-error TS2322
      reimbursement: {
        ...expense.fields?.reimbursement,
        isOrgDirectPolicy: true,
      },
    };
    const lastEventBefore = await EventStore.getLastEvent(ctx);
    await evaluateExpense(expense, ctx);
    const lastEventAfter = await EventStore.getLastEvent(ctx);

    expect(lastEventAfter).to.deep.equal(lastEventBefore);
  });

  it("Should NOT have new Expense Event to set scheduledPaymentDateTime on Denied expense", async () => {
    addFeatureToggle(ctx.user, "expenses.reimbursement.direct");
    const expense = Expenses.create(spender.orgID, spender);
    expense.status = "rejected";
    // @ts-expect-error TS2322
    expense.approvedDateTime = null;
    expense.isOOP = true;
    expense.isMileage = false;
    expense.fields = {
      ...expense.fields,
      // @ts-expect-error TS2322
      reimbursement: {
        ...expense.fields?.reimbursement,
        isOrgDirectPolicy: true,
      },
    };
    const lastEventBefore = await EventStore.getLastEvent(ctx);
    await evaluateExpense(expense, ctx);
    const lastEventAfter = await EventStore.getLastEvent(ctx);

    expect(lastEventAfter).to.deep.equal(lastEventBefore);
  });
});

describe("Reimbursements: Cadence / scheduled datetime tests", () => {
  beforeAll(() => {
    // These tests only work with the system is configured for UTC.
    // Ensure the value set in test-globals.ts has been propagated
    expect(process.env.TZ).to.equal("Etc/Universal");
  });

  describe("Monthly", () => {
    it("On the 31st should pay on the 31st of long months too", () => {
      const daysInMonths = [
        [1, 31, false],
        [3, 31, true],
        [5, 31, true],
        [7, 31, true],
        [8, 31, true],
        [10, 31, true],
        [12, 31, false],
      ];
      for (const daysInMonth of daysInMonths) {
        const date = zonedTimeToUtc(
          `2023-${("0" + daysInMonth[0]).slice(-2)}-05 13:30:25.123`,
          "America/Chicago",
        );
        const paymentDate = Reimbursement.getPaymentDate(date, {
          cadence: ReimbursementCadence.monthly,
          value: 31,
        });
        const expectedDate = `2023-${("0" + daysInMonth[0]).slice(-2)}-${(
          "0" + daysInMonth[1]
        ).slice(-2)}T${daysInMonth[2] ? "19" : "20"}:00:00.000Z`;
        expect(paymentDate).to.equal(expectedDate);
      }
    });

    it("On the 31st should pay on the last day of short months too", () => {
      const daysInMonths = [
        [2, 28, false],
        [4, 30, true],
        [6, 30, true],
        [9, 30, true],
        [11, 30, false],
      ];
      for (const daysInMonth of daysInMonths) {
        const date = zonedTimeToUtc(
          `2023-${("0" + daysInMonth[0]).slice(-2)}-05 13:30:25.123`,
          "America/Chicago",
        );
        const paymentDate = Reimbursement.getPaymentDate(date, {
          cadence: ReimbursementCadence.monthly,
          value: 31,
        });
        const expectedDate = `2023-${("0" + daysInMonth[0]).slice(-2)}-${(
          "0" + daysInMonth[1]
        ).slice(-2)}T${daysInMonth[2] ? "19" : "20"}:00:00.000Z`;
        expect(paymentDate).to.equal(expectedDate);
      }
    });

    it("On Feb 28th before 2:00 PM CST, should pay on the 28th", () => {
      const date = zonedTimeToUtc("2023-02-28 13:30:25.123", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.monthly,
        value: 31,
      });
      expect(paymentDate).to.equal("2023-02-28T20:00:00.000Z");
    });

    it("On Feb 28th on or after 2:00 PM CST, should pay on the March 31", () => {
      const date = zonedTimeToUtc("2023-02-28 16:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.monthly,
        value: 31,
      });
      expect(paymentDate).to.equal("2023-03-31T19:00:00.000Z");
    });

    it("Approved before DST switch should respect change", () => {
      const date = zonedTimeToUtc("2023-03-01 13:30:25.123", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.monthly,
        value: 31,
      });
      expect(paymentDate).to.equal("2023-03-31T19:00:00.000Z");
    });

    it("Approved before ST switch should respect change", () => {
      const date = zonedTimeToUtc("2023-11-01 13:30:25.123", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.monthly,
        value: 31,
      });
      expect(paymentDate).to.equal("2023-11-30T20:00:00.000Z");
    });
  });

  describe("First and Fifteenth", () => {
    it("On the 1st before 2:00 PM CST, should pay on the 1st", () => {
      const date = zonedTimeToUtc("2023-02-01 13:30:25.123", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(
        date,
        ReimbursementCadence.firstAndFifteenth,
      );
      expect(paymentDate).to.equal("2023-02-01T20:00:00.000Z");
    });
    it("On the 1st on or after 2:00 PM CST, should pay on the 15th", () => {
      const date = zonedTimeToUtc("2023-02-01 16:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(
        date,
        ReimbursementCadence.firstAndFifteenth,
      );
      expect(paymentDate).to.equal("2023-02-15T20:00:00.000Z");
    });
    it("On the 15st on or after 2:00 PM CST, should pay on the 1st of the next month", () => {
      const date = zonedTimeToUtc("2023-02-15 16:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(
        date,
        ReimbursementCadence.firstAndFifteenth,
      );
      expect(paymentDate).to.equal("2023-03-01T20:00:00.000Z");
    });
    it("In July, DST should be respected", () => {
      const date = zonedTimeToUtc("2023-07-10 14:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(
        date,
        ReimbursementCadence.firstAndFifteenth,
      );
      expect(paymentDate).to.equal("2023-07-15T19:00:00.000Z");
    });
    it("In December, on the 15st on or after 2:00 PM CST, should pay on the 1st of January the next year", () => {
      const date = zonedTimeToUtc("2023-12-15 16:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(
        date,
        ReimbursementCadence.firstAndFifteenth,
      );
      expect(paymentDate).to.equal("2024-01-01T20:00:00.000Z");
    });
  });

  describe("Fifteenth and Last", () => {
    it("Before the 15th at 2:00 CST, should pay on the 15th", () => {
      const date = zonedTimeToUtc("2023-02-01 14:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.fifteenthAndLast);
      expect(paymentDate).to.equal("2023-02-15T20:00:00.000Z");
    });
    it("On or after the 15th at 2:00 CST, should pay on the last day of the month", () => {
      const date = zonedTimeToUtc("2023-02-15 14:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.fifteenthAndLast);
      expect(paymentDate).to.equal("2023-02-28T20:00:00.000Z");
    });
    it("After the cutoff on the last day of the month, should pay on the 15th of next month", () => {
      // This test covers the V-95K bug: approval after cutoff on last day should go to next cycle
      const date = zonedTimeToUtc("2025-03-31 15:05:40.000", "America/Chicago"); // After 2:00 PM CST cutoff
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.fifteenthAndLast);
      expect(paymentDate).to.equal("2025-04-15T19:00:00.000Z");
    });
    it("Before the cutoff on the last day of the month, should pay on the same last day", () => {
      const date = zonedTimeToUtc("2025-03-31 13:30:40.000", "America/Chicago"); // Before 2:00 PM CST cutoff
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.fifteenthAndLast);
      expect(paymentDate).to.equal("2025-03-31T19:00:00.000Z");
    });
  });

  describe("Weekly", () => {
    it("Weekly Thursday: Any time on Wednesday should be Thursday", () => {
      const wednesdayTimes: string[] = [
        "2023-05-31 00:00:00.000",
        "2023-05-31 13:00:00.000",
        "2023-05-31 14:00:00.000",
        "2023-05-31 15:00:00.000",
        "2023-05-31 23:59:59.000",
      ];
      for (const dateString of wednesdayTimes) {
        const date = zonedTimeToUtc(dateString, "America/Chicago");
        const paymentDate = Reimbursement.getPaymentDate(date, {
          cadence: ReimbursementCadence.weekly,
          value: ReimbursementDay.Thursday,
        });
        expect(paymentDate).to.equal("2023-06-01T19:00:00.000Z");
      }
    });
    it("Weekly Thursday: At midnight Central time Thursday should be same day", () => {
      const date = zonedTimeToUtc("2023-06-01 00:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday,
      });
      expect(paymentDate).to.equal("2023-06-01T19:00:00.000Z");
    });
    it("Weekly Thursday: AT 2:00 Central time Thursday should be same day", () => {
      const date = zonedTimeToUtc("2023-06-01 14:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday,
      });
      expect(paymentDate).to.equal("2023-06-01T19:00:00.000Z");
    });
    it("Weekly Thursday: After 2:00 Central time Thursday should be next Thursday", () => {
      const date = zonedTimeToUtc("2023-06-01 14:00:01.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday,
      });
      expect(paymentDate).to.equal("2023-06-08T19:00:00.000Z");
    });
    it("Weekly Thursday|Friday: Before 2:00 Central Thursday should be same day", () => {
      const date = zonedTimeToUtc("2023-06-01 00:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday + ReimbursementDay.Friday,
      });
      expect(paymentDate).to.equal("2023-06-01T19:00:00.000Z");
    });
    it("Weekly Thursday|Friday: AT 2:00 Central time Thursday should be same day", () => {
      const date = zonedTimeToUtc("2023-06-01 14:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday + ReimbursementDay.Friday,
      });
      expect(paymentDate).to.equal("2023-06-01T19:00:00.000Z");
    });
    it("Weekly Thursday|Friday: After 2:00 Central time today should be Friday", () => {
      const date = zonedTimeToUtc("2023-06-01 14:00:01.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday + ReimbursementDay.Friday,
      });
      expect(paymentDate).to.equal("2023-06-02T19:00:00.000Z");
    });
    it("Weekly Thursday|Friday: After 2:00 Central time Friday should be next Thursday", () => {
      const date = zonedTimeToUtc("2023-06-02 14:00:01.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, {
        cadence: ReimbursementCadence.weekly,
        value: ReimbursementDay.Thursday + ReimbursementDay.Friday,
      });
      expect(paymentDate).to.equal("2023-06-08T19:00:00.000Z");
    });
  });

  describe("Daily", () => {
    it("Before 2:00 Central time today should be today", () => {
      const date = zonedTimeToUtc("2023-03-03 09:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.daily);
      expect(paymentDate).to.equal("2023-03-03T20:00:00.000Z");
    });
    it("After 2:00 Central time today should be tomorrow", () => {
      const date = zonedTimeToUtc("2023-03-03 15:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.daily);
      expect(paymentDate).to.equal("2023-03-04T20:00:00.000Z");
    });
  });

  describe("Tomorrow", () => {
    it("Before 2:00 Central time today should be tomorrow", () => {
      const date = zonedTimeToUtc("2023-03-03 09:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.tomorrow);
      expect(paymentDate).to.equal("2023-03-04T20:00:00.000Z");
    });
    it("After 2:00 Central time today should be tomorrow", () => {
      const date = zonedTimeToUtc("2023-03-03 15:00:00.000", "America/Chicago");
      const paymentDate = Reimbursement.getPaymentDate(date, ReimbursementCadence.tomorrow);
      expect(paymentDate).to.equal("2023-03-04T20:00:00.000Z");
    });
  });
});
