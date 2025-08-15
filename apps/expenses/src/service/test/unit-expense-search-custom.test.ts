import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import { callAPI, mockCtx as ctx, Expenses, setup, testET, testUsers } from "./setup-unit-tests";

describe("Expense Search By Custom Field Scenarios", function () {
  setup(async () => {
    const requestA: any = {
      merchantName: "test",
      customFields: {
        seller: "Apple Store",
      },
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
    };
    const requestB: any = {
      merchantName: "test",
      customFields: {
        seller: "Apple Store",
      },
      amount: 9900,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "💻",
    };
    const requestC: any = {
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
    const requestD: any = {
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

    const requestF: any = {
      merchantName: "test",
      customFields: {
        seller: "#40-Bellevue Village",
      },
      amount: 100000,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🍪",
    };
    const requestG: any = {
      merchantName: "test",
      customFields: {
        seller: "Dodecki #12 WA",
      },
      amount: 1200,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🛰",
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

    const fmExpenses = [
      requestA,
      requestB,
      requestC,
      requestD,
      requestE,
      requestF,
      requestG,
      requestH,
    ];

    ctx.user = testUsers.financeManager;
    const fmResponses = await Promise.all(fmExpenses.map((r) => Expenses.create(r, 200)));
    await Promise.all(
      fmExpenses.map(({ customFields }, i) =>
        // @ts-expect-error TS2532
        Expenses.update(fmResponses[i].body.ID, { customFields }, 200),
      ),
    );
  });

  it("FM should be able to filter expenses by custom list field whole word in lowercase", async function () {
    // If I search for "store" in customFields.seller, I should get ALL expenses above because all expenses have "store" as part of their string (NOT CASE SENSITIVE)
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:store" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(5);

    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("store");
    });
  });

  it("FM should be able to filter expenses by custom list field 2 words", async function () {
    // If I search for "Apple Store" in customFields.seller, I should only see expenses with "Apple Store" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:Apple Store" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("apple store");
    });
  });

  it("FM should be able to filter expenses by custom list field 2 word parts", async function () {
    // If I search for "apple St" in customFields.seller, I should only see expenses with "Apple St" as part of their string (NOT CASE SENSITIVE)
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:apple St" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("apple st");
    });
  });

  it("FM should be able to filter expenses by custom list field wrong spelling", async function () {
    // If I search for "apple stoe" in customFields.seller, I should NOT get anything returned because none of them has "apple stoe" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:apple stoe" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(0);
  });

  // TODO: Use match_phrase + charaster analyzer instead of query_string
  it.skip("FM should be able to filter expenses by custom list field 2 words wrong order", async function () {
    // If I search for "store Apple" in customFields.seller, I should NOT get anything returned because none of them has "store Apple" as part of their string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:store Apple" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.length(0);
  });

  it("FM should be able to filter expenses by multiple spender names and custom list field part word", async function () {
    // If I search "finance" in Employee and "budget" in Employee and "Starbu" in customFields.seller, then I should get back all the expenses contain "starbu" in their customFields.seller string AND all expenses contain either "budget" or "finance" in their Employee string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: 'userFullName[contains]:"finance","budget";customFields.seller[contains]:Starbu',
      },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(3);

    items.forEach(({ userFullName, customFields }) => {
      expect(
        (userFullName.toLowerCase().includes("finance") ||
          userFullName.toLowerCase().includes("budget")) &&
          customFields?.seller.toLowerCase().includes("starbu"),
      ).to.be.true;
    });
  });

  it("FM should be able to filter expenses by multiple spender names and multiple custom list field values", async function () {
    // If I search "finance" in Employee and "budget" in Employee and "Starbu" in customFields.seller and "app" in customFields.seller, then I should get back ALL expenses because all the expenses contain either "starbu" or "app" in their customFields.seller string AND all expenses contain either "budget" or "finance" in their Employee string
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter:
          'userFullName[contains]:"finance","budget";customFields.seller[contains]:"Starbu","app"',
      },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    expect(items).to.have.lengthOf(5);

    items.forEach(({ userFullName, customFields }) => {
      expect(
        (userFullName.toLowerCase().includes("finance") ||
          userFullName.toLowerCase().includes("budget")) &&
          (customFields?.seller.toLowerCase().includes("starbu") ||
            customFields?.seller.toLowerCase().includes("app")),
      ).to.be.true;
    });
  });

  // TODO: Use match_phrase + charaster analyzer instead of query_string
  it("FM should be able to filter expenses by custom list field special character", async function () {
    // If I search "#" in customFields.seller, then I should get back all expenses with that symbol
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:#" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(2);

    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("#");
    });
  });

  // TODO: Use match_phrase + charaster analyzer instead of query_string
  it("FM should be able to filter expenses by custom list field substring special characters and numbers", async function () {
    // If I search "#40-" in customFields.seller, then I should get back "#40-Bellevue Village" expense
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { filter: "customFields.seller[contains]:#40-" },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;

    expect(items).to.have.lengthOf(1);

    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("#40-");
    });
  });
});

