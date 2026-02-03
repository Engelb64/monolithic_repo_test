import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { RoleCode, Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { NextExpensesRequestPage, ViewName, type NextExpenseIDsRequestParams } from "../Types";
import {
  callAPI,
  mockCtx as ctx,
  expectItemsSortedByKey,
  expectItemsSortedByPostedDateTime,
  Expenses,
  getExpenseLabelByKey,
  setup,
  setupBase,
  setupExpenses,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("Expense Tabs Tests", { sequential: true, concurrent: false }, () => {
  setup(setupExpenses);
  afterEach(() => {
    ctx.user = testUsers.spender;
  });

  describe("Expense Tabs (GET expenses)", () => {
    it("Should get expenses for Expense Hub > Unsubmitted", async () => {
      ctx.user = testUsers.financeManager;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          limit: 25,
          status: "unsubmitted,pendingSettlement,readyToSubmit",
        },
      });
      Expect.paginatedResponse(response);
      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("Should get expenses for Expense Hub > In Review", async () => {
      ctx.user = testUsers.financeManager;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          limit: 25,
          status: "submitted",
        },
      });
      Expect.paginatedResponse(response);
      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("Should get expenses for Expense Hub > Reviewed", async () => {
      ctx.user = testUsers.financeManager;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          limit: 25,
          status: "approved,rejected",
          statusOop: "approved,rejected",
        },
      });
      Expect.paginatedResponse(response);
      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("Should get expenses for Expense Hub > Archived", async () => {
      ctx.user = testUsers.financeManager;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          limit: 25,
          status: "readyToPost",
        },
      });
      Expect.paginatedResponse(response);
      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("Should get expenses for Expense Hub > All", async () => {
      ctx.user = testUsers.financeManager;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          limit: 25,
          status:
            "unsubmitted,pendingSettlement,approved,submitted,readyToSubmit,rejected,readyToPost",
        },
      });
      Expect.paginatedResponse(response);
      expectItemsSortedByPostedDateTime(response.body.items, true);
    });
  });

  describe("Expense Tabs (GET view)", () => {
    afterEach(() => {
      ctx.user = testUsers.spender;
    });
    afterAll(async () => {
      await setupBase();
      await setupExpenses();
    });

    it("should fail for Spender trying to access FM views", async () => {
      ctx.user = testUsers.spender;

      for (const viewName in ViewName) {
        if (!viewName.startsWith("fm-")) continue;

        const request = {
          httpMethod: "GET",
          url: "/v3.0/view/{viewName}",
          pathParams: { viewName },
          queryParams: { limit: 1 },
        };

        const response = await callAPI(request);
        expect(response.statusCode, `should be denied for viewName: ${viewName}`).to.equal(403);
      }
    });

    it("should return expenses for Expense Hub > Unsubmitted", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMUnsubmitted },
        queryParams: { limit: 1 },
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items.length).to.not.equal(0);
    });

    it("should return default sort result", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMUnsubmitted },
        queryParams: { limit: 10 },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expectItemsSortedByKey(response.body.items, "postedDateTime", true);
    });

    it("should return sort result by postedDateTime and asc", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMUnsubmitted },
        queryParams: { limit: 10, sort: "postedDateTime|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expectItemsSortedByKey(response.body.items, "postedDateTime", false);
    });

    it("should return sort result by postedDateTime and desc", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMUnsubmitted },
        queryParams: { limit: 10, sort: "postedDateTime|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expectItemsSortedByKey(response.body.items, "postedDateTime", true);
    });

    it("should return sort result by merchantName and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "merchantName|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items[0].merchant.name).equal("Arco");
      expect(response.body.items[1].merchant.name).equal("Arco");
      expect(response.body.items[2].merchant.name).equal("Arco");
      expect(response.body.items[3].merchant.name).equal("Arco");
      expect(response.body.items[4].merchant.name).equal("Test");
    });

    it("should return sort result by merchantName and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "merchantName|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items[0].merchant.name).equal("Test");
      expect(response.body.items[1].merchant.name).equal("Arco");
      expect(response.body.items[2].merchant.name).equal("Arco");
      expect(response.body.items[3].merchant.name).equal("Arco");
      expect(response.body.items[4].merchant.name).equal("Arco");
    });

    it("should return sort result by amount and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMUnsubmitted },
        queryParams: { limit: 10, sort: "amount|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items.length).to.not.equal(0);
      expectItemsSortedByKey(response.body.items, "amount", false);
    });

    it("should return sort result by amount and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "amount|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items.length).to.not.equal(0);
      expectItemsSortedByKey(response.body.items, "amount", true);
    });

    it("should return sort result by expenseType and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "expenseType|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);
      expect(getExpenseLabelByKey(items[0], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[1], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[2], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[3], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[4], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
    });

    it("should return sort result by expenseType and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "expenseType|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);

      expect(getExpenseLabelByKey(items[0], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[1], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[2], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[3], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[4], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
    });

    it("should return sort result by costCenter and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "costCenter|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);
      expect(getExpenseLabelByKey(items[0], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[1], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[2], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[3], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "costCenterID", "costCenterName")).to.equal("Multiple");
    });

    it("should return sort result by costCenter and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "costCenter|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);

      expect(getExpenseLabelByKey(items[0], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[1], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[2], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[3], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "costCenterID", "costCenterName")).to.equal("Multiple");
    });

    it("should return sort result by businessPurpose and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "businessPurpose|asc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);
      expect(getExpenseLabelByKey(items[0], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[1], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[2], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[3], "purpose", "purpose")).to.equal("Purpose 2");
      expect(getExpenseLabelByKey(items[4], "purpose", "purpose")).to.equal("Multiple");
    });

    it("should return sort result by businessPurpose and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "businessPurpose|desc" },
      };
      const response = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      const { items } = response.body;
      expect(items).to.exist;
      expect(items.length).to.not.equal(0);

      expect(getExpenseLabelByKey(items[0], "purpose", "purpose")).to.equal("Purpose 2");
      expect(getExpenseLabelByKey(items[1], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[2], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[3], "purpose", "purpose")).to.equal("Purpose 1");
      expect(getExpenseLabelByKey(items[4], "purpose", "purpose")).to.equal("Multiple");
    });

    it("should return sort result by custom field and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const field = "customFields.seller";
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: field + "|asc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(items.map((item) => getExpenseLabelByKey(item, field, field))).to.deep.equal([
        "Apple Store",
        "Apple Store",
        "Starbucks Store",
        "Multiple",
        "Unassigned",
      ]);
    });

    it("should return sort result by custom field and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const field = "customFields.seller";
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: field + "|desc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(items.map((item) => getExpenseLabelByKey(item, field, field))).to.deep.equal([
        "Starbucks Store",
        "Apple Store",
        "Apple Store",
        "Multiple",
        "Unassigned",
      ]);
    });

    it("should return sort result by notes and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "notes|asc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[2], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[3], "notes", "notes")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "notes", "notes")).to.equal("Unassigned");
    });

    it("should return sort result by notes and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "notes|desc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[2], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[3], "notes", "notes")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "notes", "notes")).to.equal("Unassigned");
    });

    it("should have notes paginateable both ways using asc direction", async () => {
      ctx.user = testUsers.financeManager;
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|asc" },
      });

      let { items, pagination } = response.body;
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|asc", offset: pagination.offset },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|asc", offset: pagination.offset },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Unassigned");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "notes|asc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "notes|asc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");
    });

    it("should have notes paginateable both ways using desc direction", async () => {
      ctx.user = testUsers.financeManager;
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|desc" },
      });

      let { items, pagination } = response.body;
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|desc", offset: pagination.offset },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "notes|desc", offset: pagination.offset },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Unassigned");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "notes|desc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 1");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "notes|desc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "notes", "notes")).to.equal("Important Notes 2");
      expect(getExpenseLabelByKey(items[1], "notes", "notes")).to.equal("Important Notes 1");
    });

    it("should return sort result by attendees and asc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "attendees|asc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      const attendees1 = [
        {
          fullName: "1",
          relationship: "Client",
        },
        {
          fullName: "2",
          relationship: "Client",
        },
      ];
      const attendees2 = [
        {
          fullName: "3",
          relationship: "Client",
        },
        {
          fullName: "4",
          relationship: "Client",
        },
      ];

      expect(
        items.map((item) => getExpenseLabelByKey(item, "attendees", "attendees")),
      ).to.deep.equal([attendees1, attendees1, attendees2, "Multiple", "Unassigned"]);
    });

    it("should return sort result by attendees and desc direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "attendees|desc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      const attendees1 = [
        {
          fullName: "1",
          relationship: "Client",
        },
        {
          fullName: "2",
          relationship: "Client",
        },
      ];
      const attendees2 = [
        {
          fullName: "3",
          relationship: "Client",
        },
        {
          fullName: "4",
          relationship: "Client",
        },
      ];

      expect(
        items.map((item) => getExpenseLabelByKey(item, "attendees", "attendees")),
      ).to.deep.equal([attendees2, attendees1, attendees1, "Multiple", "Unassigned"]);
    });

    it("should search by approvers filter", async () => {
      ctx.user = testUsers.financeManager;

      let request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMInReview },
        queryParams: {
          limit: 10,
          filter: `userFullName[contains]:${testUsers.spender?.lastName?.slice(0, 3)};`,
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.items).to.exist;
      expect(response.body.items?.length).to.equal(2);
      expect(response.body.items[0]?.approvers).not.to.exist;

      const testExpenseID = response.body.items?.[0]?.ID;
      await Expenses.setApprovers(testExpenseID, ctx);

      request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMInReview },
        queryParams: {
          limit: 10,
          filter: `approvers[contains]:${testUsers.approver1?.lastName?.slice(0, 3)}`,
        },
      };
      const responseWithApprover = await callAPI(request);
      expect(responseWithApprover.statusCode).to.equal(200);
      expect(responseWithApprover.body).to.exist;
      expect(responseWithApprover.body.items).to.exist;
      expect(responseWithApprover.body.items?.length).to.equal(1);
      expect(responseWithApprover.body.items?.[0]?.ID).to.equal(testExpenseID);
      expect(responseWithApprover.body.items?.[0]?.approvers?.[0]?.userFullName).to.equal(
        `${testUsers.approver1?.firstName} ${testUsers.approver1?.lastName}`,
      );
    });

    it("should search by expenseID filter", async () => {
      ctx.user = testUsers.financeManager;

      let request: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        isMileage: false,
        merchantName: "Arco",
        purpose: "One large plutonium cell",
      };
      let response = await Expenses.create(request, 200);
      const expenseID = response.body.ID;
      await Expenses.submit(expenseID, 200);

      response = await Expenses.getByID(expenseID, 200);
      expect(response.body.customFields).to.exist;
      request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 10,
          filter: `expenseID[contains]:${expenseID}`,
        },
      };
      let result = await callAPI(request);
      expect(result.statusCode).to.equal(200);
      expect(result.body).to.exist;
      expect(result.body.items).to.exist;
      expect(result.body.items?.length).to.equal(1);
      expect(result.body.items?.[0]?.ID).to.equal(expenseID);

      request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 10,
          filter: `expenseID[contains]:${expenseID.slice(0, 15)}`,
        },
      };
      result = await callAPI(request);
      expect(result.statusCode).to.equal(200);
      expect(result.body).to.exist;
      expect(result.body.items).to.exist;
      expect(result.body.items?.length).to.equal(1);
    });
  });

  describe("Sort by isPersonal", () => {
    beforeAll(async () => {
      await setupBase();

      const tasks = [
        [false, true],
        [true, true],
        [false, false],
        [true, true],
        [false, false],
        [true, false],
      ].map(async ([isPersonal1, isPersonal2]) => {
        ctx.user = testUsers.spender;
        const request = {
          merchantName: "Arco",
          amount: 990,
          dateTime: Time.now(),
          postedDateTime: Time.now(),
          expenseTypeID: testET.fuelExpenseType!.ID,
          purpose: "💻",
          isTransactionSettled: true,
        };

        const updateExpenses = {
          splits: [
            {
              ID: Utils.newID(),
              isPersonal: isPersonal1,
              merchantName: "Arco",
              dateTime: Time.now(),
              amount: 15000,
              expenseTypeID: testET.fuelExpenseType!.ID,
            },
            {
              ID: Utils.newID(),
              isPersonal: isPersonal2,
              merchantName: "Arco",
              dateTime: Time.now(),
              amount: 15000,
              expenseTypeID: testET.fuelExpenseType!.ID,
            },
          ],
        };

        const response = await Expenses.create(request, 200);
        const expenseID = response.body.ID;
        await Expenses.update(expenseID, updateExpenses, 200);
      });

      await Promise.all(tasks);
    });

    afterAll(async () => {
      await setupBase();
      await setupExpenses();
    });

    beforeEach(() => {
      ctx.user = testUsers.spender;
    });

    it("should be sorted in ascending direction", async () => {
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "isPersonal|asc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[2], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[3], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[4], "isPersonal", "isPersonal")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "isPersonal", "isPersonal")).to.equal("Multiple");
    });

    it("should be sorted in descending direction", async () => {
      ctx.user = testUsers.financeManager;
      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 10, sort: "isPersonal|desc" },
      };
      const response = await callAPI(request);
      const { items } = response.body;

      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[2], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[3], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[4], "isPersonal", "isPersonal")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "isPersonal", "isPersonal")).to.equal("Multiple");
    });

    it("should be paginateable both ways using asc direction", async () => {
      ctx.user = testUsers.financeManager;
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "isPersonal|asc" },
      });

      let { items, pagination } = response.body;
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(false);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|asc",
          offset: pagination.offset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(true);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|asc",
          offset: pagination.offset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|asc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(true);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|asc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(false);
    });

    it("should be paginateable both ways using desc direction", async () => {
      ctx.user = testUsers.financeManager;
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: { limit: 2, sort: "isPersonal|desc" },
      });

      let { items, pagination } = response.body;
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(true);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|desc",
          offset: pagination.offset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(false);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|desc",
          offset: pagination.offset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal("Multiple");

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|desc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(false);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(false);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName: ViewName.FMAll },
        queryParams: {
          limit: 2,
          sort: "isPersonal|desc",
          offset: pagination.previousOffset,
        },
      });

      ({ items, pagination } = response.body);
      expect(getExpenseLabelByKey(items[0], "isPersonal", "isPersonal")).to.equal(true);
      expect(getExpenseLabelByKey(items[1], "isPersonal", "isPersonal")).to.equal(true);
    });
  });

  describe("Load Next Expenses on Expense Hub", () => {
    beforeEach(() => {
      ctx.user = testUsers.financeManager;
    });
    it("should return next expense > Unsubmitted Tab", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMUnsubmitted);
      expect(response.body.items).to.have.length.above(2);
      const { items } = response.body;
      const firstExpenseID = items[0]!.ID;
      const secondExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMUnsubmitted,
        },
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should return correct amount of next expenses > Unsubmitted Tab", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMUnsubmitted);
      expect(response.body.items).to.have.length.above(0);
      const { items } = response.body;
      const firstExpenseID = items[0]!.ID;
      const nextExpenseIDs = items.slice(1).map(({ ID }) => ID);

      const limit = 2;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMUnsubmitted,
        },
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body).to.have.lengthOf(limit);
      nextresponse.body.forEach(({ ID }, index) => expect(ID).to.equal(nextExpenseIDs[index]));
    });

    it("should not return next expense for last expense > Unsubmitted Tab", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMUnsubmitted);
      expect(response.body.items).to.have.length.above(0);
      const { items } = response.body;
      const lastExpenseID = items.at(-1)!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: lastExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMUnsubmitted,
        },
      };
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body).to.have.lengthOf(0);
    });

    it("should return next expense > InReview Tab", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMInReview);
      expect(response.body.items).to.have.length.at.least(2);
      const { items } = response.body;
      const firstExpenseID = items[0]!.ID;
      const secondExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMInReview,
        },
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should not return next expense for last expense > InReview Tab", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMInReview);
      expect(response.body.items).to.have.length.at.least(2);
      const { items } = response.body;
      const lastExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: lastExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMInReview,
        },
      };
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body).to.have.lengthOf(0);
    });

    it("should return empty response for non-existing expense", async () => {
      const response = await Expenses.getExpensesByView(ViewName.FMInReview);
      expect(response.body.items).to.have.length.above(0);
      const wrongExpenseID = Utils.newID();

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: wrongExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMInReview,
        },
      };
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body).to.have.lengthOf(0);
    });

    it("should return next expense according sort value", async () => {
      const sort = "amount|desc";
      const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMAll, { sort });
      expect(response.body.items).to.have.length.at.least(2);
      const { items } = response.body;
      const firstExpenseID = items[0]!.ID;
      const secondExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: RoleCode.FM,
          viewName: ViewName.FMAll,
          sort,
        },
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const nextresponse = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body[0]?.ID).to.equal(secondExpenseID);
    });
  });

  describe("Load next page on Expense Hub", () => {
    beforeEach(() => {
      ctx.user = testUsers.financeManager;
    });
    it("should return next page", async () => {
      let response = await Expenses.getExpensesByViewAndQuery(ViewName.FMUnsubmitted, { limit: 2 });

      expectItemsSortedByPostedDateTime(response.body.items, true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(ViewName.FMUnsubmitted, {
        limit: 2,
        offset,
      });

      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("should return paginated response with sort parameter", async () => {
      const sort = "amount|desc";
      const viewName = ViewName.FMUnsubmitted;
      let response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort });

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort, offset });

      expectItemsSortedByKey(response.body.items, "amount", true);
    });

    it("should return paginated back page response with sort parameter", async () => {
      const sort = "amount|desc";
      const viewName = ViewName.FMUnsubmitted;
      let response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort });

      const expenses = response.body.items;
      expect(expenses).to.have.length.at.least(2);
      const firstExpenseId = expenses[0]!.ID;
      const lastExpenseId = expenses.at(-1)!.ID;

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort, offset });

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { previousOffset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, {
        limit: 2,
        sort,
        offset: previousOffset,
      });

      const previousItems = response.body.items;
      expect(previousItems).to.have.length.at.least(2);
      const previousFirstExpenseId = previousItems[0]!.ID;
      const previousLastExpenseId = previousItems.at(-1)!.ID;

      expectItemsSortedByKey(response.body.items, "amount", true);

      expect(previousFirstExpenseId).to.equal(firstExpenseId);
      expect(previousLastExpenseId).to.equal(lastExpenseId);
    });
  });

  describe("Load next page on Expense Hub", () => {
    beforeEach(() => {
      ctx.user = testUsers.financeManager;
    });
    it("should return next page", async () => {
      let response = await Expenses.getExpensesByViewAndQuery(ViewName.FMUnsubmitted, { limit: 2 });

      expectItemsSortedByPostedDateTime(response.body.items, true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(ViewName.FMUnsubmitted, {
        limit: 2,
        offset,
      });

      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("should return paginated response with sort parameter", async () => {
      const sort = "amount|desc";
      const viewName = ViewName.FMUnsubmitted;
      let response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort });

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort, offset });

      expectItemsSortedByKey(response.body.items, "amount", true);
    });

    it("should return paginated back page response", async () => {
      const viewName = ViewName.FMUnsubmitted;
      let response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2 });

      const expenses = response.body.items;
      expect(expenses).to.have.length.at.least(2);
      const firstExpenseId = expenses[0]!.ID;
      const lastExpenseId = expenses.at(-1)!.ID;

      Expect.paginatedResponse(response);

      expectItemsSortedByKey(response.body.items, "postedDateTime", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, offset });

      expectItemsSortedByKey(response.body.items, "postedDateTime", true);

      const { previousOffset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, {
        limit: 2,
        offset: previousOffset,
      });

      const previousItems = response.body.items;
      expect(previousItems).to.have.length.at.least(2);
      const previousFirstExpenseId = previousItems[0]!.ID;
      const previousLastExpenseId = previousItems.at(-1)!.ID;

      expectItemsSortedByKey(response.body.items, "postedDateTime", true);

      expect(previousFirstExpenseId).to.equal(firstExpenseId);
      expect(previousLastExpenseId).to.equal(lastExpenseId);
    });

    it("should return paginated back page response with sort parameter", async () => {
      const sort = "amount|desc";
      const viewName = ViewName.FMUnsubmitted;
      let response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort });

      const expenses = response.body.items;
      expect(expenses).to.have.length.at.least(2);
      const firstExpenseId = expenses[0]!.ID;
      const lastExpenseId = expenses.at(-1)!.ID;

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort, offset });

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { previousOffset } = response.body.pagination;

      response = await Expenses.getExpensesByViewAndQuery(viewName, {
        limit: 2,
        sort,
        offset: previousOffset,
      });

      const previousItems = response.body.items;
      expect(previousItems).to.have.length.at.least(2);
      const previousFirstExpenseId = previousItems[0]!.ID;
      const previousLastExpenseId = previousItems.at(-1)!.ID;

      expectItemsSortedByKey(response.body.items, "amount", true);

      expect(previousFirstExpenseId).to.equal(firstExpenseId);
      expect(previousLastExpenseId).to.equal(lastExpenseId);
    });

    it("should validate sort and offset", async () => {
      let sort = "merchantName|asc";
      const viewName = ViewName.FMUnsubmitted;
      const response = await Expenses.getExpensesByViewAndQuery(viewName, { limit: 2, sort });

      const { offset } = response.body.pagination;
      sort = "amount|asc";

      // try to get next page with wrong offset and get validation error
      const request = {
        httpMethod: "GET",
        url: "/v3.0/view/{viewName}",
        pathParams: { viewName },
        queryParams: { limit: 2, sort, offset },
      };

      const error = await callAPI(request);
      expect(error.statusCode).to.equal(400);
    });
  });
});
