import { beforeAll, describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { RoleCode, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { NextExpensesRequestPage, type NextExpenseIDsRequestParams } from "../Types";
import {
  callAPI,
  mockCtx as ctx,
  Expenses,
  setup,
  setupExpenses,
  setupRejectedAndApprovedExpenses,
  testUsers,
} from "./setup-unit-tests";

function expectItemsSortedByTransactionDateTime(items, oldestToNewest = true) {
  let lastDateTime = null;
  items.forEach((expense) => {
    if (lastDateTime) {
      if (oldestToNewest) expect(expense.dateTime <= lastDateTime).to.be.true;
      else expect(expense.dateTime >= lastDateTime).to.be.true;
    }

    lastDateTime = expense.dateTime;
  });
}

describe("GET Me Scenarios", function () {
  setup(setupExpenses);

  it("GET /expenses/v3.0/me should return expenses for just the calling user", async function () {
    ctx.user = testUsers.spender;

    const request = { httpMethod: "GET", url: "/v3.0/me" };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    expectItemsSortedByTransactionDateTime(response.body.items, true);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
    });
  });

  it("GET /expenses/v3.0/me should return expenses for just the calling user (asc sorting)", async function () {
    ctx.user = testUsers.spender;

    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { sort: "dateTime|asc" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    expectItemsSortedByTransactionDateTime(response.body.items, false);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
    });
  });

  it("GET /expenses/v3.0/me should return expenses for just the calling user (asc sorting firstName)", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { sort: "firstName|asc" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    response.body.items.forEach((expense) => {
      expect(expense.userFirstName).to.equal("Spender");
      expect(expense.userLastName).to.equal("Dudette"); // Dudette Spender user full name
    });
  });

  it("GET /expenses/v3.0/me should return expenses for just the calling user (desc sorting firstName)", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { sort: "firstName|desc" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    response.body.items.forEach((expense) => {
      expect(expense.userFirstName).to.equal("Spender");
      expect(expense.userLastName).to.equal("Dudette"); // Dudette Spender user full name
    });
  });

  it("GET /expenses/v3.0/me should return expenses for just the calling user (asc sorting lastName)", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { sort: "lastName|asc" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    response.body.items.forEach((expense) => {
      expect(expense.userFirstName).to.equal("Spender");
      expect(expense.userLastName).to.equal("Dudette"); // Dudette Spender user full name
    });
  });

  it("GET /expenses/v3.0/me should return expenses for just the calling user (desc sorting lastName)", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { sort: "lastName|desc" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    // the following tests aren't useful unless we have multiple entries
    expect(response.body.items.length).to.be.gt(1);
    response.body.items.forEach((expense) => {
      expect(expense.userFirstName).to.equal("Spender");
      expect(expense.userLastName).to.equal("Dudette"); // Dudette Spender user full name
    });
  });

  it("GET /expenses/v3.0/me should return all unsubmitted expenses", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { status: "unsubmitted" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items.length).to.be.gt(0);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(expense.status).to.equal("unsubmitted");
    });
  });

  it("GET /expenses/v3.0/me should return all unsubmitted expenses with filter by merchant.name", async function () {
    ctx.user = testUsers.spender;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: { status: "unsubmitted", filter: "merchant.name[contains]:Arco" },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items.length).to.be.gt(0);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(expense.status).to.equal("unsubmitted");
      expect(expense.merchant.name).to.equal("Arco");
    });
  });

  it("GET /expenses/v3.0/me should return all unsubmitted expenses with filter by costCenterName", async function () {
    ctx.user = testUsers.spender;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: { status: "unsubmitted", filter: "costCenterName[contains]:Company" },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items.length).to.be.gt(0);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(expense.status).to.equal("unsubmitted");
      expect([expense, ...(expense.splits ?? [])].map((split) => split.costCenterName)).to.include(
        "Company",
      );
    });
  });

  it("GET /expenses/v3.0/me should return all expenses submitted", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { status: "submitted" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items.length).to.be.gt(0);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(expense.status).to.equal("submitted");
    });
  });

  it("GET /expenses/v3.0/me should return all expenses ready to be submitted", async function () {
    ctx.user = testUsers.spender;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: { status: "readyToSubmit" },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(expense.status).to.equal("readyToSubmit");
    });
  });

  it("GET /expenses/v3.0/me should return all expenses if given multiple status", async function () {
    ctx.user = testUsers.spender;
    const statuses = ["unsubmitted", "submitted"];
    const request = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: { status: statuses.join() },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items).to.have.length.greaterThan(0);
    response.body.items.forEach((expense) => {
      expect(expense.userID).to.equal(testUsers.spender.ID);
      expect(statuses).to.include(expense.status);
    });
  });

  describe.skip("Load Next Expenses on Expense Hub", function () {
    const queryParams = { status: "readyToSubmit" };
    let expenses: IExpense[] = [];

    beforeAll(async () => {
      ctx.user = testUsers.spender;
      const statuses = ["unsubmitted", "submitted"];
      const request = { httpMethod: "GET", url: "/v3.0/me", queryParams };
      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      expenses = response.body.items;
      expect(expenses).to.have.lengthOf(4);
      expenses.forEach((expense) => {
        expect(expense.userID).to.equal(testUsers.spender.ID);
        expect(statuses).to.include(expense.status);
      });
    });

    it("should return next expense", async function () {
      const firstExpenseID = expenses[0]!.ID;
      const secondExpenseID = expenses[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.MyExpenses,
        limit: 1,
        searchParams: queryParams,
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should return correct amount of next expenses", async function () {
      const firstExpenseID = expenses[0]!.ID;
      const nextExpenseIDs = expenses.slice(1).map(({ ID }) => ID);

      const limit = 3;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.MyExpenses,
        limit: 1,
        searchParams: queryParams,
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body).to.have.lengthOf(limit);
      response.body.forEach(({ ID }, index) => expect(ID).to.equal(nextExpenseIDs[index]));
    });

    it("should not return next expense for last expense", async function () {
      const lastExpenseID = expenses[3]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: lastExpenseID,
        pageName: NextExpensesRequestPage.MyExpenses,
        limit: 1,
        searchParams: queryParams,
      };

      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body).to.have.lengthOf(0);
    });

    it("should return expty response for non-existing expense", async function () {
      const wrongExpenseID = Utils.newID();

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: wrongExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: "fm-inreview",
        },
      };
      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body).to.have.lengthOf(0);
    });
  });

  it("GET /expenses/v3.0/me should return rejected and readyToPost+rejectedDateTime expenses", async function () {
    await setupRejectedAndApprovedExpenses({ isOOP: true });
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { status: "rejected" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items).to.have.length.above(0);

    const rejectedExpense = response.body.items.find((expense) => expense.status === "rejected");
    expect(rejectedExpense).to.exist;
    const readyToPostExpense = response.body.items.find(
      (expense) => expense.status === "readyToPost",
    );
    expect(readyToPostExpense).to.exist;
    expect(readyToPostExpense?.rejectedDateTime).to.exist;
  });

  it("GET /expenses/v3.0/me should return approved and readyToPost+approvedDateTime expenses", async function () {
    ctx.user = testUsers.spender;
    const request = { httpMethod: "GET", url: "/v3.0/me", queryParams: { status: "approved" } };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    expect(response.body.items).to.have.length.above(0);

    const rejectedExpense = response.body.items.find((expense) => expense.status === "approved");
    expect(rejectedExpense).to.exist;
    const readyToPostExpense = response.body.items.find(
      (expense) => expense.status === "readyToPost",
    );
    expect(readyToPostExpense).to.exist;
    expect(readyToPostExpense?.approvedDateTime).to.exist;
  });

  it("GET /expenses/v3.0/me should return submitted and readyToSubmit expenses", async function () {
    ctx.user = testUsers.spender;
    const request = {
      httpMethod: "GET",
      url: "/v3.0/me",
      queryParams: { status: "submitted,readyToSubmit" },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);

    const expectedStatuses = new Set(["submitted", "readyToSubmit"]);
    response.body.items.forEach((expense) => {
      expect(expectedStatuses.has(expense.status)).to.be.true;
    });
  });
});
