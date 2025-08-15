import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import allExpenseTypes from "../expense-types.json";
import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  expectItemsSortedByPostedDateTime,
  ExpensePolicies,
  Expenses,
  setup,
  setupExpenses,
  setupExpensesWithTrips,
  testET,
  testPolicies,
  testUsers,
} from "./setup-unit-tests";

function expectExpensesToNotHaveValue(expenses, path: string, value: any) {
  expenses.forEach((expense) => {
    if (_.includes(path, "flags") && _.isEmpty(expense.flags) === false) {
      expense.flags.forEach((flag) => {
        const expenseValue = _.get(flag, path.slice(path.indexOf(".") + 1));
        expect(expenseValue).to.not.equal(value);
      });
    } else {
      const expenseValue = _.get(expense, path);
      expect(expenseValue).to.not.equal(value);
    }
  });
}

function expectExpensesToHaveValue(expenses, path: string, value: any) {
  let haveValue = false;
  expenses.forEach((expense) => {
    if (_.includes(path, "flags") && _.isEmpty(expense.flags) === false) {
      expense.flags.forEach((flag) => {
        const expenseValue = _.get(flag, path.slice(path.indexOf(".") + 1));
        if (_.isEqual(expenseValue, value)) {
          haveValue = true;
        }
      });
    } else {
      const expenseValue = _.get(expense, path);
      if (_.isEqual(expenseValue, value)) {
        haveValue = true;
      }
    }
  });

  expect(haveValue).to.equal(true);
}

function expectMinimumCount(response, count) {
  Expect.paginatedResponse(response);
  expect(response.body.items).to.have.length.greaterThan(count - 1);
}

async function checkSearchByTripID(tripId: string) {
  const request: any = {
    httpMethod: "GET",
    url: "/v3.0",
    queryParams: {
      filter: `fields.travel.tripID[eq]:${tripId}`,
      withoutcheckroles: true,
    },
  };
  const response = await callAPI(request);
  expectExpensesToHaveValue(response.body.items, "fields.travel.tripID", tripId);
  return Promise.resolve();
}

