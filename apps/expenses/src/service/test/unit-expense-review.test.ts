import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { RoleCode, Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { RepositoryProvider } from "../repository/RepositoryProvider";
import type { IStatusCodeResponse } from "../Types";
import {
  callAPI,
  CostCenters,
  mockCtx as ctx,
  EventBus,
  expectUser,
  Expenses,
  findExpenseInResponse,
  Receipts,
  setup,
  testET,
  testLog,
  testUsers,
  viewExpense,
} from "./setup-unit-tests";

function findEvent(expense: IExpense, eventType: string) {
  return _.find(expense.events, (event: any) => {
    return event.type === eventType;
  });
}

function expectAuditEvent(expense, eventType, userFullName) {
  const match = findEvent(expense, eventType);
  expect(match).to.exist;
  // @ts-expect-error TS18048
  expect(match.values.user.fullName).to.equal(userFullName);
}

function expectStatusCode(statusCodes: IStatusCodeResponse[], code: string) {
  const match = _.find(statusCodes, (item: any) => {
    return item.code === code;
  });
  Expect.exists(match);
  Expect.exists(match.count);
  Expect.exists(match.code);
  expect(match.code).to.equal(code);
}

describe("Expense Review Scenarios", function () {
  setup();

  it("GET /expenses/v3.0/statuscodes should return the list of status codes", async function () {
    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/statuscodes" });
    const statusCodes = response.body as IStatusCodeResponse[];
    expect(statusCodes).to.be.an("array");

    expectStatusCode(statusCodes, "unsubmitted");
    expectStatusCode(statusCodes, "submitted");
    expectStatusCode(statusCodes, "approved");
    expectStatusCode(statusCodes, "rejected");
    expectStatusCode(statusCodes, "readyToPost");
  });

  it("audit events should indicate the users who made changes to the expense", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1500,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    let expense = response.body.items[0]!;
    await Expenses.update(expense.ID, { purpose: "Car wash before driving customer around." }, 200);
    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    await Expenses.submit(expense.ID, 200);

    ctx.user = testUsers.financeManager;
    await Expenses.updateStatus(expense.ID, "approved", 200);
    response = await Expenses.getByID(expense.ID, 200, "approved");
    expense = response.body;
    expectAuditEvent(expense, "update", "Spender Dudette");
    expectAuditEvent(expense, "submit", "Spender Dudette");
    expectAuditEvent(expense, "approve", "Finance Manager");

    //Reset the user.
    ctx.user = testUsers.spender;
  });

  it("FM should not be able to add comments to an expense that doesn't exist", async function () {
    const expenseID = Utils.newID();
    await Expenses.addComment({
      expenseID,
      comment: "",
      expectedStatusCode: 400,
    });
    await Expenses.addComment({
      expenseID,
      comment: "Fu bar baz",
      expectedStatusCode: 404,
    });
  });

  it("FM should be able to edit an existing expense", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Got Gas?",
      purpose: "dsfghjkl",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expectUser(response.body, testUsers.spender);

    //FM fixes the business purpose.
    await Expenses.update(expenseID, { purpose: "Gas" }, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expectUser(response.body, testUsers.spender);
  });

  it("Non-approvers should not be able to approve an expense", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Quick E-Mart Gas",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");
    await Expenses.approve(expenseID, 403);
  });

  it("FM should be able to approve an expense", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Quick E-Mart Gas",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "approved");
  });

  it("FM should be able to approve an unsubmitted expense", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.getByID(expenseID, 200, "unsubmitted");

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "approved");
  });

  it("FM should not be able to approve a pendingSettlement expense", async function () {
    ctx.user = testUsers.spender;

    testLog("Receive an authorization...");
    const amountInPennies = 950;
    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-10-31T12:00:00",
      mcc: "5411",
      amount: amountInPennies,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    const response = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    const expense = response.body.items[0]!;
    expect(expense.amount).to.equal(amountInPennies);
    expect(expense.status).to.equal("pendingSettlement");

    const expenseID = expense.ID;
    const request = {
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expenseID, request, 200);

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID, 400);
  });

  it("EA should be able to approve an expense", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;

    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.approver1.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(1);

    ctx.user = testUsers.approver1;
    await Expenses.approve(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "approved");
    expect(response.body.approvers[0].status).to.equal("approved");
  });

  it("EA should not be able to approve an expense if not in a list", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;
    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.approver2.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(1);

    ctx.user = testUsers.approver1;
    await Expenses.approve(expense.ID, 403);
    await Expenses.getByID(expense.ID, 404);
  });

  it("EA should be able to approve an expense and pass to next approver", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;

    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.approver1.ID,
          status: "pending",
          dateTime: Time.now(),
        },
        {
          userID: testUsers.financeManager.ID,
          status: "conditional",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(2);

    ctx.user = testUsers.approver1;
    await Expenses.approve(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers[0].status).to.equal("approved");
    expect(response.body.approvers[1].status).to.equal("conditional");
  });

  it("FM should be able to approve an expense as EA and pass to next approver", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;

    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.financeManager.ID,
          status: "pending",
          dateTime: Time.now(),
        },
        {
          userID: testUsers.approver1.ID,
          status: "conditional",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(2);

    ctx.user = _.cloneDeep(testUsers.financeManager);
    ctx.user.roles.push(RoleCode.EA);
    await Expenses.approveAsRole(expense.ID, RoleCode.EA, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers[0].status).to.equal("approved");
    expect(response.body.approvers[1].status).to.equal("conditional");
  });

  it("FM should not be able to approve an expense as EA if doesn't have EA role", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;

    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.financeManager.ID,
          status: "pending",
          dateTime: Time.now(),
        },
        {
          userID: testUsers.approver1.ID,
          status: "conditional",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(2);

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expense.ID, RoleCode.EA, 400);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers[0].status).to.equal("pending");
    expect(response.body.approvers[1].status).to.equal("conditional");
  });

  it("EA should be able to approve an expense as EA", async function () {
    const request: any = {
      amount: 3500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
      merchantName: "Quick E-Mart Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200, "unsubmitted");
    const expense = response.body;
    // Respore orgID removed by removePrivateProperties
    expense.orgID = ctx.user.orgID;
    const updates: Partial<IExpense> = {
      ID: expense.ID,
      approvers: [
        {
          userID: testUsers.approver1.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.approvers.length).to.equal(1);

    ctx.user = testUsers.approver1;
    await Expenses.approveAsRole(expense.ID, RoleCode.EA, 200);
    response = await Expenses.getByID(expense.ID, 200, "approved");
    expect(response.body.approvers[0].status).to.equal("approved");
  });

  it("FM should be able to reject an expense", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "rejected");
    const expense: IExpense = response.body;
    expect(expense).to.exist;
    expect(expense.rejectedDateTime).to.exist;
  });

  it("FM should not be able to reject a paid reimbursable expense", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isOOP: true,
      isTransactionSettled: true,
      fields: {
        reimbursement: {
          isReimbursable: true,
        },
      },
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    let expense: IExpense;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await EventBus.receiveReimbursementPaid(expenseID, ctx.user.orgID, ctx.user.ID);
    expense = await Expenses.getByID(expenseID, 200, "submitted").then((res) => res.body);

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 400);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expense = response.body;
    expect(expense).to.exist;
  });

  it("FM should not be able to send back a paid reimbursable expense", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isOOP: true,
      isTransactionSettled: true,
      fields: {
        reimbursement: {
          isReimbursable: true,
        },
      },
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    let expense: IExpense;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await EventBus.receiveReimbursementPaid(expenseID, ctx.user.orgID, ctx.user.ID);
    expense = await Expenses.getByID(expenseID, 200, "submitted").then((res) => res.body);

    ctx.user = testUsers.financeManager;
    await Expenses.sendBackExpense(expenseID, 400);
    expense = await Expenses.getByID(expenseID, 200, "submitted").then((res) => res.body);
    expect(expense).to.exist;
  });

  it("A reimbursable expense should not have a scheduledPaymentDatetime after it is rejected", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isOOP: true,
      isTransactionSettled: true,
      fields: {
        reimbursement: {
          isReimbursable: true,
        },
      },
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    let expense: IExpense;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await EventBus.receiveReimbursementScheduled(expenseID, ctx.user.orgID);

    expense = await Expenses.getByID(expenseID, 200, "submitted").then((res) => res.body);

    expect(expense).to.exist;
    expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.exist;

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    expense = await Expenses.getByID(expenseID, 200, "rejected").then((res) => res.body);

    expect(expense).to.exist;
    expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.not.exist;
  });

  it("A reimbursable expense should not have a scheduledPaymentDatetime after it is sent back", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isOOP: true,
      isTransactionSettled: true,
      fields: {
        reimbursement: {
          isReimbursable: true,
        },
      },
    };
    let expense: IExpense;

    ctx.user = testUsers.spender;
    expense = await Expenses.create(request, 200).then((res) => res.body);
    const expenseID = expense.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await EventBus.receiveReimbursementScheduled(expenseID, ctx.user.orgID);

    expense = await Expenses.getByID(expenseID, 200, "submitted").then((res) => res.body);

    expect(expense).to.exist;
    expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.exist;

    ctx.user = testUsers.financeManager;
    await Expenses.sendBackExpense(expenseID, 204);
    expense = await Expenses.getByID(expenseID, 200, "readyToSubmit").then((res) => res.body);

    expect(expense).to.exist;
    expect(expense.sentBackDateTime).to.exist;
    expect(expense.rejectedDateTime).not.exist;
    expect(expense.approvedDateTime).not.exist;
    expect(expense.submittedDateTime).not.exist;
    expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.not.exist;
  });

  it("FM should be able to reject an approved expense", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "approved");
    await Expenses.reject(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "rejected");
  });

  it("FM should be able to send an expense back to the spender", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.sendBackExpense(expenseID, 204);
    response = await Expenses.getByID(expenseID, 200, "readyToSubmit");
    const expense: IExpense = response.body;
    expect(expense).to.exist;
    expect(expense.sentBackDateTime).to.exist;
    expect(expense.rejectedDateTime).not.exist;
    expect(expense.approvedDateTime).not.exist;
    expect(expense.submittedDateTime).not.exist;
  });

  it("FM should be able to send an expense back by calling 'PUT v3.0/{expenseID}sendback'", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.sendBackExpense(expenseID, 204);
    response = await Expenses.getByID(expenseID, 200, "readyToSubmit");
    const expense: IExpense = response.body;
    expect(expense).to.exist;
    expect(expense.sentBack).to.exist;
    expect(expense.sentBackDateTime).to.exist;
    // @ts-expect-error TS18048
    expect(expense.sentBack.type).to.exist;
    // @ts-expect-error TS18048
    expect(expense.sentBack.type).to.equal("manager");
    expect(expense.rejectedDateTime).not.exist;
    expect(expense.approvedDateTime).not.exist;
    expect(expense.submittedDateTime).not.exist;
  });

  it("approver should be able to see an unsubmitted expense in their cost center", async function () {
    testLog("Ensure Approver One is the only in the Company cost center.");
    const costCenter = CostCenters.find("Company");
    costCenter.approvers = [];
    CostCenters.assignApprover(costCenter, testUsers.approver1);

    testLog("Create the expense but don't submit it.");
    const request: any = {
      amount: 7900,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "Southwest",
      purpose: "Wanna get away? YES!!!",
    };
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    testLog("Make sure the cost center on the expense is Engineering.");
    response = await Expenses.getByID(expenseID, 200, "unsubmitted");
    let expense = response.body;
    expect(expense.costCenterID).equals(costCenter.ID);

    testLog("Ensure the approver can see the expense...");
    ctx.user = testUsers.approver1;
    response = await Expenses.getAll({
      expectedStatusCode: 200,
    });
    expense = findExpenseInResponse(response, expenseID);
    expect(expense).to.exist;

    //Remove the approver.
    costCenter.approvers = [];
  });

  it("approver should be able to send an assigned expense back to the spender", async function () {
    const approver = testUsers.approver1;
    //Create and submit the expense...
    ctx.user = testUsers.spender;
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };
    const { body } = await Expenses.create(request, 200);
    const expenseID = body.ID;
    const response = await Expenses.getByID(expenseID, 200, "unsubmitted");
    const expense = response.body;
    expense.orgID = ctx.user.orgID;
    const updates: Partial<IExpense> = {
      ID: expenseID,
      approvers: [
        {
          userID: approver.ID,
          status: "pending",
          dateTime: Time.now(),
        },
      ],
    };
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: updates,
      snapshot: expense,
    });
    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    //FM assigns it to an approver...
    ctx.user = testUsers.financeManager;

    await viewExpense(approver, expenseID, ctx);

    //Approver sends it back to the testUsers.spender...
    ctx.user = approver;
    await Expenses.sendBackExpense(expenseID, 204);
    ctx.user = testUsers.spender;
    await Expenses.getByID(expenseID, 200, "readyToSubmit");
  });

  it("approver/insights viewer should be able to see expenses in only assigned cost centers", async function () {
    //Create and submit the expense...
    ctx.user = testUsers.spender;
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };
    const expense1 = await Expenses.create(request, 200);
    const expenseID = expense1.body.ID;
    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    //FM assigns it to an approver...
    const approver = testUsers.approver1;
    ctx.user = testUsers.financeManager;
    await Expenses.setApprover({
      expenseID,
      user: approver,
      expectedStatusCode: 204,
    });
    const response = await viewExpense(approver, expenseID, ctx);
    expect(response).to.exist;

    request = {
      amount: 3433,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      isTransactionSettled: true,
    };
    const expense2 = await Expenses.create(request, 200);
    const secondExpenseID = expense2.body.ID;
    await Receipts.simulateUpload(secondExpenseID, ctx.user.orgID, ctx);
    const costCenter = CostCenters.find("Company");
    const updateBody = {
      costCenterID: costCenter.ID,
    };
    await Expenses.update(secondExpenseID, updateBody, 200);
    await Expenses.submit(secondExpenseID, 200);
    await Expenses.getByID(secondExpenseID, 200, "submitted");

    ctx.user = approver;
    // Getting expenses as EA
    const expenses = await Expenses.getAll({
      expectedStatusCode: 200,
    });

    ctx.user.roles = [RoleCode.EA, RoleCode.insightsViewer];
    // Expenses for insights viewer should be available only by cost centers ID
    _.set(ctx.user, "insightsViewerOf.costCenters", [{ ID: costCenter.ID }]);

    // Still getting expenses as EA
    const allExpensesResponse = await Expenses.getAll({
      expectedStatusCode: 200,
    });
    expect(allExpensesResponse.body).to.exist;
    expect(allExpensesResponse.body.items.length).to.be.equal(expenses.body.items.length);

    const request1: any = { httpMethod: "GET", url: "/v3.0" };
    request1.queryParams = {
      filter: `costCenterID[eq]:${costCenter.ID}`,
      prioritizerole: "insightsViewer",
    };

    const responseByCC = await callAPI(request1);
    expect(responseByCC.body).to.exist;
    expect(responseByCC.body.items.length).to.be.greaterThan(expenses.body.items.length);
    // Putting approver's role back
    ctx.user.roles = [RoleCode.EA];
  });

  it("FM should be able to send back a rejected expense", async function () {
    const request: any = {
      amount: 3210,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Shell",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "rejected");

    await Expenses.sendBackExpense(expenseID, 204);
    await Expenses.getByID(expenseID, 200, "readyToSubmit");
  });

  it("FM should not be able to send back an archived expense", async function () {
    const request: any = {
      amount: 3210,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Shell",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "rejected");
    await Expenses.archive(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "readyToPost");
    await Expenses.sendBackExpense(expenseID, 400);
  });

  it("FM should be able to unarchive expense", async function () {
    const request: any = {
      amount: 3210,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Shell",
      purpose: "Gas",
      isTransactionSettled: true,
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "rejected");
    await Expenses.archive(expenseID, 200);

    response = await Expenses.getByID(expenseID, 200, "readyToPost");
    expect(response.body.lockedDateTime).to.exist;

    await Expenses.unarchive(expenseID, 204);

    response = await Expenses.getByID(expenseID, 200, "rejected");
    expect(response.body.lockedDateTime).to.not.exist;
    expect(response.body.rejectedDateTime).to.exist;
    expect(response.body.status).to.equal("rejected");
  });
});
