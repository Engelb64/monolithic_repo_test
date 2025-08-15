import { describe, expect, it } from "vitest";

import { Time } from "@core/common";

import {
  mockCtx as ctx,
  EventBus,
  Expenses,
  ExpenseSeeder,
  ExpenseTypes,
  FeatureFlags,
  setup,
  Splits,
  testET,
} from "./setup-unit-tests";

describe("Enriching Expense With Splits Scenarios", function () {
  setup();

  it("should update amount and forex field when exhange rate is 1", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 60545;

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Happy Lemon",
      purpose: "Bubble Waffle",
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
    const level2Data: any = {
      ID: expenseID,
      orgID: ctx.user.orgID,
      cardToken,
      last4: "9856",
      controlNumber: 1234,
      idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode,
      transactionDateTime: `${date} ${time}`,
      postedDateTime: `${date} ${time}`,
      type: "Posted",
      product: [],
      level2Data: {
        forex: {
          foreignCurrencyCode: "USD",
          billingCurrencyCode: "USD",
          crossBorderFee: 540,
          exchangeRate: 1,
          foreignAmount: 60005,
          postedAmount: amount,
        },
      },
    };

    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    await Expenses.getByID(expenseID, 200);

    request = {
      fields: {
        forex: {
          originatingCurrency: {
            amountRaw: 0,
          },
        },
      },
      dateTime: Time.now(),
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
      expenseID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].amount).to.equal(5000);
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(5000);
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountTotal).to.equal(5000);
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(5000);
    expect(response.body.splits[0].fields.forex.billingCurrency.amountTotal).to.equal(5000);
  });

  it("should be able to split and set amount on a split on an expense that has ForEx data in the same currency as org currency", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1,
      postedAmount: 11500,
      foreignAmount: 10000,
      foreignCurrencyCode: "USD",
    });

    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID!, level2Data);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 7500,
              },
            },
          },
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "New LibyanRads Store",
          dateTime: Time.now(),
          amount: 7600,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 7600,
              },
            },
          },
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);
    const forexData = level2Data?.level2Data?.forex?.[0];

    expect(response.body.fields).to.exist;
    expect(response.body.splits[0].amount).to.equal(request.splits[0].amount);
    expect(response.body.splits[1].amount).to.equal(request.splits[1].amount);
    expect(response.body.splits[0].fields.forex.exchangeRate).to.equal(forexData?.exchangeRate);
    expect(response.body.splits[1].fields.forex.exchangeRate).to.equal(forexData?.exchangeRate);
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountTotal).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.amountTotal).to.equal(
      request.splits[1].amount,
    );

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("should inject and enrich ForEx data to the unsubmitted expense that already has splits", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.forex).to.not.exist;

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "New LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.fields?.forex).to.not.exist;
    expect(response.body.splits[0].fields?.forex).to.not.exist;
    expect(response.body.splits[1].fields?.forex).to.not.exist;

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });
    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;
    const crossBorderFeeOriginatingCcy = Math.round(
      forexData.crossBorderFee / forexData.exchangeRate,
    );
    expect(response.body.fields.forex).to.exist;
    expect(response.body.fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      forexData.foreignAmount + crossBorderFeeOriginatingCcy,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      forexData.foreignAmount,
    );
    expect(response.body.fields.forex.originatingCurrency.crossBorderFee).to.equal(
      crossBorderFeeOriginatingCcy,
    );

    expect(response.body.fields.forex.billingCurrency.name).to.equal(forexData.billingCurrencyCode);
    expect(response.body.fields.forex.billingCurrency.amountTotal).to.equal(forexData.postedAmount);
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(
      forexData.postedAmount - forexData.crossBorderFee,
    );
    expect(response.body.fields.forex.billingCurrency.crossBorderFee).to.equal(
      forexData.crossBorderFee,
    );

    expect(response.body.splits[0].fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.splits[0].fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[0].amount / forexData.exchangeRate),
    );
    expect(response.body.splits[0].fields.forex.originatingCurrency.crossBorderFee).to.equal(0);
    expect(response.body.splits[0].fields.forex.billingCurrency.name).to.equal(
      forexData.billingCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountTotal).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.crossBorderFee).to.equal(0);

    expect(response.body.splits[1].fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.splits[1].fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.crossBorderFee).to.equal(0);
    expect(response.body.splits[1].fields.forex.billingCurrency.name).to.equal(
      forexData.billingCurrencyCode,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountTotal).to.equal(
      request.splits[1].amount,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.crossBorderFee).to.equal(0);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("should inject and enrich ForEx data to the submitted expense with splits", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.forex).to.not.exist;

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "New LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.fields?.forex).to.not.exist;
    expect(response.body.splits[0].fields?.forex).to.not.exist;
    expect(response.body.splits[1].fields?.forex).to.not.exist;

    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });

    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;
    const crossBorderFeeOriginatingCcy = Math.round(
      forexData.crossBorderFee / forexData.exchangeRate,
    );
    expect(response.body.fields.forex).to.exist;
    expect(response.body.fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      forexData.foreignAmount + crossBorderFeeOriginatingCcy,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      forexData.foreignAmount,
    );
    expect(response.body.fields.forex.originatingCurrency.crossBorderFee).to.equal(
      crossBorderFeeOriginatingCcy,
    );
    expect(response.body.fields.forex.billingCurrency.name).to.equal(forexData.billingCurrencyCode);
    expect(response.body.fields.forex.billingCurrency.amountTotal).to.equal(forexData.postedAmount);
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(
      forexData.postedAmount - forexData.crossBorderFee,
    );
    expect(response.body.fields.forex.billingCurrency.crossBorderFee).to.equal(
      forexData.crossBorderFee,
    );

    expect(response.body.splits[0].fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.splits[0].fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[0].amount / forexData.exchangeRate),
    );
    expect(response.body.splits[0].fields.forex.originatingCurrency.crossBorderFee).to.equal(0);
    expect(response.body.splits[0].fields.forex.billingCurrency.name).to.equal(
      forexData.billingCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountTotal).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.crossBorderFee).to.equal(0);

    expect(response.body.splits[1].fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.splits[1].fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.crossBorderFee).to.equal(0);
    expect(response.body.splits[1].fields.forex.billingCurrency.name).to.equal(
      forexData.billingCurrencyCode,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountTotal).to.equal(
      request.splits[1].amount,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.crossBorderFee).to.equal(0);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("should add the remaining pennies to the last split after enriching expense with splits - 2 splits", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 7500,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "New LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 7500,
        },
      ],
    };
    await Expenses.update(expenseID, request, 200);

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });
    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;

    const remainingPennies =
      response.body.fields.forex.originatingCurrency.amountTotal -
      response.body.splits[0].fields.forex.originatingCurrency.amountRaw;
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[0].amount / forexData.exchangeRate),
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.amountRaw).to.equal(
      remainingPennies,
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("should add the remaining pennies to the last split after enriching expense with splits - 3 splits", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 5000,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 5000,
        },
        {
          purpose: "One small plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 5000,
        },
      ],
    };
    await Expenses.update(expenseID, request, 200);

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });
    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);

    const remainingPennies =
      response.body.fields.forex.originatingCurrency.amountTotal -
      response.body.splits[0].fields.forex.originatingCurrency.amountRaw -
      response.body.splits[1].fields.forex.originatingCurrency.amountRaw;
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;

    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[0].amount / forexData.exchangeRate),
    ); // 3334
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );

    expect(response.body.splits[1].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[1].amount / forexData.exchangeRate),
    ); //3334
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );

    expect(response.body.splits[2].fields.forex.originatingCurrency.amountRaw).to.equal(
      remainingPennies,
    ); // 3332
    expect(response.body.splits[2].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[2].amount,
    );

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("shouldn't distribute remaining pennies after enriching expense with splits if the sum of split amounts != parent expense amount", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 16000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 7500,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: `${date}T${time}.000Z`,
          amount: 7500,
        },
      ],
    };
    await Expenses.update(expenseID, request, 200);

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });
    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;

    const remainingPennies =
      response.body.fields.forex.originatingCurrency.amountTotal -
      response.body.splits[0].fields.forex.originatingCurrency.amountRaw;
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[0].amount / forexData.exchangeRate),
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[0].amount,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.amountRaw).to.not.equal(
      remainingPennies,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(request.splits[1].amount / forexData.exchangeRate),
    );
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(
      request.splits[1].amount,
    );

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    expect(ctx.user.hasToggle("forms.splits.forex")).to.be.false;
  });

  it("should update amount and forex field when splits uses isPersonal form", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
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
    const level2Data: any = {
      ID: expenseID,
      orgID: ctx.user.orgID,
      cardToken,
      last4: "9856",
      controlNumber: 1234,
      idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode,
      transactionDateTime: `${date} ${time}`,
      postedDateTime: `${date} ${time}`,
      type: "Posted",
      product: [],
      level2Data: {
        forex: {
          foreignCurrencyCode: "EUR",
          billingCurrencyCode: "USD",
          crossBorderFee: 1500,
          exchangeRate: 1.4998,
          foreignAmount: 9000,
          postedAmount: amount,
        },
      },
    };

    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    await Expenses.getByID(expenseID, 200);

    request = {
      purpose: "One plutonium cell",
      amount: 700,
      merchantName: "LibyanRads Store",
      fields: {
        forex: {
          originatingCurrency: {
            amountRaw: 5000,
            name: "EUR",
          },
        },
      },
      dateTime: Time.now(),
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
      expenseID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].amount).to.equal(7499);
    expect(response.body.splits[0].fields.forex.billingCurrency?.amountRaw).to.equal(7499);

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
      fields: {
        forex: {
          originatingCurrency: {
            amountRaw: 1000,
          },
        },
      },
    };
    await Splits.update({
      expenseID,
      splitID: expense.splits[0].ID,
      body: request,
      expectedStatusCode: 200,
    });

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].amount).to.equal(1500);
    expect(response.body.splits[0].fields.forex?.billingCurrency?.amountRaw).to.equal(1500);
  });
});

