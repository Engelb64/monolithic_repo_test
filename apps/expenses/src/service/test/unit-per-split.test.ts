import _ from "lodash";
import { describe, expect, it } from "vitest";

import { PaymentType } from "@core/rule-builder";

import {
  mockCtx as ctx,
  EventBus,
  Expenses,
  FeatureFlags,
  setup,
  Splits,
  testET,
  testLog,
  testUsers,
} from "./setup-unit-tests";

describe("Expense Per-Split Scenarios", function () {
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
      purpose: "One plutonium cell",
      expenseTypeID: expense.expenseTypeID,
      amount: 25000,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    response = await Splits.create(expense.ID, request, 400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. A pending expense cannot be split.",
    );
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
    let request: any = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);
    request = {
      purpose: "One plutonium cell",
      expenseTypeID: expense.expenseTypeID,
      amount: 25000,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    request = {
      purpose: "One plutonium cell",
      expenseTypeID: expense.expenseTypeID,
      amount: 25000,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    expect(response.body.isASplit).to.equal(false);
    expect(response.body.splits[0].isASplit).to.equal(true);

    testLog("Submitting expense...");
    await Expenses.submit(expense.ID, 200);

    const submittedExpense = await Expenses.getByID(expense.ID, 200);
    await Expenses.getMine();

    for (const split of submittedExpense.body.splits) {
      expect(split.transactionID).to.equal(transactionID);
      expect(split.postedDateTime).to.exist;
    }

    testLog("FM sends expense back to spender...");
    ctx.user = testUsers.financeManager;

    await Expenses.getByID(submittedExpense.body.splits[0].ID, 404);

    await Expenses.sendBackExpense(expense.ID, 204);

    // Expenses that are sent back but have all required fields must return as 'readyToSubmit'
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");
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
    request = {
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);

    testLog("Spender resubmits the expense...");
    await Expenses.submit(expense.ID, 200);

    testLog("Get expense to verify splits have IDs...");
    response = await Expenses.getByID(expense.ID, 200, "submitted");
    expect(response.body.splits.length).to.equal(2);
    expect(response.body.splits[0].ID).to.exist;
    expect(response.body.splits[1].ID).to.exist;

    const splitID = response.body.splits[0].ID;
    expect(_.isString(splitID)).to.equal(true);
    expect(response.body.requiresAttention).to.equal(false);

    testLog("Spender attempts to submit the expense again, but it should fail.");
    await Expenses.submit(expense.ID, 400);

    testLog("Get split.");
    await Expenses.getByID(splitID, 404, "submitted");
  });

  it("should be able to create a split if forex toggles are on", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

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
    let request: any = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);
    request = {
      purpose: "One plutonium cell",
      expenseTypeID: expense.expenseTypeID,
      amount: 25000,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    request = {
      purpose: "One plutonium cell",
      expenseTypeID: expense.expenseTypeID,
      amount: 25000,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    expect(response.body.isASplit).to.equal(false);
    expect(response.body.splits[0].isASplit).to.equal(true);

    testLog("Submitting expense...");
    await Expenses.submit(expense.ID, 200);

    await Expenses.getByID(expense.ID, 200);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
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

    const attendees = [
      { fullName: "Fred Flintstone", relationship: "Construction Contractor" },
      { fullName: "Wilma Flintstone", relationship: "Assistant" },
      { fullName: "Betty Rubble", relationship: "Assistant" },
    ];

    let request: any = {
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);
    request = {
      attendees,
      purpose: "One plutonium cell",
      costCenterID: expense.costCenterID,
      expenseTypeID: expense.expenseTypeID,
      amount: 500,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    request = {
      purpose: "One plutonium cell",
      costCenterID: expense.costCenterID,
      expenseTypeID: expense.expenseTypeID,
      amount: 500,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);

    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    expect(response.body.splits[0].attendees.length).to.be.equal(attendees.length);
    expect(response.body.splits[0].status).to.be.equal(response.body.status);
    expect(response.body.splits.length).to.be.equal(2);

    await Splits.delete(expense.ID, response.body.splits[0].ID, 200);

    response = await Expenses.getByID(expense.ID, 200, "unsubmitted");
    expect(response.body.splits[0].status).to.be.equal(response.body.status);
    expect(response.body.splits.length).to.be.equal(1);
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

    let request: any = {
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);
    request = {
      expenseTypeID: expense.expenseTypeID,
      purpose: "Actual plutonium.",
      amount: 1500,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);
    request = {
      expenseTypeID: expense.expenseTypeID,
      purpose: "Previous plutonium charge disposal.",
      amount: 500,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
    };
    await Splits.create(expense.ID, request, 200);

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

    let request: any = {
      purpose: "Plutonium recharge.",
    };
    await Expenses.update(expense.ID, request, 200);
    request = {
      expenseTypeID: expense.expenseTypeID,
      amount: 500,
      merchantName: "LibyanRads Store",
      dateTime: expense.dateTime,
      splits: [{ amount: 100 }],
    };
    response = await Splits.create(expense.ID, request, 400);
    expect(response.body.errorMessage).equal(
      "Invalid request. One of provided splits in the expense has it's own splits.",
    );
  });

  it("should be able to update splits on expense that has splits already", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 1500,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 900,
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
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 2018",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 1898",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 1998",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    // We are creating ID for each split that doesn't have ID already
    expect(response.body.splits[0].ID).to.exist;
    // @ts-expect-error TS2532
    expect(response.body.splits[0].purpose).to.equal(request.splits[0].purpose);

    const splitID1 = response.body.splits[0].ID;
    const splitID2 = response.body.splits[1].ID;
    const splitID3 = response.body.splits[2].ID;
    // Split ID in path and body
    const request1 = {
      ID: splitID1,
      expenseTypeID: expense.expenseTypeID,
      amount: 300,
      merchantName: "Doc's FluX",
      purpose: "Spare capacitor #1",
      dateTime: expense.dateTime,
    };
    await Splits.update({
      expenseID: expense.ID,
      splitID: splitID1,
      body: request1,
      expectedStatusCode: 200,
    });
    // Split ID in path
    const request2 = {
      expenseTypeID: expense.expenseTypeID,
      amount: 300,
      merchantName: "Doc's FluX",
      purpose: "Spare capacitor #2",
      isPersonal: true,
    };
    await Splits.update({
      expenseID: expense.ID,
      splitID: splitID2,
      body: request2,
      expectedStatusCode: 200,
    });
    // Split ID in body
    await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    const request3 = {
      ID: splitID3,
      expenseTypeID: expense.expenseTypeID,
      amount: 300,
      merchantName: "Doc's FluX",
      purpose: "Spare capacitor #3",
    };
    await Splits.update({
      expenseID: expense.ID,
      splitID: splitID3,
      body: request3,
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");

    expect(response.body.splits[0].ID).to.equal(splitID1);
    expect(response.body.splits[1].ID).to.equal(splitID2);
    expect(response.body.splits[2].ID).to.equal(splitID3);
    expect(response.body.splits[0].purpose).to.equal(request1.purpose);
    expect(response.body.splits[1].purpose).to.equal(request2.purpose);
    expect(response.body.splits[2].purpose).to.equal(request3.purpose);
    expect(response.body.splits[1].isPersonal).to.be.true;
    expect(response.body.splits[1].paymentType).to.equal(PaymentType.Personal);

    // Switch isPersonal
    await Splits.update({
      expenseID: expense.ID,
      splitID: splitID2,
      body: { isPersonal: false },
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    expect(response.body.splits[1].isPersonal).to.be.false;
    expect(response.body.splits[1].paymentType).to.equal(PaymentType.Card);
  });

  it("should clear hidden custom fields from split when it is marked as personal", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 1500,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 900,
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
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 2018",
          dateTime: expense.dateTime,
          customFields: {
            seller: "Biff Howard Tannen",
          },
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 1898",
          dateTime: expense.dateTime,
        },
        {
          expenseTypeID: expense.expenseTypeID,
          amount: 300,
          merchantName: "LibyanRads Store",
          purpose: "Travel to 1998",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    // We are creating ID for each split that doesn't have ID already
    expect(response.body.splits[0].ID).to.exist;
    expect(response.body.splits[0].customFields.seller).to.equal(
      // @ts-expect-error TS2532
      request.splits[0].customFields.seller,
    );

    const splitID1 = response.body.splits[0].ID;
    const splitID2 = response.body.splits[1].ID;
    const splitID3 = response.body.splits[2].ID;
    const request1 = {
      expenseTypeID: expense.expenseTypeID,
      amount: 300,
      merchantName: "Doc's FluX",
      purpose: "Spare capacitor #1",
      isPersonal: true,
    };
    response = await Splits.update({
      expenseID: expense.ID,
      splitID: splitID1,
      body: request1,
      expectedStatusCode: 200,
    });

    expect(response.body.splits[0].ID).to.equal(splitID1);
    expect(response.body.splits[1].ID).to.equal(splitID2);
    expect(response.body.splits[2].ID).to.equal(splitID3);
    expect(response.body.splits[0].isPersonal).to.be.true;
    expect(response.body.splits[0].paymentType).to.equal(PaymentType.Personal);
    expect(response.body.splits[0].customFields.seller).to.not.exist;

    // Switch isPersonal
    await Splits.update({
      expenseID: expense.ID,
      splitID: splitID1,
      body: { isPersonal: false },
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    expect(response.body.splits[0].isPersonal).to.be.false;
    expect(response.body.splits[0].paymentType).to.equal(PaymentType.Card);
    expect(response.body.splits[0].customFields.seller).to.not.exist;
  });

  it("should update amount when splits uses isPersonal form", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 888;
    let request: any = {
      amount: 888,
      dateTime: `${date}T${time}`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Happy Lemon",
      purpose: "Peach Mango Tea",
      isTransactionSettled: true,
      transactionID: idMatchNumber,
      relatedTransactions: [
        {
          amount,
          id: `${idMatchNumber}|${cardToken}|${approvalCode}|Posted|N|${date}|${time}|${amount}`,
          type: 3,
          responseCode: "00",
        },
      ],
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Expenses.getByID(expenseID, 200);

    request = {
      amount: 700,
    };
    await Splits.create(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    const expense = response.body;
    request = {
      fields: {
        forex: {
          originatingCurrency: {
            amountRaw: 5000,
          },
        },
      },
    };
    await Splits.update({
      expenseID: expense.ID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].amount).to.equal(700);
    // TRAV-972 issue will not update amount and field.forex*
    request = {
      isPersonal: true,
    };
    await Splits.update({
      expenseID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });

    // Second Update
    request = {
      amount: 777,
    };
    await Splits.update({
      expenseID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].amount).to.equal(777);
  });
});
