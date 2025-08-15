import _ from "lodash";
import { describe, expect, it } from "vitest";

import { Time, Utils } from "@core/common";

import { callAPI, mockCtx as ctx, Expenses, setup, testET, testUsers } from "./setup-unit-tests";

describe("Insights expenses export", function () {
  const yesterdayDate = Time.addMilliseconds(Time.now(), -(1000 * 24 * 60 * 60));
  const tomorrowDate = Time.addMilliseconds(Time.now(), 1000 * 24 * 60 * 60);

  setup(async () => {
    // Create spender expenses
    ctx.user = testUsers.spender;
    const request1: any = {
      merchantName: "Arco",
      amount: 990,
      dateTime: Time.now(),
      postedDateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "💻",
      isTransactionSettled: true,
    };
    const response1 = await Expenses.create(request1, 200);
    const response2 = await Expenses.create(request1, 200);
    const expenseID1 = response1.body.ID;
    const expenseID2 = response2.body.ID;
    await Expenses.submit(expenseID1, 200);
    await Expenses.submit(expenseID2, 200);

    await Expenses.update(
      expenseID1,
      {
        splits: [
          {
            ID: Utils.newID(),
            merchantName: "Arco",
            dateTime: Time.now(),
            amount: 900,
            // @ts-expect-error TS18047
            expenseTypeID: testET.fuelExpenseType.ID,
          },
          {
            ID: Utils.newID(),
            merchantName: "Arco",
            dateTime: Time.now(),
            amount: 90,
            // @ts-expect-error TS18047
            expenseTypeID: testET.diningExpenseType.ID,
          },
        ],
      },
      200,
    );
    // Splits in draft
    await Expenses.update(
      expenseID2,
      {
        splits: [
          {
            ID: Utils.newID(),
            merchantName: "Arco",
            dateTime: Time.now(),
            amount: 10000,
            // @ts-expect-error TS18047
            expenseTypeID: testET.airfareExpenseType.ID,
          },
          {
            ID: Utils.newID(),
            merchantName: "Arco",
            dateTime: Time.now(),
            amount: 90,
            // @ts-expect-error TS18047
            expenseTypeID: testET.diningExpenseType.ID,
          },
        ],
      },
      200,
    );

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID1, 200);
    await Expenses.approve(expenseID2, 200);

    // Create FM OOP expenses
    request1.isOOP = true;
    const fmResponse1 = await Expenses.create(request1, 200);
    const fmResponse2 = await Expenses.create(request1, 200);
    const fmResponse3 = await Expenses.create(request1, 200);
    const fmExpenseID1 = fmResponse1.body.ID;
    const fmExpenseID2 = fmResponse2.body.ID;
    const fmExpenseID3 = fmResponse3.body.ID;
    await Expenses.submit(fmExpenseID1, 200);
    await Expenses.submit(fmExpenseID2, 200);
    await Expenses.submit(fmExpenseID3, 200);
    await Expenses.approve(fmExpenseID1, 200);
    await Expenses.reject(fmExpenseID2, 200);
  });

  it("Should include only approved OOP expenses that match filter", async function () {
    ctx.user = testUsers.financeManager;

    // @ts-expect-error TS18047
    const filter = `postedDateTime[range]:${yesterdayDate},${tomorrowDate};userID[eq]:${testUsers.financeManager.ID};expenseTypeID[eq]:${testET.fuelExpenseType.ID}`;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/private",
      queryParams: {
        view: "insights-report",
        filter,
        statusoop: "approved",
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);

    const expenses = _.get(response, "body.items", []);

    expect(expenses).to.have.length(1);

    expect(expenses[0].status).not.equal("rejected");
    expect(expenses[0].rejectedDateTime).not.exist;
    expect(expenses[0].status).not.equal("submitted");
    // @ts-expect-error TS18047
    expect(expenses[0].expenseTypeID).equal(testET.fuelExpenseType.ID);
    expect(expenses[0].userID).equal(testUsers.financeManager.ID);
  });

  it("Should not include draft splits", async function () {
    ctx.user = testUsers.financeManager;
    // @ts-expect-error TS18047
    const filter = `postedDateTime[range]:${yesterdayDate},${tomorrowDate};userID[eq]:${testUsers.spender.ID};expenseTypeID[eq]:${testET.airfareExpenseType.ID}`;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/private",
      queryParams: {
        view: "insights-report",
        filter,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);

    const expenses = _.get(response, "body.items", []);

    expect(expenses).to.have.length(0);
  });

  it("Should include only splits that match filter", async function () {
    ctx.user = testUsers.financeManager;
    // @ts-expect-error TS18047
    const filter = `postedDateTime[range]:${yesterdayDate},${tomorrowDate};userID[eq]:${testUsers.spender.ID};expenseTypeID[eq]:${testET.diningExpenseType.ID}`;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/private",
      queryParams: {
        view: "insights-report",
        filter,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);

    const expenses = _.get(response, "body.items", []);

    expect(expenses).to.have.length(1);

    const splitsThatMatchFilter = expenses[0].splits.filter(
      // @ts-expect-error TS18047
      (split) => split.expenseTypeID === testET.diningExpenseType.ID,
    );
    expect(splitsThatMatchFilter.length).equal(expenses[0].splits.length);
  });

  it("Should include parent expense if splits are in draft", async function () {
    ctx.user = testUsers.financeManager;
    // @ts-expect-error TS18047
    const filter = `postedDateTime[range]:${yesterdayDate},${tomorrowDate};userID[eq]:${testUsers.spender.ID};expenseTypeID[eq]:${testET.fuelExpenseType.ID}`;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/private",
      queryParams: {
        view: "insights-report",
        filter,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);

    const expenses = _.get(response, "body.items", []);

    expect(expenses).to.have.length(1);

    const { expensesWithDraftSplits, expensesWithNotDraftSplits } = expenses.reduce(
      (acc, curr) => {
        if (curr.areSplitsInDraft) {
          acc.expensesWithDraftSplits.push(curr);
        } else {
          acc.expensesWithNotDraftSplits.push(curr);
        }
        return acc;
      },
      {
        expensesWithDraftSplits: [],
        expensesWithNotDraftSplits: [],
      },
    );
    expect(expensesWithDraftSplits).to.have.length(0);
    expect(expensesWithNotDraftSplits).to.have.length(1);

    const draft = expensesWithDraftSplits.filter(
      // @ts-expect-error TS18047
      (expense) => expense.expenseTypeID === testET.fuelExpenseType.ID,
    );
    expect(draft.length).equal(expensesWithDraftSplits.length);

    const notDraft = expensesWithNotDraftSplits[0].splits.filter(
      // @ts-expect-error TS18047
      (split) => split.expenseTypeID === testET.fuelExpenseType.ID,
    );
    expect(notDraft.length).equal(expensesWithNotDraftSplits[0].splits.length);
  });
});
