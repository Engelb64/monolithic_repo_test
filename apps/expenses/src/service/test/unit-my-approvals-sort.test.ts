import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { RoleCode } from "@core/common";
import type { IHTTPResponse } from "@core/test-utils";

import { Expenses } from "../Expenses";
import {
  NextExpensesRequestPage,
  type NextExpenseIDsRequestParams,
  type SortOrderType,
} from "../Types";
import {
  callAPI,
  mockCtx as ctx,
  Expenses as ExpensesAPI,
  getExpenseLabelByKey,
  setup,
  setupExpensesForApprovals,
  testUsers,
} from "./setup-unit-tests";

const sortExpenses = (expenses: IExpense[], sort: string) => {
  const segments = sort.split("|");
  const value = segments[0]!;
  const order = segments[1] as boolean | SortOrderType;
  const sortedList = _.orderBy(expenses, [value], [order]);
  return Expenses.groupExpenses(sortedList);
};

const expectExpensesExist = (response: IHTTPResponse) => {
  expect(response.statusCode).to.equal(200);
  expect(response.body).to.exist;
  expect(response.body.items).to.exist;
  expect(response.body.items.length).to.not.equal(0);
};

describe("Expense My Approvals Tests On Sort ", { timeout: 60000 }, () => {
  setup(setupExpensesForApprovals);

  it("Expenses.groupExpenses sorts in the correct order", () => {
    const list = [
      { id: 1, postedDateTime: null },
      { id: 3, postedDateTime: "not null" },
      { id: 5, postedDateTime: "" },
      { id: 2, postedDateTime: "not null" },
      { id: 4, postedDateTime: null },
    ];
    Expenses.groupExpenses(list as unknown as IExpense[]);
    // Items should sort with un-posted expenses to the top, but otherwise
    // maintain their original ordering.
    expect(list).to.deep.equal([
      { id: 1, postedDateTime: null },
      { id: 5, postedDateTime: "" },
      { id: 4, postedDateTime: null },
      { id: 3, postedDateTime: "not null" },
      { id: 2, postedDateTime: "not null" },
    ]);
  });

  describe("Expense Approval Tabs (GET expenses) For Sort Actions", function () {
    it("should return sort result by merchantName and asc direction", async function () {
      ctx.user = testUsers.approver1;
      const sort = "merchantName|asc";
      const sortForLodash = "merchant.name|asc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList = response.body.items;
      const sortedList = sortExpenses(obtainedList, sortForLodash);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return sort result by merchantName and desc direction", async function () {
      ctx.user = testUsers.approver1;
      const sort = "merchantName|desc";
      const sortForLodash = "merchant.name|desc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList = response.body.items;
      const sortedList = sortExpenses(obtainedList, sortForLodash);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return sort result by postedDateTime newer to older direction", async function () {
      ctx.user = testUsers.approver1;
      const sort = "postedDateTime|desc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList: IExpense[] = response.body.items;
      const sortedList = sortExpenses(obtainedList, sort);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return sort result by postedDateTime older to newer direction", async function () {
      ctx.user = testUsers.approver1;
      const sort = "postedDateTime|asc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList: IExpense[] = response.body.items;
      const sortedList = sortExpenses(obtainedList, sort);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return sort result by amount lower to higher", async function () {
      ctx.user = testUsers.approver1;
      const sort = "amount|asc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList: IExpense[] = response.body.items;
      const sortedList = sortExpenses(obtainedList, sort);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return sort result by amount higher to lower", async function () {
      ctx.user = testUsers.approver1;
      const sort = "amount|desc";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          prioritizerole: RoleCode.EA,
          limit: 25,
          sort,
        },
      });
      expectExpensesExist(response);
      const obtainedList: IExpense[] = response.body.items;
      const sortedList = sortExpenses(obtainedList, sort);
      expect(_.isEqual(obtainedList, sortedList)).to.be.true;
    });

    it("should return next expense according sort value", async function () {
      const sort = "amount|desc";
      const response = await ExpensesAPI.getExpenses({
        prioritizerole: RoleCode.EA,
        sort,
      });
      const { items } = response.body;
      expect(items).to.have.length.at.least(2);
      const firstExpenseID = items[0]!.ID;
      const secondExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.MyApprovals,
        limit: 1,
        searchParams: {
          prioritizerole: RoleCode.EA,
          sort,
        },
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const nextresponse = await ExpensesAPI.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should return next expense according sort value", async function () {
      const sort = "amount|desc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      expect(response.body.items).to.have.length.at.least(2);
      const { items } = response.body;
      const firstExpenseID = items[0]!.ID;
      const secondExpenseID = items[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.MyApprovals,
        limit: 1,
        searchParams,
      };

      const nextresponse = await ExpensesAPI.getNextExpenseIDs(nextExpensesRequestBody);
      expect(nextresponse.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should return sort result by expenseType and asc direction", async function () {
      const sort = "expenseType|asc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;
      expect(items).to.have.length.at.least(6);
      expect(getExpenseLabelByKey(items[0], "expenseTypeID", "expenseTypeName")).to.equal(
        "Dining & Meals",
      );
      expect(getExpenseLabelByKey(items[1], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[2], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[3], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[4], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[5], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
    });

    it("should return sort result by expenseType and desc direction", async function () {
      const sort = "expenseType|desc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;
      expect(items).to.have.length.at.least(6);

      expect(getExpenseLabelByKey(items[0], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[1], "expenseTypeID", "expenseTypeName")).to.equal("Fuel");
      expect(getExpenseLabelByKey(items[2], "expenseTypeID", "expenseTypeName")).to.equal(
        "Dining & Meals",
      );
      expect(getExpenseLabelByKey(items[3], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[4], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
      expect(getExpenseLabelByKey(items[5], "expenseTypeID", "expenseTypeName")).to.equal(
        "Multiple",
      );
    });

    it("should return sort result by costCenter and asc direction", async function () {
      const sort = "costCenter|asc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;
      expect(items).to.have.length.at.least(6);
      expect(getExpenseLabelByKey(items[0], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[1], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[2], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[3], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[5], "costCenterID", "costCenterName")).to.equal("Multiple");
    });

    it("should return sort result by costCenter and desc direction", async function () {
      const sort = "costCenter|desc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;
      expect(items).to.have.length.at.least(6);

      expect(getExpenseLabelByKey(items[0], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[1], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[2], "costCenterID", "costCenterName")).to.equal("Company");
      expect(getExpenseLabelByKey(items[3], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "costCenterID", "costCenterName")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[5], "costCenterID", "costCenterName")).to.equal("Multiple");
    });

    it("should return sort result by businessPurpose and asc direction", async function () {
      const sort = "businessPurpose|asc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;
      expect(items).to.have.length.at.least(6);
      expect(getExpenseLabelByKey(items[0], "purpose", "purpose")).to.equal("Expense purpose 1");
      expect(getExpenseLabelByKey(items[1], "purpose", "purpose")).to.equal("Expense purpose 4");
      expect(getExpenseLabelByKey(items[2], "purpose", "purpose")).to.equal("Purpose 2");
      expect(getExpenseLabelByKey(items[3], "purpose", "purpose")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "purpose", "purpose")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[5], "purpose", "purpose")).to.equal("Multiple");
    });

    it("should return sort result by businessPurpose and desc direction", async function () {
      const sort = "businessPurpose|desc";
      const searchParams = {
        prioritizerole: RoleCode.EA,
        limit: 25,
        sort,
      };
      const response = await ExpensesAPI.getExpenses(searchParams);
      const { items } = response.body;

      expect(items).to.have.length.at.least(6);
      expect(getExpenseLabelByKey(items[0], "purpose", "purpose")).to.equal("Purpose 2");
      expect(getExpenseLabelByKey(items[1], "purpose", "purpose")).to.equal("Expense purpose 4");
      expect(getExpenseLabelByKey(items[2], "purpose", "purpose")).to.equal("Expense purpose 1");
      expect(getExpenseLabelByKey(items[3], "purpose", "purpose")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[4], "purpose", "purpose")).to.equal("Multiple");
      expect(getExpenseLabelByKey(items[5], "purpose", "purpose")).to.equal("Multiple");
    });
  });
});