describe("Not Enriching Expense With Splits Scenarios", function () {
  setup();

  it("should not inject and enrich ForEx data to the splits if forms.splits.forex is disabled", async function () {
    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;
    const expenseType = ExpenseTypes.find("Fuel");

    let request: any = {
      amount,
      dateTime: `${date}T${time}.000Z`,
      expenseTypeID: expenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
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
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.forex).to.not.exist;

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
        {
          purpose: "One regular plutonium cell",
          expenseTypeID: expenseType.ID,
          merchantName: "New LibyanRads Store",
          dateTime: Time.now(),
          amount: 7500,
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.fields?.forex).to.not.exist;
    expect(response.body.splits[0].fields?.forex).to.not.exist;
    expect(response.body.splits[1].fields?.forex).to.not.exist;

    const level2Data = ExpenseSeeder.createLevel2({
      expenseID,
      cardToken,
      idMatchNumber,
      approvalCode,
      date,
      time,
      crossBorderFee: 1500,
      exchangeRate: 1.4998,
      postedAmount: 15000,
      foreignAmount: 9000,
    });
    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);
    response = await Expenses.getByID(expenseID, 200);

    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;
    const crossBorderFeeOriginatingCcy = Math.round(
      forexData.crossBorderFee / forexData.exchangeRate,
    );
    expect(response.body.fields.forex).to.exist;
    expect(response.body.fields.forex.exchangeRate).to.equal(forexData.exchangeRate);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      forexData.foreignAmount + crossBorderFeeOriginatingCcy,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      forexData.foreignAmount,
    );
    expect(response.body.fields.forex.originatingCurrency.crossBorderFee).to.equal(
      crossBorderFeeOriginatingCcy,
    );
    expect(response.body.fields.forex.billingCurrency.name).to.equal(forexData.billingCurrencyCode);
    expect(response.body.fields.forex.billingCurrency.amountTotal).to.equal(forexData.postedAmount);
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(
      forexData.postedAmount - forexData.crossBorderFee,
    );
    expect(response.body.fields.forex.billingCurrency.crossBorderFee).to.equal(
      forexData.crossBorderFee,
    );

    expect(response.body.splits[0].fields?.forex).to.not.exist;
    expect(response.body.splits[1].fields?.forex).to.not.exist;
    expect(response.body.splits[0].amount).to.equal(request.splits[0].amount);
    expect(response.body.splits[1].amount).to.equal(request.splits[1].amount);
  });
});
