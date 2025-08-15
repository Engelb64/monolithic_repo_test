import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TravelDataUtils } from "@core/center-sdk";
import { Time } from "@core/common";
import { fake } from "@core/fake-data";

import {
  callAPI,
  mockCtx as ctx,
  Expenses,
  setup,
  setupExpensesWithTrips,
  testET,
  testUsers,
} from "./setup-unit-tests";

const backupUser = structuredClone(ctx.user);

describe("Trips related endpoint", { sequential: true }, () => {
  let getBookingByExpenseIDStub;
  let createBookingStub;

  setup(setupExpensesWithTrips);

  beforeEach(() => {
    getBookingByExpenseIDStub = vi.spyOn(TravelDataUtils, "getBookings");
    createBookingStub = vi.spyOn(TravelDataUtils, "createBooking");
  });

  afterEach(() => {
    // do NOT restore everything here. The setup() function mocks FeatureTogglesV2 but only in beforeAll() not beforeEach()
    // sinon.restore();
    getBookingByExpenseIDStub.mockRestore();
    createBookingStub.mockRestore();
    ctx.user = backupUser;
  });

  it("Should return trips related expenses", async function () {
    ctx.user = testUsers.financeManager;
    const firstTripID = "75d28f55-17be-42a5-8352-4d7afa790d03";
    const secondTripID = "9647b7d9-4108-4f0a-821e-83cf3046d660";
    const request = {
      httpMethod: "POST",
      url: "/v3.0/trips/private",
      body: {
        tripsIds: [firstTripID, secondTripID],
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    const expenses = response.body;
    const first = expenses[firstTripID];
    expect(first).to.have.keys(["ID", "expenseCount", "spent", "statuses", "bookingTypes"]);
    expect(first.expenseCount).to.be.a("number").that.equals(2);
    expect(first.spent).to.be.a("number").that.equals(1090);
    const submittedStatus = first.statuses.find((st) => st === "submitted");
    const readyToSubmitStatus = first.statuses.find((st) => st === "readyToSubmit");
    expect(submittedStatus).equals("submitted");
    expect(readyToSubmitStatus).equals("readyToSubmit");

    const second = expenses[secondTripID];
    expect(second).to.have.keys(["ID", "expenseCount", "spent", "statuses", "bookingTypes"]);
    expect(second.expenseCount).to.be.a("number").that.equals(1);
    expect(second.spent).to.be.a("number").that.equals(500);
    expect(second.statuses[0]).equals("submitted");
  });

  it("Should return error if tripsIds does not exist", async function () {
    ctx.user = testUsers.financeManager;
    const request = {
      httpMethod: "POST",
      url: "/v3.0/trips/private",
      body: {},
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. No trips ids are specified");
  });

  it("Should return error if tripsIds has wrong type", async function () {
    ctx.user = testUsers.financeManager;
    const request = {
      httpMethod: "POST",
      url: "/v3.0/trips/private",
      body: {
        tripsIds: "test",
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. Trips ids should be an array");
  });

  it("Should create booking for expense", async () => {
    ctx.user = testUsers.financeManager;
    let request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Quick E-Mart Gas",
      purpose: "Gas",
      isTransactionSettled: true,
      isOOP: true,
    };

    getBookingByExpenseIDStub.mockResolvedValue(null);

    const response: any = await Expenses.create(request, 200);
    expect(response?.body?.ID, "expense-create should succeed").to.exist;
    const { ID, orgID } = response.body;

    createBookingStub.mockResolvedValue({
      ID: fake.cid.ID(),
      orgID,
      expenseID: ID,
      type: "unknown",
    });

    request = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/booking",
      pathParams: { expenseID: ID },
    };

    const { statusCode, body } = await callAPI(request);
    expect(statusCode, "create-expense-booking should succeed").to.equal(200);
    expect(body, "create-expense-booking should return a valid body").to.exist;
    expect(body.fields.travel, "expected travel to exist").to.exist;
    expect(body.fields.travel.isBooking, "expected isBooking to be true").to.be.true;
    expect(body.fields.forex, "expected forex to exist").to.exist;
    expect(body.fields.forex.amountRaw, `expected amountRaw to be ${request.amount}`).to.equal(
      request.amount,
    );
    await Expenses.delete(ID, 204);

    getBookingByExpenseIDStub.mockRestore();
    createBookingStub.mockRestore();
  });

  it("Should fail if expense id is missed", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/booking",
      pathParams: { expenseID: null },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. expenseID was not defined");
  });

  it("Should fail if expense id is incorrect", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/{expenseID}/booking",
      pathParams: { expenseID: "some-expense-id" },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(404);
    expect(response.body.errorMessage).to.equal(
      "Not found. expense with expenseID some-expense-id was not found",
    );
  });
});
