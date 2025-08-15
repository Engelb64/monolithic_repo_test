import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { RoleCode, Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { RepositoryProvider } from "../repository/RepositoryProvider";
import { NextExpensesRequestPage, type NextExpenseIDsRequestParams } from "../Types";
import {
  callAPI,
  mockCtx as ctx,
  expectItemsSortedByKey,
  expectItemsSortedByPostedDateTime,
  Expenses,
  setup,
  TEST_ORG_ID,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("My Approval scenarios", { timeout: 60000, sequential: true }, () => {
  let expensesData;
  let fmApprovedExpenseID;
  let fmRejectedExpenseID;

  const getExpenseByApproverID = (
    approverID: string,
    approvalStatus: string,
    expenseStatus: string,
  ) => {
    const result = [];
    for (const expense of expensesData) {
      if (
        (!!expense.approvers &&
          !!expense.approvers.some(
            (approver) =>
              approver.userID === approverID &&
              (!approvalStatus || approver.status === approvalStatus),
          ) &&
          (!expenseStatus || expense.status === expenseStatus)) ||
        (!expense.approvers &&
          !!expense.currentApprover &&
          expense.currentApprover.user.ID === approverID &&
          expense.status === expenseStatus)
      )
        // @ts-expect-error TS2345
        result.push(expense);
    }

    return result;
  };

  const getExpenseBySingleApproverID = (approverID: string, expenseStatus: string) => {
    const result = [];
    for (const expense of expensesData) {
      if (
        !expense.approvers &&
        !!expense.currentApprover &&
        expense.currentApprover.user.ID === approverID &&
        expense.status === expenseStatus
      )
        // @ts-expect-error TS2345
        result.push(expense);
    }

    return result;
  };

  const initExpenses = async () => {
    expensesData = [
      {
        amount: 184,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "submitted",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "pending",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "conditional",
          },
        ],
        currentApprover: {
          user: {
            fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            ID: testUsers.approver1.ID,
          },
        },
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 22229,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "submitted",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "pending",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "pending",
          },
        ],
        currentApprover: {
          user: {
            fullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            ID: testUsers.approver2.ID,
          },
        },
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 3378,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        approvedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "approved",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "approved",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "approved",
          },
        ],
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 4403,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        rejectedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "rejected",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "approved",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "rejected",
          },
        ],
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 553516,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        approvedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "approved",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "skipped",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "skipped",
          },
        ],
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 676632,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        rejectedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "rejected",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "skipped",
          },
          {
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver2.ID,
            status: "skipped",
          },
        ],
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 7777769,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "submitted",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "pending",
          },
        ],
        currentApprover: {
          user: {
            fullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            ID: testUsers.approver1.ID,
          },
        },
        events: [],
        isTransactionSettled: true,
        isPersonal: false,
      },
      {
        amount: 827,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        approvedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        purpose: "Gas",
        orgID: testUsers.spender.orgID,
        status: "approved",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "approved",
          },
        ],
        events: [],
        isTransactionSettled: true,
      },
      {
        ID: Utils.newID(),
        amount: 37,
        dateTime: Time.now(),
        postedDateTime: Time.now(),
        createdDateTime: Time.now(),
        rejectedDateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        merchant: {
          categoryCode: "5812",
          ID: "",
          name: "Arco",
          rawName: "Arco",
        },
        orgID: testUsers.spender.orgID,
        status: "rejected",
        approvers: [
          {
            userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
            dateTime: Time.now(),
            userID: testUsers.approver1.ID,
            status: "rejected",
          },
        ],
        currentApprover: null,
        events: [],
        isTransactionSettled: true,
      },
    ];

    ctx.user = testUsers.spender;

    for (const expense of expensesData) {
      expense.ID = Utils.newID();
      expense.orgID = TEST_ORG_ID;
      expense.userID = ctx.user.ID;
      const response = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
        orgID: expense.orgID,
        eventType: "create",
        data: expense,
      });
      Expect.exists(response);
      if (!fmApprovedExpenseID && expense.status === "approved") {
        fmApprovedExpenseID = response.ID;
      }
      if (!fmRejectedExpenseID && expense.status === "rejected") {
        fmRejectedExpenseID = response.ID;
      }
    }
  };
  setup(initExpenses);

  it("should be able to retrieve expenses to approve", async () => {
    const filter = "status[eq]:submitted";
    const prioritizeRole = RoleCode.EA;
    const approvalStatus = "pending";
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        filter,
        prioritizerole: prioritizeRole,
        approvalstatus: approvalStatus,
      },
    };
    ctx.user = testUsers.approver1;
    let responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);
    expect(responseByCC.body.items.length).to.equal(
      getExpenseByApproverID(testUsers.approver1.ID, "pending", "submitted").length,
    );

    ctx.user = testUsers.approver2;
    responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);
    expect(responseByCC.body.items.length).to.equal(
      getExpenseByApproverID(testUsers.approver2.ID, "pending", "submitted").length,
    );
  });

  describe("Load Next Expenses on My Approvals", function () {
    const queryParams = {
      filter: "status[eq]:submitted",
      prioritizerole: RoleCode.EA,
      approvalstatus: "pending",
    };
    let expenses: IExpense[] = [];

    beforeAll(async () => {
      ctx.user = testUsers.approver1;
      const response = await Expenses.getExpenses(queryParams);
      expenses = response.body.items;
      expect(expenses).to.have.lengthOf(
        getExpenseByApproverID(testUsers.approver1.ID, "pending", "submitted").length,
      );
    });
    it("should return next expense > To Do Tab", async function () {
      const firstExpenseID = expenses[0]!.ID;
      const secondExpenseID = expenses[1]!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: firstExpenseID,
        pageName: NextExpensesRequestPage.MyApprovals,
        limit: 1,
        searchParams: queryParams,
      };

      // nextexpensids endpoint should return array with secondExpenseID
      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body[0]?.ID).to.equal(secondExpenseID);
    });

    it("should not return next expense for last expense > To Do Tab", async function () {
      const lastExpenseID = expenses.pop()!.ID;

      const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
        expenseID: lastExpenseID,
        pageName: NextExpensesRequestPage.ExpenseHub,
        limit: 1,
        searchParams: {
          prioritizeRole: "FM",
          viewName: "fm-unsubmitted",
        },
      };
      const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
      expect(response.body).to.have.lengthOf(0);
    });
  });

  it("should be able to retrieve approved/rejected expenses", async () => {
    const prioritizeRole = RoleCode.EA;
    const approvalStatus = "approved,rejected";
    const status = "approved,rejected";
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        prioritizerole: prioritizeRole,
        status,
        approvalstatus: approvalStatus,
      },
    };

    ctx.user = testUsers.approver1;
    let responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);

    const expenseIDs = new Set();

    getExpenseByApproverID(testUsers.approver1.ID, "approved", "approved").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver1.ID, "rejected", "rejected").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver1.ID, "rejected", "approved").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver1.ID, "approved", "rejected").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );

    expect(responseByCC.body.items.length).to.equal(expenseIDs.size);

    ctx.user = testUsers.approver2;
    responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);

    expenseIDs.clear();
    getExpenseByApproverID(testUsers.approver2.ID, "approved", "approved").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver2.ID, "rejected", "rejected").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver2.ID, "rejected", "approved").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );
    getExpenseByApproverID(testUsers.approver2.ID, "approved", "rejected").forEach((expense) =>
      // @ts-expect-error TS2339
      expenseIDs.add(expense.ID),
    );

    expect(responseByCC.body.items.length).to.equal(expenseIDs.size);
  });

  it("should be able to retrieve expense details if expense is already approved and current user didn't approve yet", async () => {
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID: fmApprovedExpenseID },
    };

    ctx.user = testUsers.approver1;
    let responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);

    ctx.user = testUsers.approver2;
    responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);
  });

  it("should be able to retrieve expense details if expense is already rejected and current user didn't approve yet", async () => {
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/{expenseID}",
      pathParams: { expenseID: fmRejectedExpenseID },
    };

    ctx.user = testUsers.approver1;
    let responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);

    ctx.user = testUsers.approver2;
    responseByCC = await callAPI(request);
    Expect.exists(responseByCC.body);
  });

  it("should be able to retrieve an audit cleared tile for multiple approvers", async () => {
    const viewID = "audit-cleared";
    const filter =
      "status[eq]:unsubmitted,pendingSettlement,readyToSubmit,submitted;isPersonal[eq]:false;flags.group.type[neq]:policyViolation";
    const prioritizeRole = RoleCode.EA;
    const approvalStatus = "pending";

    ctx.user = testUsers.approver1;
    let response = await Expenses.spendKPI({
      viewID,
      filter,
      prioritizeRole,
      approvalStatus,
      expectedStatusCode: 200,
    });

    Expect.exists(response.body);
    let expenses = getExpenseByApproverID(ctx.user.ID, approvalStatus, "submitted");
    // @ts-expect-error TS2339
    let amount = expenses.map((expense) => expense.amount).reduce((a, b) => a + b, 0);
    expect(response.body.amount).to.equal(amount);

    ctx.user = testUsers.approver2;
    response = await Expenses.spendKPI({
      viewID,
      filter,
      prioritizeRole,
      approvalStatus,
      expectedStatusCode: 200,
    });
    expenses = getExpenseByApproverID(ctx.user.ID, approvalStatus, "submitted");
    // @ts-expect-error TS2339
    amount = expenses.map((expense) => expense.amount).reduce((a, b) => a + b, 0);
    expect(response.body.amount).to.equal(amount);
  });

  it("should be able to retrieve an audit cleared tile for a single approver without cost centers", async () => {
    ctx.user = testUsers.approver1;

    const viewID = "audit-cleared";
    const filter =
      "status[eq]:unsubmitted,pendingSettlement,readyToSubmit,submitted;isPersonal[eq]:false;flags.group.type[neq]:policyViolation";
    let response = await Expenses.spendKPI({
      viewID,
      filter,
      expectedStatusCode: 200,
    });

    Expect.exists(response.body);
    let expenses = getExpenseByApproverID(ctx.user.ID, "pending", "submitted");
    // @ts-expect-error TS2339
    let amount = expenses.map((expense) => expense.amount).reduce((a, b) => a + b, 0);
    expect(response.body.amount).to.equal(amount);

    ctx.user = testUsers.approver2;
    response = await Expenses.spendKPI({
      viewID,
      filter,
      expectedStatusCode: 200,
    });
    expenses = getExpenseByApproverID(ctx.user.ID, "pending", "submitted");
    // @ts-expect-error TS2339
    amount = expenses.map((expense) => expense.amount).reduce((a, b) => a + b, 0);
    expect(response.body.amount).to.equal(amount);
  });

  describe("Load next page on My Approvals", function () {
    beforeAll(() => {
      ctx.user = testUsers.approver1;
    });
    it("should return next page", async function () {
      let response = await Expenses.getExpenses({ prioritizerole: RoleCode.EA, limit: 2 });

      expectItemsSortedByPostedDateTime(response.body.items, true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpenses({ prioritizerole: RoleCode.EA, limit: 2, offset });

      expectItemsSortedByPostedDateTime(response.body.items, true);
    });

    it("should return paginated response with sort parameter", async function () {
      const sort = "amount|desc";
      let response = await Expenses.getExpenses({ prioritizerole: RoleCode.EA, limit: 2, sort });

      expectItemsSortedByKey(response.body.items, "amount", true);

      const { offset } = response.body.pagination;

      response = await Expenses.getExpenses({
        prioritizerole: RoleCode.EA,
        limit: 2,
        sort,
        offset,
      });

      expectItemsSortedByKey(response.body.items, "amount", true);
    });

    it("should validate sort and offset", async () => {
      let sort = "merchantName|asc";
      const response = await Expenses.getExpenses({ prioritizerole: RoleCode.EA, limit: 2, sort });

      expectItemsSortedByKey(response.body.items, "merchant.name", true);

      const { offset } = response.body.pagination;
      sort = "amount|asc";
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { prioritizerole: RoleCode.EA, limit: 2, sort, offset },
      };

      const error = await callAPI(request);
      Expect.httpInvalidRequest(error);
    });
  });
});