describe("Expense Search By Custom Field - filter expenses case-insensitively", function () {
  setup(async () => {
    const requestA: any = {
      merchantName: "test",
      customFields: {
        seller: "List item 1",
      },
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
      status: "submitted",
      isTransactionSettled: true,
      currentApprover: {
        user: {
          fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };

    const requestB: any = {
      merchantName: "test",
      customFields: { seller: "List item 2" },
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
      status: "submitted",
      isTransactionSettled: true,
      currentApprover: {
        user: {
          fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };
    ctx.user = testUsers.financeManager;
    const expenseRequests = [requestA, requestB];
    const expenseResponses = await Promise.all(expenseRequests.map((r) => Expenses.create(r, 200)));
    await Promise.all(
      expenseRequests.map(({ customFields }, i) =>
        // @ts-expect-error TS2532
        Expenses.update(expenseResponses[i].body.ID, { customFields }, 200),
      ),
    );
  });
  const filterValue = "List item";
  const mocks = {
    upperCase: filterValue.toUpperCase(),
    lowerCase: filterValue.toLowerCase(),
  };

  it("Should filter expenses custom list field by lowercase value", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: `customFields.seller[contains]:${mocks.lowerCase};isTransactionSettled[eq]:true;status[eq]:unsubmitted;`,
      },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include(mocks.lowerCase);
    });
  });

  it("Should filter expenses custom list field by uppercase value", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: `customFields.seller[contains]:${mocks.upperCase};isTransactionSettled[eq]:true;status[eq]:unsubmitted;`,
      },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toUpperCase()).to.include(mocks.upperCase);
    });
  });
});

describe("Expense Search By Custom Field - filter expenses splits", function () {
  setup(async () => {
    const requestA: any = {
      merchantName: "test",
      customFields: {
        seller: "Yes",
      },
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
      status: "submitted",
      isTransactionSettled: true,
      currentApprover: {
        user: {
          fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };

    const requestB: any = {
      merchantName: "test",
      customFields: { seller: "No", airlines_123: "Yes" },
      amount: 66600,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "🖥",
      status: "submitted",
      isTransactionSettled: true,
      currentApprover: {
        user: {
          fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
          ID: testUsers.approver1.ID,
        },
      },
    };
    ctx.user = testUsers.financeManager;
    const expenseRequests = [requestA, requestB];
    await Promise.all(expenseRequests.map((r) => Expenses.create(r, 200)));
  });

  it("Should filter expenses custom list by its own property and value, and not by the values of other custom fields.", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter: "customFields.seller[contains]:Yes;",
      },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    expect(items).to.have.lengthOf(1); // should only return 1 expense despite airlines_123 having "Yes" value
    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("yes");
      expect(customFields?.airlines_123.toLowerCase()).to.not.include("yes"); // should not include airlines_123
    });
  });

  it("Should filter expenses custom list with other filter parameters and match substring value", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter:
          "customFields.seller[contains]:es;status[eq]:unsubmitted;isTransactionSettled[eq]:true",
      },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    expect(items).to.have.lengthOf(1);
    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("yes");
      expect(customFields?.airlines_123.toLowerCase()).to.not.include("yes");
    });
  });

  it("Should filter expenses custom list with other filter parameters and match substring value", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter:
          "customFields.seller[contains]:ye;status[eq]:unsubmitted;isTransactionSettled[eq]:true",
      },
    };
    const response = await callAPI(request);
    Expect.paginatedResponse<IExpense>(response);
    const { items } = response.body;
    expect(items).to.have.lengthOf(1);
    items.forEach(({ customFields }) => {
      expect(customFields?.seller.toLowerCase()).to.include("yes");
      expect(customFields?.airlines_123.toLowerCase()).to.not.include("yes");
    });
  });
});
