import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import type { IDBEventItem } from "@core/dynamodb";
import { fake } from "@core/fake-data";

import { Expenses } from "../Expenses";
import { ExpensesProjector } from "../ExpensesProjector";
import { mockCtx as ctx, rawEvents, setup, testUsers } from "./setup-unit-tests";

describe("Projector Test - update from settlement", function () {
  setup();

  it("should replace name with settlement value", async function () {
    const preAuthEvent = rawEvents[0] as IDBEventItem;
    const settleEvent = rawEvents[1] as IDBEventItem;
    let expenses: IExpense[] = await ExpensesProjector.project(null, [preAuthEvent], ctx);
    expect(expenses.length).to.equal(1);
    let expense = expenses[0]!;
    expect(expense?.merchant.name == "UBER").to.be.true;
    expect(expense?.merchant.rawName == "UBR* PENDING.UBER.COM    SAN FRANCISCOCA").to.be.true;

    // apply the settle
    expenses = await ExpensesProjector.project(expenses, [settleEvent], ctx);
    expense = expenses[0]!;
    expect(expense?.merchant.name == "UBER").to.be.true;
    expect(expense?.merchant.rawName == "UBER                     HELP.UBER.COMCA").to.be.true;
  });

  it("should set rejected status on approver in approvers array", async () => {
    const preAuthEvent = rawEvents[0] as IDBEventItem;
    const settleEvent = rawEvents[1] as IDBEventItem;
    let expenses: IExpense[] = await ExpensesProjector.project(
      null,
      [preAuthEvent, settleEvent],
      ctx,
    );
    expect(expenses.length).to.equal(1);
    let expense = expenses[0]!;
    expense.approvers = [
      {
        dateTime: new Date().toISOString(),
        userID: testUsers.approver1.ID,
        userFullName: `${testUsers.approver1.firstName} ${testUsers.approver1.lastName}`,
        status: "approved",
      },
      {
        dateTime: new Date().toISOString(),
        userID: testUsers.approver2.ID,
        userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
        status: "pending",
      },
    ];
    expenses = await ExpensesProjector.project(
      [expense],
      [
        {
          key: ctx.user.orgID,
          timeStamp: new Date().toISOString(),
          entityType: "expense",
          eventType: "reject",
          data: {
            ID: expense.ID,
            status: "rejected",
            userID: testUsers.approver2.ID,
            userFullName: `${testUsers.approver2.firstName} ${testUsers.approver2.lastName}`,
          },
        },
      ],
      ctx,
    );
    expense = expenses[0]!;
    expect(expense.approvers?.[1]?.status).to.equal("rejected");
  });

  it("should reset amount if reversalFlag of transaction is P", async () => {
    const events = [
      {
        timeStamp: "2021-08-25T22:06:57.752Z",
        entityType: "expense",
        eventType: "create",
        key: "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd5",
        data: {
          ID: "5e88ead3-daa8-403e-9ca6-fe49d323047e",
          merchant: {
            name: "Hilton Garden Inn",
            categoryCode: "3604",
            ID: "b6ebe8d2-bc47-4200-b62b-413e485d3e05",
            rawName: "HILTON GARDEN INN WO   CORDOVA       TN",
          },
          amount: 100,
          dateTime: "2021-08-25T22:06:37.000Z",
          expenseTypeID: "673473cb-ea26-4abd-a9ca-910cc7603fef",
          costCenterID: "32269a7d-a7e3-4da2-a1e5-18f81f9966f8",
          transactionID: "04HHH52CN5",
        },
      },
      {
        timeStamp: "2021-08-26T10:51:55.607Z",
        entityType: "expense",
        eventType: "adjustAmount",
        key: "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd5",
        data: {
          postedDateTime: "2021-08-26T05:50:40.000Z",
          ID: "5e88ead3-daa8-403e-9ca6-fe49d323047e",
          merchantName: "HILTON GARDEN INN WO   CORDOVA       TN",
          transactionInfo: {
            amount: 200,
            id: "339M47L6F4|N/A|434857|Authorized|P|2021-08-26|05:50:40|17836",
            type: 2,
            responseCode: "13",
          },
          merchantData: {
            location: "HILTON GARDEN INN WO   CORDOVA       TN",
            name: "HILTON GARDEN INN WO   CORDOVA       TN",
            code: fake.helpers.replaceSymbols("##########"),
            addressLine1: "Hilton Address Line 1",
            addressLine2: "Hilton Address Line 2",
            city: "Cordova",
            state: "TN",
            zip: "38016",
          },
          transactionData: {
            cardPresence: Expenses.getCardPresence("02"),
            entryDescription: "Hilton entry description",
            deviceType: "Hilton POS device type",
            acquirerId: fake.cid.ID(),
          },
        },
      },
    ];

    const expenses: IExpense[] = await ExpensesProjector.project(null, events, ctx);

    expect(expenses.length).to.equal(1);

    // @ts-expect-error TS2532
    expect(expenses[0].amount).to.equal(200);
  });

  it("should project merchant transactionData", async () => {
    const event1 = {
      timeStamp: "2021-08-25T22:06:57.752Z",
      entityType: "expense",
      eventType: "create",
      key: "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd5",
      data: {
        ID: "5e88ead3-daa8-403e-9ca6-fe49d323047e",
        merchant: {
          name: "Hilton Garden Inn",
          categoryCode: "3604",
          ID: "b6ebe8d2-bc47-4200-b62b-413e485d3e05",
          rawName: "HILTON GARDEN INN WO   CORDOVA       TN",
        },
        amount: 100,
        dateTime: "2021-08-25T22:06:37.000Z",
        expenseTypeID: "673473cb-ea26-4abd-a9ca-910cc7603fef",
        costCenterID: "32269a7d-a7e3-4da2-a1e5-18f81f9966f8",
        transactionID: "04HHH52CN5",
        merchantData: {
          name: "HILTON GARDEN INN WO   CORDOVA       TN",
          location: "HILTON GARDEN INN WO   CORDOVA       TN",
          code: fake.helpers.replaceSymbols("##########"),
          addressLine1: "Hilton Address Line 1",
          city: "Cordova",
          state: "TN",
          zip: "38016",
        },
        transactionData: {
          cardPresence: Expenses.getCardPresence("02"),
          entryDescription: "Hilton entry description",
          deviceType: "Hilton POS device type",
          acquirerID: fake.cid.ID(),
        },
      },
    };
    const event2 = {
      timeStamp: "2021-08-26T10:51:55.607Z",
      entityType: "expense",
      eventType: "adjustAmount",
      key: "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd5",
      data: {
        postedDateTime: "2021-08-26T05:50:40.000Z",
        ID: "5e88ead3-daa8-403e-9ca6-fe49d323047e",
        merchantName: "HILTON GARDEN INN WO   CORDOVA       TN",
        transactionInfo: {
          amount: 200,
          id: "339M47L6F4|N/A|434857|Authorized|P|2021-08-26|05:50:40|17836",
          type: 2,
          responseCode: "13",
        },
        merchantData: {
          name: "HILTON GARDEN INN WO   CORDOVA       TN, updated",
          location: "HILTON GARDEN INN WO   CORDOVA       TN, updated",
          code: fake.helpers.replaceSymbols("##########"),
          addressLine1: "Hilton Address Line 1, updated",
          addressLine2: "Hilton Address Line 2, updated",
          city: "Cordova, updated",
          state: "TN, updated",
          zip: "38016, updated",
        },
        transactionData: {
          cardPresence: Expenses.getCardPresence("02"),
          entryDescription: "Hilton entry description, updated",
          deviceType: "Hilton POS device type, updated",
        },
      },
    };

    let expenses: IExpense[] = await ExpensesProjector.project(null, [event1], ctx);
    expect(expenses.length).to.equal(1, "should project expense create");
    // @ts-expect-error TS2532
    expect(expenses[0].transactionData).to.deep.equal(event1.data.transactionData);

    expenses = await ExpensesProjector.project(expenses, [event2], ctx);
    expect(expenses.length).to.equal(1, "should project expense adjustAmount");
    // Manually assign the values so we know _.merge() is still set up properly
    // @ts-expect-error TS2532
    expect(expenses[0].merchantData).to.deep.equal(
      {
        location: event2.data.merchantData.location,
        name: event2.data.merchantData.name,
        code: event2.data.merchantData.code,
        addressLine1: event2.data.merchantData.addressLine1,
        addressLine2: event2.data.merchantData.addressLine2,
        city: event2.data.merchantData.city,
        state: event2.data.merchantData.state,
        zip: event2.data.merchantData.zip,
      },
      "merchatData matches merged values from both events",
    );
    // @ts-expect-error TS2532
    expect(expenses[0].transactionData).to.deep.equal(
      {
        cardPresence: event2.data.transactionData.cardPresence,
        entryDescription: event2.data.transactionData.entryDescription,
        deviceType: event2.data.transactionData.deviceType,
        acquirerID: event1.data.transactionData.acquirerID,
      },
      "transasctionData matches merged values from both events",
    );
  });
});