describe("Expense Search Basic Scenarios", function () {
  let newExpenseTypeID;
  setup(async () => {
    const expenseID = await setupExpenses();
    newExpenseTypeID = "a5764857-ae35-34dc-8f25-a9c9e73aa898";
    const newExpenseTypeName = "Vehicle,Services";
    allExpenseTypes.push({
      ID: newExpenseTypeID,
      name: newExpenseTypeName,
      // @ts-expect-error TS2345
      mccs: ["1234", "9876"],
    });

    await Expenses.update(
      expenseID,
      { expenseTypeID: newExpenseTypeID, expenseTypeName: newExpenseTypeName },
      200,
    );

    const requestE: any = {
      merchantName: "test",
      customFields: {
        seller: "Starbucks Store",
      },
      amount: 750,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "☕️",
    };
    const requestH: any = {
      merchantName: "test",
      customFields: {
        seller: "40 Bellevue Village",
      },
      amount: 100000,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.vehicleServicesExpenseType.ID,
      purpose: "🍪",
    };

    const fmExpenses = [requestE, requestH];

    ctx.user = testUsers.financeManager;
    await Promise.all(fmExpenses.map((r) => Expenses.create(r, 200)));
  });

  it("FM should be able to get a list of all unfiltered expenses in a paginated response", async function () {
    ctx.user = testUsers.financeManager;
    const response = await callAPI({ httpMethod: "GET", url: "/v3.0" });
    Expect.paginatedResponse(response);
    expectItemsSortedByPostedDateTime(response.body.items, true);
  });

  it("FM should be able to filter expenses even if value is in array of items", async function () {
    ctx.user = testUsers.financeManager;

    // Create expense with policy violation
    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 800,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });
    let response: any = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);
    const policyResponse = await ExpensePolicies.create(testPolicies.flagPolicy, 200);
    const mappingResponse = await ExpensePolicies.createMapping({
      expenseTypeID: expense.expenseTypeID,
      policyID: policyResponse.body.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });
    try {
      await Expenses.update(expense.ID, { amount: 990 }, 200);
      response = await Expenses.getByID(expense.ID, 200);
      expect(response.body.flags.length).to.equal(1);
    } finally {
      await ExpensePolicies.deleteMapping(mappingResponse.body.ID, 204);
      await ExpensePolicies.delete(policyResponse.body.ID, 204);
    }

    // Verify policy violation flags
    await Expenses.getByStatus("submitted");
    await Expenses.getByStatus("approved");
    await Expenses.getByStatus("rejected");
    await Expenses.getByStatus("approved,rejected");

    let request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { limit: -1, filter: "flags.group.type[neq]:policyViolation" },
    };
    response = await callAPI(request);

    expectExpensesToNotHaveValue(response.body.items, "flags.group.type", "policyViolation");

    request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { limit: -1, filter: "flags.group.type[eq]:policyViolation" },
    };
    response = await callAPI(request);

    expectExpensesToHaveValue(response.body.items, "flags.group.type", "policyViolation");
  });

  it("FM should be able to filter expenses", async function () {
    ctx.user = testUsers.financeManager;
    await Expenses.getByStatus("submitted");
    await Expenses.getByStatus("approved");
    await Expenses.getByStatus("rejected");
    await Expenses.getByStatus("approved,rejected");

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        personal: true,
        filter: "amount[range]:10,15000;merchant.name[contains]:Arco",
      },
    };
    let response = await callAPI(request);
    expectMinimumCount(response, 0);

    request.queryParams.personal = false;
    response = await callAPI(request);
    expectMinimumCount(response, 1);
  });

  it("FM should be able to filter on expenses of a specified user", async function () {
    ctx.user = testUsers.financeManager;

    const otherUser = testUsers.spender;
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { userid: otherUser.ID },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(otherUser.ID);
    });
  });

  it("CR should be able to filter on expenses of a specified user", async function () {
    ctx.user = testUsers.root;

    const otherUser = testUsers.spender;

    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { orgid: otherUser.orgID, userid: otherUser.ID },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(otherUser.ID);
    });
  });

  it("FM should be able to search for expense types with comma as one item...", async function () {
    ctx.user = testUsers.financeManager;
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: 'expenseTypeName[contains]:"Vehicle,Ser"' },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    items.forEach((item) => {
      expect(item.expenseTypeID).to.equal(newExpenseTypeID);
    });
  });

  it("FM should be able to search for expense types with comma as multiple...", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "expenseTypeName[contains]:Vehicle,Services" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    items.forEach((item) => {
      expect(item.expenseTypeID).to.be.oneOf([
        newExpenseTypeID,
        testET.vehicleServicesExpenseType?.ID,
      ]);
    });
  });

  it("FM should be able to search for expense types with comma...", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: 'expenseTypeName[contains]:"Vehicle Services"' },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    items.forEach((item) => {
      expect(item.expenseTypeID).to.equal(testET.vehicleServicesExpenseType?.ID);
    });
  });

  it("Traveler should be able to filter expenses by tripID", async function () {
    await setupExpensesWithTrips({ isOOP: true });
    ctx.user = testUsers.traveler;
    await checkSearchByTripID("75d28f55-17be-42a5-8352-4d7afa790d03");
  });

  it("Traveler and IV should be able to filter expenses by tripID", async function () {
    await setupExpensesWithTrips({ isOOP: true });
    ctx.user = testUsers.travelerAndIV;
    await checkSearchByTripID("75d28f55-17be-42a5-8352-4d7afa790d03");
  });

  it("Travel Manager should be able to filter expenses by tripID", async function () {
    ctx.user = testUsers.travelManager;
    await checkSearchByTripID("9647b7d9-4108-4f0a-821e-83cf3046d660");
  });

  it("Travel Arranger should be able to filter expenses by tripID", async function () {
    ctx.user = testUsers.travelArranger;
    await checkSearchByTripID("75d28f55-17be-42a5-8352-4d7afa790d03");
  });

  it("Traveler should not be able to filter expenses by tripID with query params withoutcheckroles=false", async function () {
    const tripId = "75d28f55-17be-42a5-8352-4d7afa790d05";
    await setupExpensesWithTrips({ isOOP: true });
    ctx.user = testUsers.travelerAndIV;
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: `fields.travel.tripID[eq]:${tripId}`,
        withoutcheckroles: false,
      },
    };
    const response = await callAPI(request);
    expect(response.body.items.length).to.equal(0);
    return Promise.resolve();
  });
  it("Traveler should not be able to filter expenses by tripID without withoutcheckroles params", async function () {
    const tripId = "75d28f55-17be-42a5-8352-4d7afa790d05";
    await setupExpensesWithTrips({ isOOP: true });
    ctx.user = testUsers.travelerAndIV;
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: `fields.travel.tripID[eq]:${tripId}`,
      },
    };
    const response = await callAPI(request);
    expect(response.body.items.length).to.equal(0);
    return Promise.resolve();
  });
});
