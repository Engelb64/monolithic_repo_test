import _ from "lodash";
import { describe, expect, it } from "vitest";

import { RoleCode, Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  Expenses,
  setup,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("Expense delegate", function () {
  setup();

  it("GET /v3.0/{expenseID}?delegateof=<spender> should return expenses of impersonated user to expense delegate", async function () {
    ctx.user = testUsers.spender;
    const createRequest: any = {
      amount: 4500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      notes: "These are my notes.",
      purpose: "I need petro!",
    };
    const createResponse = await Expenses.create(createRequest, 200);
    const expenseID = createResponse.body.ID;

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID },
      queryParams: {},
    };

    const oldResponse = await callAPI(request);
    expect(oldResponse.statusCode).to.equal(200);

    ctx.user = testUsers.expenseDelegate;
    const newResponse = await callAPI(request);
    expect(newResponse.statusCode).to.equal(404);

    request.queryParams.delegateof = testUsers.spender.ID;
    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(JSON.stringify(response.body)).to.equal(JSON.stringify(oldResponse.body));
    expect(JSON.stringify(response.body)).to.not.equal(JSON.stringify(newResponse.body));
  });

  it("GET /v3.0/me?delegateof=<spender> should return expenses of impersonated user to expense delegate", async function () {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    ctx.user = testUsers.spender;
    const createRequest: any = {
      amount: 4500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      notes: "These are my notes.",
      purpose: "I need petro!",
    };
    await Expenses.create(createRequest, 200);

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        useelastic: "true",
      },
    };

    const oldResponse = await callAPI(request);
    expect(oldResponse.statusCode).to.equal(200);
    Expect.paginatedResponse(oldResponse);

    ctx.user = testUsers.expenseDelegate;
    const newResponse = await callAPI(request);
    expect(newResponse.statusCode).to.equal(200);
    Expect.paginatedResponse(newResponse);

    request.queryParams.delegateof = testUsers.spender.ID;
    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    Expect.paginatedResponse(response);

    expect(JSON.stringify(response.body.items)).to.equal(JSON.stringify(oldResponse.body.items));
    expect(JSON.stringify(response.body.items)).to.not.equal(
      JSON.stringify(newResponse.body.items),
    );
  });

  it("GET /v3.0/me?delegateof=<spender> should return 403 when testUsers.expenseDelegate role is not present", async function () {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        delegateof: testUsers.spender.ID,
      },
    };

    ctx.user = _.cloneDeep(testUsers.expenseDelegate);
    ctx.user.roles = [RoleCode.SP];
    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(403);
  });

  it("GET /v3.0/me?delegateof=<spender> should return 403 when impersonated user is not in the delegateOf list in delegate profile", async function () {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        delegateof: testUsers.spender.ID,
      },
    };

    ctx.user = testUsers.expenseDelegate;
    ctx.user.delegateOf = [
      {
        ID: testUsers.financeManager.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(403);
  });

  it("GET /v3.0/me?delegateof=<spender> should return 404 when impersonated user not found", async function () {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    const userID = Utils.newID();

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        delegateof: userID,
      },
    };

    ctx.user = testUsers.expenseDelegate;
    ctx.user.delegateOf = [
      {
        ID: userID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(404);
  });

  it("GET /v3.0/me?delegateof=<spender> should return 400 when impersonated user is not a spender", async function () {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        delegateof: testUsers.financeManager.ID,
      },
    };

    ctx.user = testUsers.expenseDelegate;
    ctx.user.delegateOf = [
      {
        ID: testUsers.financeManager.ID,
        firstName: testUsers.financeManager.firstName,
        lastName: testUsers.financeManager.lastName,
      },
    ];

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
  });

  it("expense delegate should undo submit expense after submitting", async function () {
    ctx.user = testUsers.spender;
    //Create a dining expense...
    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5813",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    let expense = response.body.items[0]!;

    await Expenses.update(
      expense.ID,
      {
        purpose: "Test undo",
      },
      200,
    );
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense.status).to.equal("submitted");
    ctx.user = testUsers.expenseDelegate;
    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];
    await Expenses.updateStatus(expense.ID, "unsubmitted", 200);
    ctx.user = testUsers.spender;
    ctx.user.delegateOf = [];
    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense.status).to.equal("readyToSubmit");
  });

  it("GET /v3.0/me?expensesFor=<spender1,spender2> should return correct expenses", async () => {
    const statuses =
      "pendingSettlement,unsubmitted,readyToSubmit,submitted,approved,rejected,locked,posted";

    ctx.user = testUsers.expenseDelegate;

    const request1: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
      },
    };

    const response1 = await callAPI(request1);
    expect(response1.statusCode).to.equal(200);
    expect(response1.body.items.length).to.equal(0);

    const request2: any = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: {
        limit: 25,
        status: statuses,
        expensesFor: testUsers.spender.ID,
      },
    };

    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];

    const response2 = await callAPI(request2);
    expect(response2.statusCode).to.equal(200);
    expect(response2.body.items.length).to.equal(3);
  });
});
