import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { RepositoryProvider } from "../repository/RepositoryProvider";
import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  Expenses,
  Receipts,
  setup,
  TEST_ORG_ID,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("Expense Submission Scenarios", { sequential: true }, () => {
  setup();

  it("spender should be able to submit an expense with status 'pendingSettlement' with toggle", async function () {
    ctx.user = testUsers.spender;
    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    let expense: IExpense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    await Expenses.update(
      expense.ID,
      {
        purpose: "Test stuff",
      },
      200,
    );

    //Spender should not be able to submit, and the response whould say why not.
    await Expenses.submit(expense.ID, 200);

    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    Expect.exists(expense);

    expect(expense.status).to.equal("submitted");

    await Expenses.updateStatus(expense.ID, "unsubmitted", 200);

    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    Expect.exists(expense);

    expect(expense.status).to.equal("readyToSubmit");
  });

  it("spender should not be able to submit when one or more required fields are not provided", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    let response: any = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    //Spender should not be able to submit, and the response whould say why not.
    response = await Expenses.submit(expense.ID, 400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. Business Purpose is required but has not been provided.",
    );
  });

  it("when all required fields are filled in, the status of an expense should be 'readyToSubmit'", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = { purpose: "Car wash before driving customer around." };
    response = await Expenses.update(expense.ID, request, 200);
    expect(response.body.requiresAttention).to.be.false;
  });

  it("status should change from 'readyToSubmit' to 'unsubmitted' if user changes the expense type and policy requires extra fields to filled", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = { purpose: "Perpetual torment." };
    response = await Expenses.update(expense.ID, request, 200);
    expect(response.body.requiresAttention).to.be.false;

    //Change the expense type to business meals, which requires attendees.
    //The status should change back to "unsubmitted".
    // @ts-expect-error TS18047
    await Expenses.update(expense.ID, { expenseTypeID: testET.diningExpenseType.ID }, 200);
  });

  it("expenses submitted after settlement should have a status of 'submitted'", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 7500,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = { purpose: "Car wash before driving customer around." };
    await Expenses.update(expense.ID, request, 200);
    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    await Expenses.submit(expense.ID, 200);
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.requiresAttention).to.be.false;
  });

  it("check hidden custom field after submit", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 7500,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;
    const request = { purpose: "Car wash before driving customer around." };
    await Expenses.update(expense.ID, request, 200);
    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    const updateExpense = {
      ...expense,
      customFields: { ...expense.customFields, testHidden: "testHidden" },
    };
    await Expenses.submit(updateExpense.ID, 200);
    response = await Expenses.getByID(updateExpense.ID, 200, "submitted");
    expect(response.body.customFields.testHidden).to.not.exist;
  });

  it("check hidden custom field after changing the isPersonal flag", async function () {
    const customFields = { testHidden: "test" };
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
      customFields,
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Expenses.update(expenseID, { customFields }, 200);

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.isPersonal).to.be.false;
    expect("testHidden" in response.body.customFields).to.be.true;

    response = await Expenses.update(expenseID, { isPersonal: true }, 200);
    expect(response.body.isPersonal).to.be.true;
    expect("testHidden" in response.body.customFields).to.be.false;
  });

  it("spender should be able to add a comment to an expense after it has been submitted", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1500,
      spenderUserID: ctx.user.ID,
      transactionID: 12345,
      cardReferenceID: "216000055585",
    });

    const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = { purpose: "Lunch!" };
    await Expenses.update(expense.ID, request, 200);

    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    await Expenses.submit(expense.ID, 200);
    await Expenses.getByID(expense.ID, 200, "submitted");

    await Expenses.addComment({
      expenseID: expense.ID,
      comment: "Fu bar baz",
      expectedStatusCode: 204,
    });
  });

  it("delegateOf should be able to add a comment to an expense after it has been submitted", async function () {
    ctx.user = testUsers.spender;

    const request: any = {
      amount: 4200,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Dino Corp",
      isTransactionSettled: true,
    };
    const response = await Expenses.create(request, 200);
    ctx.user = testUsers.expenseDelegate;
    ctx.user.delegateOf = [
      {
        ID: testUsers.spender.ID,
        firstName: testUsers.spender.firstName,
        lastName: testUsers.spender.lastName,
      },
    ];
    await Expenses.addComment({
      expenseID: response.body.ID,
      comment: "Nope",
      expectedStatusCode: 403,
    });

    await Expenses.addComment({
      expenseID: response.body.ID,
      comment: "This should succeed?",
      expectedStatusCode: 204,
      queryParams: {
        delegateof: testUsers.spender.ID,
      },
    });
  });

  it("spender should not be able to edit a rejected expense and FM should be able to approve a rejected expense", async function () {
    ctx.user = testUsers.spender;

    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
      isTransactionSettled: true,
    };
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = { purpose: "Car wash before driving customer around." };
    await Expenses.update(expenseID, request, 200);

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);

    await Expenses.getByID(expenseID, 200, "readyToSubmit");

    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.reject(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "rejected");

    ctx.user = testUsers.spender;
    await Expenses.update(expenseID, { notes: "Now I have some notes" }, 400);

    ctx.user = testUsers.financeManager;
    await Expenses.approve(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "approved");
  });
  it("spender should not be able to submit an OOP expense without a merchant name", async () => {
    const lunchExpenseTypeID = "b27b45f8-c15e-457e-b511-15ebd80f72ed";
    const request = {
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        isOOP: true,
        amount: 100,
        dateTime: new Date().toISOString(),
        expenseTypeID: lunchExpenseTypeID,
        purpose: "Lunch",
      },
    };

    const response = await callAPI(request);
    const expenseID = response.body.ID;

    await Expenses.getByID(expenseID, 200, "unsubmitted");

    const submitResponse = await Expenses.submit(expenseID, 400);
    expect(submitResponse.body.errorMessage).to.equal(
      "Invalid request. Expense does not have a merchant name.",
    );

    await Expenses.getByID(expenseID, 200, "unsubmitted");
  });
  it("spender should be able to submit a forex OOP expense with 0 amount if toggle is on", async () => {
    const request: any = {
      isOOP: true,
      merchantName: "Arco",
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.getByID(expenseID, 200, "readyToSubmit");

    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body.amount).to.equal(0);
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(0);
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(0);
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(0);
  });
  it("spender should be able to submit a forex OOP expense with 0 amount if toggle `forms.splits.forex` is off", async () => {
    const request: any = {
      isOOP: true,
      merchantName: "Arco",
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.getByID(expenseID, 200, "readyToSubmit");

    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body.amount).to.equal(0);
    expect(response.body.fields?.forex?.originatingCurrency?.amountRaw).to.equal(0);
    expect(response.body.fields?.forex?.billingCurrency?.amountRaw).to.equal(0);
  });
  it("spender should not be able submit an OOP expense with fields list items that should not be available", async () => {
    const request: any = {
      isOOP: true,
      merchantName: "Arco",
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "Gas",
    };
    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    // @ts-expect-error TS18048
    ctx.params.returnFieldWithInvalidValue = true;
    await Expenses.submit(expenseID, 400);
    // @ts-expect-error TS18048
    ctx.params.returnFieldWithInvalidValue = false;
    const expense = await Expenses.getByID(expenseID, 200, "unsubmitted");
    expect(expense.body.expenseTypeID).to.be.null;

    // @ts-expect-error TS18047
    await Expenses.update(expenseID, { expenseTypeID: testET.fuelExpenseType.ID }, 200);
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");
  });

  it("check correct submission personal expense", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 12345,
      cardReferenceID: "216000055585",
    });

    const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    let expense = response.body.items[0]!;

    const request = { purpose: "purpose", isPersonal: true };
    await Expenses.update(expense.ID, request, 200);
    await Receipts.simulateUpload(expense.ID, ctx.user.orgID, ctx);
    await Expenses.submit(expense.ID, 200);
    expense = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(expense.body.isPersonal).to.be.true;
  });

  it("spender should undo submit expense after submitting", async function () {
    let expense: Partial<IExpense> = {
      ID: Utils.newID(),
      amount: 222,
      dateTime: Time.now(),
      postedDateTime: Time.now(),
      // createdDateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      costCenterID: Utils.newID(),
      purpose: "Test undo",
      merchant: {
        categoryCode: "5812",
        ID: "",
        name: "Arco",
        rawName: "Arco",
      },
      orgID: TEST_ORG_ID,
      userFullName: `${testUsers.spender.firstName} ${testUsers.spender.lastName}`,
      userID: testUsers.spender.ID,
      status: "submitted",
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
          status: "pending",
        },
      ],
      currentApprover: {
        user: {
          name: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
          ID: testUsers.approver2.ID,
        },
      },
      events: [],
      isTransactionSettled: true,
    };
    ctx.user = testUsers.spender;
    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID!,
      eventType: "create",
      data: expense,
    });
    let response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense.status).to.equal("submitted");
    const updates = await Expenses.updateStatus(expense.ID, "unsubmitted", 200);
    expect(updates.body.status).to.equal("readyToSubmit");
    updates.body.approvers.forEach((approver) => {
      expect(approver.status).to.equal("conditional");
    });
    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense.status).to.equal("readyToSubmit");
    expense.approvers?.forEach((approver) => {
      expect(approver.status).to.equal("conditional");
    });
    expect(expense.currentApprover).to.not.exist;
  });
});
