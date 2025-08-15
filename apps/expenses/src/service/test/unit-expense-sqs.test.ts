import { describe, expect, it } from "vitest";

import { EventType, type ExpenseSQSRecordMessage, type IExpense } from "@core/center-sdk";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";

import { api, mockCtx as ctx, EventBus, Expenses, setup, SQS, testUsers } from "./setup-unit-tests";

describe(" Expense Editing with SQS records", function () {
  setup();

  it("consumes SQS event and updates expense with body", async function () {
    ctx.user = testUsers.spender;
    if (!ctx.user.toggles) ctx.user.toggles = ["travel.related.transactions"];

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: fake.date.past({ years: 1 }).toISOString(),
      mcc: "3001",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200);
    const expense: IExpense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    const expenseID = expense.ID;
    const { orgID } = ctx.user;
    expect(response.body.fields?.travel?.isTravelRelated).to.be.undefined;
    expect(response.body.hasTravelRelatedMerchant).to.be.undefined;

    const sampleBody: ExpenseSQSRecordMessage = {
      entityID: expenseID,
      entityType: "expense",
      eventType: EventType.update,
      orgID,
      payload: {
        ID: expenseID,
        fields: { travel: { isTravelRelated: true } },
        hasTravelRelatedMerchant: true,
        orgID,
      },
    };

    const result = await SQS.sendToLambda(api, sampleBody);
    expect(result.batchItemFailures).to.have.lengthOf(0);
    response = await Expenses.getByID(expenseID, 200, "pendingSettlement");
    expect(response.body.fields?.travel?.isTravelRelated).to.be.true;
    // TODO: Will be fixed in https://centerid.atlassian.net/browse/TRAV-1784
    // expect(response.body.hasTravelRelatedMerchant).to.be.true;
  });
});
