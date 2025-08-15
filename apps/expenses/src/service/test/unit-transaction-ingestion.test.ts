import { describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import {
  api,
  mockCtx as ctx,
  EventBus,
  expectUser,
  ExpenseForms,
  Expenses,
  setup,
  SNS,
  testET,
  testUsers,
  Transactions,
} from "./setup-unit-tests";

describe("Transaction Ingestion Scenarios", function () {
  setup();

  it.skip("non-transaction events should not be ingested", async function () {
    const i2cEvent = {
      Header: {
        UserId: "i2c User ID",
        Password: "Some password in the clear",
      },
      Card: {
        MemberId: ctx.user.ID,
        CardReferenceID: "some number",
      },
      Transaction: {
        NotificationEventId: (Transactions.notificationEventId++).toString(),
        CardAcceptor: {},
        Date: "2018-10-31",
        MessageType: "00",
        Time: "12:00:00",
        TransactionResponseCode: "00",
        TransactionId: Utils.newID(),
        TransactionType: "AA",
      },
    } as unknown as IDBEventItem;

    await SNS.sendWebhookMessage(api, i2cEvent);
  });

  it("declined transaction events should not be ingested", async function () {
    // const i2cEvent = {
    // 	Header: {
    // 		UserId: 'i2c User ID',
    // 		Password: 'Some password in the clear',
    // 	},
    // 	Card: {
    // 		MemberId: ctx.user.ID,
    // 		CardReferenceID: 'some number',
    // 	},
    // 	Transaction: {
    // 		NotificationEventId: (Transactions.notificationEventId++).toString(),
    // 		CardAcceptor: {},
    // 		Date: '2018-10-31',
    // 		MessageType: '0100',
    // 		Time: '12:00:00',
    // 		TransactionResponseCode: '00',
    // 		TransactionId: Utils.newID(),
    // 		TransactionType: '61',									// declined transaction
    // 	},
    // };

    const declinedEvent = Transactions.createDeclineTransaction({
      isoDate: "2021-12-12",
      isoTime: "12:00:00",
      spender: ctx.user.ID,
      amountInPennies: 123,
      cardReferenceID: "abc123",
      transferID: "card-token",
    });

    await SNS.sendWebhookMessage(api, declinedEvent);
  });

  it("transaction should not be ingested when the user exists in another environment", async function () {
    //ctx.env = "stage";
    ctx.user = testUsers.spenderInAnotherEnvironment;

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5411",
      amountInPennies: 12345,
      spenderUserID: testUsers.spenderInAnotherEnvironment.ID,
      transactionID: 31337,
      cardReferenceID: "card-in-other-env",
    });
    //ctx.env = "dev";
  });

  it("transaction should be ignored when card not in this environment (migrated users)", async function () {
    const amountInPennies = 12300;
    const i2cAuthEvent = Transactions.createAuthorizationTransaction({
      isoDate: "2018-10-31",
      isoTime: "12:02:00",
      spenderUserID: ctx.user.ID,
      mcc: "5411",
      amountInPennies,
      cardReferenceID: "card-in-other-env",
    });
    await SNS.sendWebhookMessage(api, i2cAuthEvent);
  });

  it("expense status should be 'pendingSettlement' when created from an authorization transaction", async function () {
    ctx.user = testUsers.spender;
    if (!ctx.user.toggles) ctx.user.toggles = [];

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
  });

  it("expense status should be 'unsubmitted' when created from an authorization transaction and a settlement transaction is received", async function () {
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");

    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
  });

  it("expense type should be set when transaction has a mapped merchant category code", async function () {
    const amountInPennies = 12300;
    const authEvent = Transactions.createAuthorizationTransaction({
      isoDate: "2018-10-31",
      isoTime: "12:00:00",
      spenderUserID: ctx.user.ID,
      mcc: "5411",
      amountInPennies,
      cardReferenceID: "216000055585",
    });
    await SNS.sendWebhookMessage(api, authEvent);

    const response = await Expenses.getByTransactionID(
      authEvent.content.idMatchNumber,
      200,
      "pendingSettlement",
    );
    const expense = response.body.items[0]!;
    expect(expense.expenseTypeID).to.exist;
    // @ts-expect-error TS18047
    expect(expense.expenseTypeID).to.equal(testET.diningExpenseType.ID);
  });

  it("policy should be set when the transaction is ingested and the expense is created", async function () {
    const amountInPennies = 12300;
    const authEvent = Transactions.createAuthorizationTransaction({
      isoDate: "2018-10-31",
      isoTime: "12:00:00",
      spenderUserID: ctx.user.ID,
      mcc: "5411",
      amountInPennies,
      cardReferenceID: "216000055585",
    });
    await SNS.sendWebhookMessage(api, authEvent);

    const response = await Expenses.getByTransactionID(
      authEvent.content.idMatchNumber,
      200,
      "pendingSettlement",
    );
    const expense = response.body.items[0]!;
    expect(expense.policyID).to.exist;
  });

  it("amount on existing expense should be updated from amount on a settlement transaction", async function () {
    ctx.user = testUsers.spender;

    let amountInPennies = 50000;
    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5411",
      amount: amountInPennies,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    const expense = response.body.items[0]!;
    expect(expense.amount).to.equal(amountInPennies);
    expectUser(expense, testUsers.spender);

    amountInPennies = 56500;
    await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5411",
      amountInPennies,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    response = await Expenses.getByID(expense.ID, 200, "unsubmitted");
    expect(response.body.amount).to.equal(amountInPennies);

    //Make sure the spender's name didn't change. CV3-1909.
    expectUser(response.body, testUsers.spender);
  });

  it("expense policy should change if amount change crosses into a new policy", async function () {
    ctx.user = testUsers.spender;

    //Receive an authorization for the amount without tip.
    let amountInPennies = 950;
    const transactionID = await EventBus.receiveAuthorization({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5411",
      amount: amountInPennies,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });
    let response = await Expenses.getByTransactionID(transactionID, 200, "pendingSettlement");
    let expense = response.body.items[0]!;
    expect(expense.amount).to.equal(amountInPennies);

    const expenseTypeID = testET?.diningExpenseType?.ID;

    response = await ExpenseForms.get({
      expenseTypeID: expenseTypeID!,
      amount: expense.amount,
      isPersonal: expense.isPersonal,
      expectedStatusCode: 200,
    });
    expect(response.body.items.length).to.equal(1);
    let form = response.body.items[0]!;
    let receiptsField = ExpenseForms.getFormField(form, "receipt");
    expect(receiptsField.required).to.be.false;

    //Receive a settlement where the final amount includes a tip.
    amountInPennies = 1100;
    await EventBus.receiveSettlement({
      dateTime: "2018-11-02T12:00:00",
      mcc: "5411",
      amountInPennies,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
      transferID: transactionID,
    });
    response = await Expenses.getByID(expense.ID, 200, "unsubmitted");
    expect(response.body.amount).to.equal(amountInPennies);

    response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    expense = response.body.items[0]!;
    expect(expense.amount).to.equal(amountInPennies);

    //Receipt should now be required.
    response = await ExpenseForms.get({
      expenseTypeID: expenseTypeID!,
      amount: expense.amount,
      isPersonal: expense.isPersonal,
      expectedStatusCode: 200,
    });
    expect(response.body.items.length).to.equal(1);
    form = response.body.items[0]!;
    receiptsField = ExpenseForms.getFormField(form, "receipt");
    expect(receiptsField.required).to.be.true;
  });
});
