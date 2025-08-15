import _ from "lodash";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { TravelDataUtils, type IAirfareBooking, type IExpense } from "@core/center-sdk";
import { Utils } from "@core/common";
import type { EventStoreBase } from "@core/dynamodb";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";

import { ExpensesProjector } from "../ExpensesProjector";
import { mockCtx as ctx, EventBus, Expenses, setup, testLog, testUsers } from "./setup-unit-tests";

describe("Travel Data Injection", { timeout: 30000 }, () => {
  setup();

  let getBookingByExpenseIDStub: MockInstance;

  beforeEach(() => {
    getBookingByExpenseIDStub = vi.spyOn(TravelDataUtils, "getBookings");
  });

  afterEach(() => {
    getBookingByExpenseIDStub.mockRestore();
    // DO NOT restore everything here. We still need other values handled in setup()
    // sinon.restore();
  });

  it("Should inject travel eventbus data into an Expense", async function () {
    ctx.user = testUsers.spender;
    if (!ctx.user.toggles) ctx.user.toggles = [];

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: fake.date.past().toISOString(),
      mcc: "3001",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200);
    let expense = response.body.items[0]!;

    const eventData = fake.travel.airfareBooking();
    eventData.expenseID = expense?.ID;
    eventData.orgID = expense.orgID;

    getBookingByExpenseIDStub.mockResolvedValue({ items: [eventData] });

    // A real event would submit a copy of eventData in the event, but modified data is better
    // for this test to confirm the data is loaded via TravelDataUtils.getBookingByExpenseID.
    testLog(`Submit booking event for transaction ID ${transactionID}...`);
    await EventBus.receiveBookingEvent(ctx.user.orgID, "created", {
      ...eventData,
      airfare: "notDeepEqual",
    });
    expect(getBookingByExpenseIDStub).toHaveBeenCalledOnce();

    // give things a second to catch up
    await Utils.wait(1000);

    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense).to.exist;
    Expect.exists(expense);
    const booking = expense.fields?.travel?.booking as IAirfareBooking;
    const expectedAirfare = _.cloneDeep(eventData.airfare);
    // TODO: delete this loop as part of https://centerid.atlassian.net/browse/CV3-21500
    for (const airfare of expectedAirfare) {
      // @ts-expect-error TS18048
      for (const leg of airfare.flightLegs) {
        // Augment the leg with the travelDate, which we expect getByID will also do.
        leg.travelDate = leg.departureDate;
      }
    }
    expect(booking?.airfare).to.deep.equal(expectedAirfare, "travel airfare should match");
  });

  // This mostly just tests that lodash.merge() works as expected, but does so by simulating
  // the event submitted by Level2DataEnrichment's handling of incoming forex data.
  it("Should not overwrite travel fields with forex fields", async function () {
    const orgID = Utils.newID();
    const expense: IExpense = {
      ID: Utils.newID(),
      orgID,
      fields: {
        travel: {
          booking: fake.travel.airfareBooking(),
        },
      },
      amount: fake.number.int(),
      approvals: [],
      costCenterID: fake.string.sample(),
      currencyCode: fake.string.sample(),
      dateTime: fake.date.past().toDateString(),
      events: [],
      expenseTypeID: fake.string.sample(),
      flags: [],
      hasSplits: fake.datatype.boolean(),
      isASplit: fake.datatype.boolean(),
      isMileage: fake.datatype.boolean(),
      isPersonal: fake.datatype.boolean(),
      isTransactionSettled: fake.datatype.boolean(),
      merchant: {
        categoryCode: "1000",
        name: fake.company.name(),
        rawName: fake.company.name(),
      },
      requiresAttention: fake.datatype.boolean(),
      splits: [],
      status: "unsubmitted",
      transactionID: fake.string.sample(),
      userFullName: testUsers.approver1.firstName,
      userFirstName: testUsers.approver1.firstName,
      userLastName: testUsers.approver1.lastName,
      userID: Utils.newID(),
    };
    const changes = {
      ID: expense.ID,
      fields: {
        level2Data: {
          forex: "a fake value here",
        },
      },
    };

    // @ts-expect-error TS18048
    const eventStore: EventStoreBase<IExpense> = ctx.params.eventStoreClient;
    // @ts-expect-error TS2345
    const event = eventStore.createEvent("update", expense.orgID, changes);
    const expenses = (await ExpensesProjector.project([expense], [event], ctx)) as any[];
    // @ts-expect-error TS18048
    expect(expense.fields.travel).to.deep.equal(expenses[0].fields?.travel);
    expect(changes.fields.level2Data).to.deep.equal(expenses[0].fields?.level2Data);
  });

  it("Should set isTravelRelated flag on a new booking", async function () {
    ctx.user = testUsers.spender;
    if (!ctx.user.toggles) ctx.user.toggles = ["travel.related.transactions"];

    const transactionID = await EventBus.receiveAuthorization({
      dateTime: fake.date.past().toISOString(),
      mcc: "3001",
      amount: 100,
      spenderUserID: ctx.user.ID,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200);
    let expense: IExpense = response.body.items[0]!;
    expect(expense?.ID, "should create expense").to.exist;
    Expect.exists(expense);

    const eventData = fake.travel.airfareBooking();
    eventData.expenseID = expense.ID;
    eventData.orgID = expense.orgID!;

    getBookingByExpenseIDStub.mockResolvedValue({ items: [eventData] });

    // A real event would submit a copy of eventData in the event, but modified data is better
    // for this test to confirm the data is loaded via TravelDataUtils.getBookingByExpenseID.
    testLog(`Submit booking event for transaction ID ${transactionID}...`);
    await EventBus.receiveBookingEvent(ctx.user.orgID, "created", {
      ...eventData,
      airfare: "notDeepEqual",
    });
    expect(getBookingByExpenseIDStub).toHaveBeenCalledOnce();

    // give things a second to catch up
    await Utils.wait(1000);

    response = await Expenses.getByID(expense.ID, 200);
    expense = response.body;
    expect(expense?.fields?.travel?.isTravelRelated).to.be.true;
  });
});
