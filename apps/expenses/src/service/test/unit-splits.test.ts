import _ from "lodash";
import { describe, expect, it } from "vitest";

import { ALL_EXPENSE_STATUSES, type IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  ExpensePolicies,
  Expenses,
  setup,
  testET,
  testLog,
  testPolicies,
  testUsers,
} from "./setup-unit-tests";

describe("Expense Split Scenarios", function () {
  setup();

  it("User should not be able to split an expense with status 'pendingSettlement'", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    const expense = response.body.items[0]!;

    testLog("Splitting expense...");
    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. A pending expense cannot be split.",
    );
  });

  it("User should be able create split for OOP expense", async function () {
    ctx.user = testUsers.spender;

    const request: any = {
      amount: 4500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Split",
      notes: "These are my notes.",
      purpose: "I need petro!",
      isOOP: true,
    };

    const response = await Expenses.create(request, 200);

    const body = {
      amount: 3000,
    };

    await Expenses.createSplit(response.body.ID, body, 200);

    const expenseRes = await Expenses.getByID(response.body.ID, 200);

    expect(expenseRes.body?.splits[0].ID).to.exist;
  });

  it("Check expense customFields props depend by property areSplitInDraft", async function () {
    ctx.user = testUsers.spender;
    // Create an expense request
    const request: any = {
      amount: 130.93,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Split",
      notes: "These are my notes.",
      purpose: "I need split!",
      isTransactionSettled: true,
      customFields: {
        airlines_123: "test",
      },
      postedDateTime: Time.now(),
    };
    const { body: expense } = await Expenses.create(request, 200);
    //Create a split request
    const splitRequest = {
      amount: 130,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      purpose: "I need split!",
      customFields: {
        airlines_123: "test",
      },
    };
    // Create two splits for the expense
    await Expenses.createSplit(expense.ID, splitRequest, 200);
    _.set(splitRequest, "amount", 0.93);
    await Expenses.createSplit(expense.ID, splitRequest, 200);
    // Get the expense with splits
    const { body: expenseWithSplits } = await Expenses.getByID(expense.ID, 200);
    // Assertions for the expense with splits
    expect(expenseWithSplits?.splits).to.exist;
    expect(expenseWithSplits?.splits).has.length(2);
    expect(expenseWithSplits).has.property("customFields");
    expect(expenseWithSplits?.customFields).has.property("airlines_123");
    expect(expenseWithSplits?.customFields["airlines_123"]).is.equal("test");
    // Update the customFields for the first split of the expense
    const { body: updatedExpense } = await Expenses.updateV2({
      expenseID: expenseWithSplits.ID,
      splitID: expenseWithSplits?.splits[0].ID,
      requestBody: { customFields: { airlines_123: "test123" } },
      expectedStatusCode: 200,
    });
    // Assertions after updating customFields
    expect(updatedExpense).has.property("customFields");
    expect(updatedExpense?.customFields).has.property("airlines_123");
    expect(updatedExpense?.customFields["airlines_123"]).is.equal("test");
    expect(updatedExpense?.splits[0]?.customFields["airlines_123"]).is.equal("test123");
    expect(updatedExpense?.splits[1]?.customFields["airlines_123"]).is.equal("test");
    // Get the draft expense
    const { body: draftExpense } = await Expenses.getByID(expense.ID, 200);
    // Assertions for the draft expense
    expect(draftExpense?.ID).is.exist;
    expect(draftExpense?.areSplitsInDraft).is.equal(true);
    expect(draftExpense).has.property("customFields");
    expect(draftExpense?.customFields).has.property("airlines_123");
    expect(draftExpense?.customFields["airlines_123"]).is.equal("test");
    // Submit the expense
    await Expenses.submit(expense.ID, 200);
    // Get the result expense after submission
    const { body: resultExpense } = await Expenses.getByID(expense.ID, 200);
    // Assertions for the result expense
    expect(resultExpense?.ID).is.exist;
    expect(resultExpense?.areSplitsInDraft).is.equal(false);
    expect(resultExpense?.customFields["airlines_123"]).is.equal("test123");
  });

  it("submitted expense with splits should have only split IDs instead of objects and each split should have parent \
		object even after submit-unsubmit-submit cycle on expenses/me endpoint", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 50000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    testLog("Splitting expense...");
    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    expect(response.body.isASplit).to.equal(false);
    expect(response.body.splits[0].isASplit).to.equal(true);

    testLog("Submitting expense...");
    await Expenses.submit(expense.ID, 200);

    const submittedExpense = await Expenses.getByID(expense.ID, 200);
    response = await Expenses.getMine();

    for (const split of submittedExpense.body.splits) {
      expect(split.transactionID).to.equal(transactionID);
      expect(split.postedDateTime).to.exist;
    }

    testLog("FM sends expense back to spender...");
    ctx.user = testUsers.financeManager;

    response = await Expenses.getByID(submittedExpense.body.splits[0].ID, 404);

    await Expenses.sendBackExpense(expense.ID, 204);

    // Expenses that are sent back but have all required fields must return as 'readyToSubmit'
    const response11 = await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    expect(response11).to.exist;

    // Should not be able to get split by ID since there are no IDs after the parent expense sent back
    await Expenses.getByID(submittedExpense.body.splits[0].ID, 404);

    ctx.user = testUsers.spender;

    response = await Expenses.getMine();

    // Making sure that all items have ID
    for (const e of response.body.items) {
      expect(e.ID).to.exist;
    }

    // At this point, after sendBack specifically, the expense status is unsubmitted, we need to put it back into
    // readyToSubmit status, we are achieving it by doing updateExpense
    testLog("Spender updates the expense to get it back into the readyToSubmit status...");
    await Expenses.update(expense.ID, request, 200);

    testLog("Spender resubmits the expense...");
    await Expenses.submit(expense.ID, 200);

    testLog("Get expense to verify splits have IDs...");
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.splits.length).to.equal(request.splits.length);
    expect(response.body.splits[0].ID).to.exist;
    expect(response.body.splits[1].ID).to.exist;

    const splitID = response.body.splits[0].ID;
    expect(_.isString(splitID)).to.equal(true);
    expect(response.body.requiresAttention).to.equal(false);

    testLog("Spender attempts to submit the expense again, but it should fail.");
    await Expenses.submit(expense.ID, 400);

    testLog("Get split.");
    response = await Expenses.getByID(splitID, 404, "submitted");
  });

  it("auto approved expenses should have a date and a transaction ID", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 50000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    testLog("Splitting expense...");
    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    await Expenses.update(expense.ID, request, 200);

    ctx.user = testUsers.financeManager;

    await Expenses.approve(expense.ID, 200);

    const approvedExpense = await Expenses.getByID(expense.ID, 200, "approved");

    for (const split of approvedExpense.body.splits) {
      expect(split.transactionID).to.equal(transactionID);
      expect(split.postedDateTime).to.exist;
    }
  });

  it("should be able to remove splits", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    let request: any = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          attendees: [
            { fullName: "Fred Flintstone", relationship: "Construction Contractor" },
            { fullName: "Wilma Flintstone", relationship: "Assistant" },
            { fullName: "Betty Rubble", relationship: "Assistant" },
          ],
          purpose: "One plutonium cell",
          costCenterID: expense.costCenterID,
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          costCenterID: expense.costCenterID,
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    expect(response.body.splits[0].attendees.length).to.be.equal(
      request.splits[0].attendees.length,
    );
    expect(response.body.splits[0].status).to.be.equal(response.body.status);
    expect(response.body.splits.length).to.be.equal(request.splits.length);

    request = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          costCenterID: expense.costCenterID,
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    await Expenses.update(expense.ID, request, 200);

    response = await Expenses.getByID(expense.ID, 200, "unsubmitted");
    expect(response.body.splits[0].status).to.be.equal(response.body.status);
    expect(response.body.splits.length).to.be.equal(request.splits.length);
  });

  it("should be able to send back individual split", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 8000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
        // receiptAffidavitNotes: "Some explanation"
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 4000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 4000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
      ],
    };
    await Expenses.update(expense.ID, request, 200);
    await Expenses.submit(expense.ID, 200);

    response = await Expenses.getByID(expense.ID, 200, "submitted");

    ctx.user = testUsers.financeManager;
  });

  it("should fail when amount of all splits is not equal to amount of the parent expense only on submission", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "Actual plutonium.",
          amount: 1500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "Previous plutonium charge disposal.",
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };

    await Expenses.update(expense.ID, request, 200);
    response = await Expenses.submit(expense.ID, 400);
    expect(response.body.errorMessage).equal(
      "Invalid request. Combined amount of provided splits in the expense doesn't equal amount on the parent expense.",
    );
  });

  it("should fail when split has splits", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          splits: [{ amount: 100 }],
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };

    response = await Expenses.update(expense.ID, request, 400);
    expect(response.body.errorMessage).equal(
      "Invalid request. One of provided splits in the expense has it's own splits.",
    );
  });

  it("should be able to update splits on expense that has splits already", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 1000,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:05:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    const request = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 2018",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 1898",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    // We are creating ID for each split that doesn't have ID already
    expect(response.body.splits[0].ID).to.exist;
    expect(response.body.splits[0].purpose).to.equal(request.splits[0]?.purpose);

    const splitID1 = response.body.splits[0].ID;
    const splitID2 = response.body.splits[1].ID;
    const request1 = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          ID: response.body.splits[0].ID,
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "Doc's FluX",
          purpose: "Spare capacitor #1",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "Doc's FluX",
          purpose: "Spare capacitor #2",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request1, 200);

    expect(response.body.splits[0].ID).to.equal(splitID1);
    expect(response.body.splits[1].ID).to.not.equal(splitID2);
    // @ts-expect-error TS2532
    expect(response.body.splits[0].purpose).to.equal(request1.splits[0].purpose);
  });

  it.skip("submitted expense with splits should have only split IDs instead of objects and each split should have parent \
		object even after submit-unsubmit-submit cycle", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    testLog("Splitting expense...");
    const request = {
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 500,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    testLog("Submitting expense...");
    const splitAmount = response.body.splits[0].amount;
    await Expenses.submit(expense.ID, 204);

    testLog("FM sends expense back to spender...");
    ctx.user = testUsers.financeManager;
    await Expenses.sendBackExpense(expense.ID, 204);

    // At this point, after sendBack specifically, the expense status is unsubmitted, we need to put it back into
    // readyToSubmit status, we are achieving it by doing Expenses.update
    testLog("Spender updates the expense to get it back into the readyToSubmit status...");
    await Expenses.update(expense.ID, request, 200);

    testLog("Spender resubmits the expense...");
    await Expenses.submit(expense.ID, 204);

    testLog("Get expense to verify splits have IDs...");
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.splits.length).to.equal(request.splits.length);
    expect(response.body.splits[0].ID).to.exist;
    expect(response.body.splits[1].ID).to.exist;

    const splitID = response.body.splits[0].ID;
    expect(_.isString(splitID)).to.equal(true);
    expect(response.body.requiresAttention).to.equal(false);

    testLog("Spender attempts to submit the expense again, but it should fail.");
    await Expenses.submit(expense.ID, 400);

    testLog("Get split.");
    response = await Expenses.getByID(splitID, 200, "submitted");
    expect(response.body.ID).to.equal(splitID);
    expect(response.body.amount).to.equal(splitAmount);
    expect(response.body.status).to.equal("submitted");
  });

  it("expense with splits should be applied a specific condition to allow parent expense to not have a purpose", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 10000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense: IExpense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
        // receiptAffidavitNotes: "Some explanation"
      },
      splits: [
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "One plutonium cell",
          amount: 5000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "One plutonium cell",
          amount: 5000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    await Expenses.update(expense.ID, request, 200);
  });

  it.skip("should be able to get list of expenses that exclude and include parents of splits", async function () {
    ctx.user = testUsers.financeManager;

    //Get all expenses and ensure there are no parents of splits.
    let response = await Expenses.getAll({
      expectedStatusCode: 200,
    });
    response.body.items.forEach((expense) => {
      if (expense.splits.length !== 0) {
        // We can receive splits in unsubmitted expenses, because those splits are not separate expenses yet
        // That's why they don't have IDs
        _.forEach(expense.splits, (split) => {
          expect(split.ID).to.exist;
        });
      }
    });

    //Get all expenses and ensure parents of splits are included.
    const count = response.body.pagination.totalItems;
    response = await Expenses.getAll({
      expectedStatusCode: 200,
      includeParentsOfSplits: true,
    });
    expect(response.body.pagination.totalItems).to.be.greaterThan(count);
  });

  it("GET /expenses/v3.0/statuscodes/me should return the number of expenses with various status", async function () {
    ctx.user = testUsers.spender;
    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/statuscodes/me" });
    const statusCodes = response.body;

    function getCount(statusCode) {
      const match = _.find(statusCodes, (item) => {
        return item.code === statusCode;
      });
      return match ? match.count : 0;
    }

    expect(response.statusCode).to.equal(200);
    expect(response.body.length).to.equal(ALL_EXPENSE_STATUSES.length);

    for (const statusCode of ALL_EXPENSE_STATUSES) {
      //Make sure the counts match.
      const expectedCount = getCount(statusCode);

      const { body } = await Expenses.getMine(statusCode, expectedCount + 2);
      const actualCount = body.items.length;
      expect(expectedCount).to.equal(actualCount);
    }
  });

  it("should flag only split not the parent if an expense has splits and policy has that condition", async function () {
    //Create the policy.
    await ExpensePolicies.create(testPolicies.flagPolicy, 200);

    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Amount Exceeds Policy";
    });
    expect(originalPolicy).to.exist;

    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 800,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    await ExpensePolicies.createMapping({
      expenseTypeID: expense.expenseTypeID,
      policyID: originalPolicy.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    let request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 100,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 700,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
      ],
    };
    await Expenses.update(expense.ID, request, 200);
    response = await Expenses.getByID(expense.ID, 200);

    // There should not be flags on parent
    expect(response.body.flags).to.not.exist;

    const { flags } = response.body.splits[1]!;
    expect(flags).to.exist;
    expect(flags.length).to.equal(1);

    // Test flags removal on split when amount is updated
    // Update split amount
    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 700,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 100,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
          costCenterID: expense.costCenterID,
        },
      ],
    };

    response = await Expenses.update(expense.ID, request, 200);

    expect(response.body.splits[1].flags).to.not.exist;
  });

  it("Splits should have hasReceipt value as parent expense", async function () {
    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1518,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense: IExpense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    const request = {
      splits: [
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "One plutonium cell",
          amount: 1000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          purpose: "One plutonium cell",
          amount: 518,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);
    expect(response.body.hasReceipts).to.be.false;
    expect(response.body.splits[0].hasReceipts).to.be.false;
    expect(response.body.splits[1].hasReceipts).to.be.false;

    response = await Expenses.update(expense.ID, { hasReceipts: true }, 200);
    expect(response.body.hasReceipts).to.be.true;
    expect(response.body.splits[0].hasReceipts).to.be.true;
    expect(response.body.splits[1].hasReceipts).to.be.true;

    response = await Expenses.update(expense.ID, { hasReceipts: false }, 200);
    expect(response.body.hasReceipts).to.be.false;
    expect(response.body.splits[0].hasReceipts).to.be.false;
    expect(response.body.splits[1].hasReceipts).to.be.false;
  });
  describe("Split Update", () => {
    const wrong = {
      bgColor: "#FDB913",
      titleColor: "#001C3D",
      title: "Personal",
      group: [
        {
          name: "The expense has been marked as personal.",
          type: "personalGroup",
        },
      ],
    };

    const correct = {
      ID: "f96e79af-7271-40e9-9524-1b8a53445c56",
      description: "Expenses must be submitted within 10 days of settlement.",
      group: {
        name: "overdue",
        type: "overdue",
      },
      source: "policy",
      title: "Delinquent Submission",
      type: "delinquentSubmission",
    };

    it("shall ignore correclty formatted updates to Flags - CV3-18994 ", async () => {
      ctx.user = testUsers.financeManager;

      const transactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 1518,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });
      const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
      const expense = response.body.items[0]!;

      const createdSplitResponse = await Expenses.createSplit(expense.ID, {}, 200);
      const createdSplit = createdSplitResponse.body.splits[0]!;

      const updateSplitResponse = await Expenses.updateV2({
        expenseID: expense.ID,
        splitID: createdSplit.ID,
        requestBody: { flags: [correct] },
        expectedStatusCode: 200,
      });

      expect(updateSplitResponse.body.splits[0].flags).to.deep.eq(createdSplit.flags);
      expect(updateSplitResponse.statusCode).to.eq(200);
      expect(updateSplitResponse.body.errorMessage).to.not.exist;
    });

    it("shall ignore wrongly formatted updates to Flags - CV3-18994 ", async () => {
      ctx.user = testUsers.financeManager;

      const transactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 1518,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });
      const response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
      const expense = response.body.items[0]!;

      const createdSplitResponse = await Expenses.createSplit(expense.ID, {}, 200);
      const createdSplit = createdSplitResponse.body.splits[0]!;

      const updateSplitResponse = await Expenses.updateV2({
        expenseID: expense.ID,
        splitID: createdSplit.ID,
        requestBody: { flags: [wrong] },
        expectedStatusCode: 200,
      });
      expect(updateSplitResponse.body.splits[0].flags).to.deep.eq(createdSplit.flags);
      expect(updateSplitResponse.statusCode).to.eq(200);
      expect(updateSplitResponse.body.errorMessage).to.not.exist;
    });
  });
});
