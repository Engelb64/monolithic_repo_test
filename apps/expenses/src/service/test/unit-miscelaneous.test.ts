import { describe, expect, it } from "vitest";

import { Time } from "@core/common";

import {
  callAPI,
  mockCtx as ctx,
  Expenses,
  ExpenseTypes,
  setup,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("Miscellaneous Scenarios", function () {
  setup();

  it("Should return the requested expense with purpose", async function () {
    const request: any = {
      amount: 100,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.vehicleServicesExpenseType.ID,
      merchantName: "Galactic Empire",
      purpose: "Money savings on the Death Star!",
    };

    let response = await Expenses.create(request, 200);
    expect(response.body.ID).to.exist;
    const expenseID: string = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.ID).to.equal(expenseID);
    expect(response.body.purpose).to.equal(request.purpose);
  });

  it("GET /expenses/v3.0/purposes should return the list of purposes from the most recent expenses", async function () {
    ctx.user = testUsers.spender;
    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/purposes" });
    expect(response.statusCode).to.equal(200);
    expect(response.body.recent.length).to.exist;
    expect(response.body.suggested.length).to.exist;
  });

  it.skip("GET /expenses/v3.0/purposes should return the list of purposes in object structure", async function () {
    ctx.user = testUsers.spender;
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/purposes",
      queryParams: {
        returnobjects: "true",
      },
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body.recentFields.length).to.exist;
    expect(response.body.suggestedFields.length).to.exist;
  });

  it("a spender should not be able to make an invalid request to create expense", async function () {
    const lunchExpenseTypeID = "b27b45f8-c15e-457e-b511-15ebd80f72ed";
    const request = {
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        expenseTypeID: lunchExpenseTypeID,
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
  });

  it("a manually created expense must include an expense type ID", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      merchantName: "Quick E-Mart Gas",
    };
    await Expenses.create(request, 400);

    // @ts-expect-error TS18047
    request.expenseTypeID = testET.fuelExpenseType.ID;
    await Expenses.create(request, 200);
  });

  it("date and time should be converted GMT", async function () {
    const request = {
      amount: 7600,
      dateTime: "2019-01-15T12:00:00-08:00",
      expenseTypeID: ExpenseTypes.find("Dining & Meals").ID,
      isPersonal: false,
      merchantName: "Unit Test Merchant",
    };

    //Create the expense...
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    //Make sure spender can get it by ID.
    response = await Expenses.getByID(expenseID, 200);
    const expense = response.body;
    expect(expense.dateTime).to.equal("2019-01-15T20:00:00.000Z");
    expect(expense.dateTime.endsWith("Z")).to.be.true;
  });
});
