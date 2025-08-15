import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import { callAPI, mockCtx as ctx, Expenses, setup, testET, testUsers } from "./setup-unit-tests";

describe("Expense Search By merchant.name AND spenders Scenarios", function () {
  setup(async () => {
    const requestA: any = {
      merchantName: "Apple Store",
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
    };
    const requestB: any = {
      merchantName: "Apple Store",
      amount: 9900,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "💻",
    };
    const requestC: any = {
      merchantName: "Starbucks Store",
      amount: 750,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "☕️",
    };
    const requestD: any = {
      merchantName: "Starbucks Store",
      amount: 750,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "☕️",
    };
    const requestE: any = {
      merchantName: "Starbucks Store",
      amount: 750,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "☕️",
    };

    const requestF: any = {
      merchantName: "#40-Bellevue Village",
      amount: 100000,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🍪",
    };
    const requestG: any = {
      merchantName: "Dodecki #12 WA",
      amount: 1200,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🛰",
    };

    const fmExpenses = [requestA, requestB, requestC, requestD, requestE, requestF, requestG];

    ctx.user = testUsers.financeManager;
    await Promise.all(fmExpenses.map((r) => Expenses.create(r, 200)));
  });

  it("FM should be able to filter expenses by spender name substring", async function () {
    // If I search for "manage" in Employee, I should get ALL expenses above because every employee has "manage" as part of their string name.
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: 'userFullName[contains]:"manage"' },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(7);

    items.forEach(({ userFullName }) => {
      expect(userFullName.toLowerCase()).to.include("manage");
    });
  });

  it("FM should be able to filter expenses by merchant name whole word in lowercase", async function () {
    // If I search for "store" in Merchant, I should get ALL expenses above because all stores have "store" as part of their string (NOT CASE SENSITIVE)
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:store" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(5);

    items.forEach(({ merchant }) => {
      expect(merchant.name.toLowerCase()).to.include("store");
    });
  });

  it("FM should be able to filter expenses by merchant name 2 words", async function () {
    // If I search for "Apple Store" in merchant, I should only see expenses with "Apple Store" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:Apple Store" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ merchant }) => {
      expect(merchant.name.toLowerCase()).to.include("apple store");
    });
  });

  it("FM should be able to filter expenses by merchant name 2 word parts", async function () {
    // If I search for "apple St" in merchant, I should only see expenses with "Apple St" as part of their string (NOT CASE SENSITIVE)
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:apple St" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ merchant }) => {
      expect(merchant.name.toLowerCase()).to.include("apple st");
    });
  });

  it("FM should be able to filter expenses by merchant name wrong spelling", async function () {
    // If I search for "apple stoe" in merchant, I should NOT get anything returned because none of the merchants have "apple stoe" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:apple stoe" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(0);
  });

  it("FM should be able to filter expenses by merchant name 2 words wrong order", async function () {
    // If I search for "store Apple" in merchant, I should NOT get anything returned because none of the merchants have "store Apple" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:store Apple" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(0);
  });

  it("FM should be able to filter expenses by multiple spender names", async function () {
    // If I search "finance" in Employee and "budget" in Employee, then I should get all expenses because searches in the SAME property are OR statements
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: 'userFullName[contains]:"finance","budget"' },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(7);

    items.forEach(({ userFullName }) => {
      expect(
        userFullName.toLowerCase().includes("finance") ||
          userFullName.toLowerCase().includes("budget"),
      ).to.be.true;
    });
  });

  it("FM should be able to filter expenses by multiple spender names and merchant name part word", async function () {
    // If I search "finance" in Employee and "budget" in Employee and "Starbu" in Merchant, then I should get back all the expenses contain "starbu" in their merchant string AND all expenses contain either "budget" or "finance" in their Employee string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: 'userFullName[contains]:"finance","budget";merchant.name[contains]:Starbu',
      },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(3);

    items.forEach(({ userFullName, merchant }) => {
      expect(
        (userFullName.toLowerCase().includes("finance") ||
          userFullName.toLowerCase().includes("budget")) &&
          merchant.name.toLowerCase().includes("starbu"),
      ).to.be.true;
    });
  });

  it("FM should be able to filter expenses by spender name and multiple merchant name substrings", async function () {
    // If I search "finance" in Employee and "budget" in Employee and "Starbu" in Merchant and "app" in merchant, then I should get back ALL expenses because all the expenses contain either "starbu" or "app" in their merchant string AND all expenses contain either "budget" or "finance" in their Employee string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: 'userFullName[contains]:"finance","budget";merchant.name[contains]:"Starbu","app"',
      },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(5);

    items.forEach(({ userFullName, merchant }) => {
      expect(
        (userFullName.toLowerCase().includes("finance") ||
          userFullName.toLowerCase().includes("budget")) &&
          (merchant.name.toLowerCase().includes("starbu") ||
            merchant.name.toLowerCase().includes("app")),
      ).to.be.true;
    });
  });

  it("FM should be able to filter expenses by merchant name special charcter", async function () {
    // If I search "#" in Merchant, then I should get back all expenses with that symbol
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:#" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ merchant }) => {
      expect(merchant.name.toLowerCase()).to.include("#");
    });
  });

  it("FM should be able to filter expenses by merchant name subscting special charcters and numbers", async function () {
    // If I search "#40-" in Merchant, then I should get back "#40-Bellevue Village" expense
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "merchant.name[contains]:#40-" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(1);

    items.forEach(({ merchant }) => {
      expect(merchant.name.toLowerCase()).to.include("#40-");
    });
  });
});
