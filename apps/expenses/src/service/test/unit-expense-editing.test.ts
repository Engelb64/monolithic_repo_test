import { describe, expect, it } from "vitest";

import { DistanceModeType, type IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import { MongoExpense } from "../MongoExpense";
import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  Expenses,
  ExpenseTypes,
  FeatureFlags,
  Forms,
  Receipts,
  setup,
  testET,
  testUsers,
} from "./setup-unit-tests";

describe("Forms On: Expense Editing", function () {
  setup();

  it("should set amount properly OOP expense", async function () {
    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      amount: 99,
    };
    let response = await Expenses.create(request, 200);
    expect(response.body.amount).to.equal(request.amount);

    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(request.amount);
    const request2: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: { forex: { originatingCurrency: { amountRaw: 88 } } },
    };
    response = await Expenses.create(request2, 200);
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      request2.fields.forex.originatingCurrency.amountRaw,
    );
    expect(response.body.amount).to.equal(request2.fields.forex.originatingCurrency.amountRaw);
  });

  it("should be able to update specific properties passed in fields object", async function () {
    const nowTime = Time.now();
    const rate = Forms.getRateFromDate(nowTime);
    const request: any = {
      // amount: 0,
      dateTime: nowTime,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    expect(response.body.fields.forex.originatingCurrency.name).to.equal("USD");

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal("USD");

    const fields = {
      forex: {
        originatingCurrency: {
          name: "CAD",
        },
      },
    };

    response = await Expenses.update(expenseID, { fields }, 200);

    expect(response.body.fields.forex.billingCurrency.name).to.equal("USD");
    expect(response.body.fields.forex.billingCurrency.symbol).to.equal("$");
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(response.body.amount);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fields.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.symbol).to.equal("CA$");
    expect(response.body.fields.forex.exchangeRate).to.equal(rate);

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields.forex.billingCurrency.name).to.equal("USD");
    expect(response.body.fields.forex.billingCurrency.amountRaw).to.equal(response.body.amount);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fields.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.exchangeRate).to.equal(rate);

    const fieldsDiff = {
      forex: {
        originatingCurrency: {
          name: "EUR",
          amountRaw: 66500,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields: fieldsDiff }, 200);

    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsDiff.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      Math.round(fieldsDiff.forex.originatingCurrency.amountRaw),
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      Math.round(fieldsDiff.forex.originatingCurrency.amountRaw),
    );
    expect(response.body.fields.forex.exchangeRate).to.equal(rate);
    expect(response.body.amount).to.equal(
      Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rate),
    );

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsDiff.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsDiff.forex.originatingCurrency.amountRaw,
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      fieldsDiff.forex.originatingCurrency.amountRaw,
    );
    expect(response.body.fields.forex.exchangeRate).to.equal(rate);
    expect(response.body.amount).to.equal(
      Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rate),
    );

    // should ignore updates to amount field when there is forex OOP on an expense and the feature flag is on
    const amount = {
      amount: 10000,
    };

    response = await Expenses.update(expenseID, { amount }, 200);

    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsDiff.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsDiff.forex.originatingCurrency.amountRaw,
    );
    expect(response.body.fields.forex.originatingCurrency.amountTotal).to.equal(
      fieldsDiff.forex.originatingCurrency.amountRaw,
    );
    expect(response.body.amount).to.equal(
      Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rate),
    );
  });

  // Checks fix for "CV3-17493 OOP Expense should be able to have 0 amout"
  it("should provide ability to set amount to 0 when editing OOP expense", async function () {
    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    const fieldsUpdates: any = {
      forex: {
        originatingCurrency: {
          name: "CAD",
          amountRaw: 66500,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields: fieldsUpdates }, 200);
    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsUpdates.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsUpdates.forex.originatingCurrency.amountRaw,
    );

    // test sending both amountRaw and name in the update
    const fieldsUpdates2 = {
      forex: {
        originatingCurrency: {
          name: "CAD",
          amountRaw: 0,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields: fieldsUpdates2 }, 200);

    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsUpdates.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsUpdates2.forex.originatingCurrency.amountRaw,
    );

    const fieldsUpdates3 = {
      forex: {
        originatingCurrency: {
          amountRaw: 12400,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields: fieldsUpdates3 }, 200);
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsUpdates3.forex.originatingCurrency.amountRaw,
    );

    // test sending only { 'fields.forex.originatingCurrency.amountRaw': 0 } in the update instead
    const fieldsUpdates4 = {
      forex: {
        originatingCurrency: {
          amountRaw: 0,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields: fieldsUpdates4 }, 200);

    expect(response.body.fields.forex.originatingCurrency.name).to.equal(
      fieldsUpdates.forex.originatingCurrency.name,
    );
    expect(response.body.fields.forex.originatingCurrency.amountRaw).to.equal(
      fieldsUpdates4.forex.originatingCurrency.amountRaw,
    );
  });

  it("should be able to get new exchange rate property when only dateTime changed", async function () {
    const nowTime = Time.now();
    const rate = Forms.getRateFromDate(nowTime);

    const request: any = {
      dateTime: nowTime,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    const fields = {
      forex: {
        originatingCurrency: {
          name: "CAD",
          amountRaw: 66500,
        },
      },
    };

    response = await Expenses.update(expenseID, { fields }, 200);

    expect(response.body.fields.forex.exchangeRate).to.equal(rate);

    const fieldsDiff = {
      dateTime: Time.addMilliseconds(nowTime, -1999999999),
    };

    const newRate = Forms.getRateFromDate(fieldsDiff.dateTime);
    response = await Expenses.update(expenseID, fieldsDiff, 200);

    expect(response.body.fields.forex.exchangeRate).to.equal(newRate);
    expect(response.body.amount).to.equal(
      Math.round(fields.forex.originatingCurrency.amountRaw * newRate),
    );
  });

  it("should not pre-populate non-forex card(non-oop) with defaultValue for originating currency", async function () {
    const request: any = {
      amount: 5000,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    expect(response.body.fields?.forex?.originatingCurrency?.name).to.be.undefined;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.fields?.forex?.originatingCurrency?.name).to.be.undefined;
  });

  it("should be able to update specific properties passed in splits fields object", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 4000;

    let request: any = {
      amount,
      dateTime: `${date}T${time}`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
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
    expect(response.body.fields).to.not.exist;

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
          foreignCurrencyCode: "CAD",
          billingCurrencyCode: "USD",
          crossBorderFee: 335,
          exchangeRate: 0.75,
          foreignAmount: 5333,
          postedAmount: amount,
        },
      },
    };

    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    await Expenses.getByID(expenseID, 200);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 2200,
        },
        {
          purpose: "One regular plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                name: "EUR",
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };
    response = await Expenses.update(expenseID, request, 200);
    expect(response.body.splits[0].fields.forex.originatingCurrency.name).to.equal(
      level2Data.level2Data.forex.foreignCurrencyCode,
    );
    expect(response.body.splits[1].fields.forex.originatingCurrency.name).to.equal(
      level2Data.level2Data.forex.foreignCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(0);
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(0);

    expect(response.body.splits[0].fields.forex.exchangeRate).to.equal(
      level2Data.level2Data.forex.exchangeRate,
    );
    expect(response.body.splits[1].fields.forex.exchangeRate).to.equal(
      level2Data.level2Data.forex.exchangeRate,
    );
    expect(response.body.splits[0].amount).to.equal(0);
    expect(response.body.splits[1].amount).to.equal(0);
    // response = await Expenses.getByID(expenseID, 200);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 3000,
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
        {
          purpose: "One regular plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 500,
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.not.equal(0);
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.not.equal(0);
    expect(response.body.splits[0].amount).to.not.equal(0);
    expect(response.body.splits[1].amount).to.not.equal(0);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
  });

  it("removes the forex fields when toggle feature is disabled", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 4000;

    let request: any = {
      amount,
      dateTime: `${date}T${time}`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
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
    expect(response.body.fields).to.not.exist;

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
          foreignCurrencyCode: "CAD",
          billingCurrencyCode: "USD",
          crossBorderFee: 335,
          exchangeRate: 0.75,
          foreignAmount: 5333,
          postedAmount: amount,
        },
      },
    };

    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    await Expenses.getByID(expenseID, 200);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 2200,
        },
      ],
    };
    response = await Expenses.update(expenseID, request, 200);
    expect(response.body.splits[0].fields.forex.originatingCurrency.name).to.equal(
      level2Data.level2Data.forex.foreignCurrencyCode,
    );
    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(0);

    expect(response.body.splits[0].fields.forex.exchangeRate).to.equal(
      level2Data.level2Data.forex.exchangeRate,
    );
    expect(response.body.splits[0].amount).to.equal(0);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 3000,
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.splits[0].fields.forex.originatingCurrency.amountRaw).to.equal(3000);
    expect(response.body.splits[0].amount).to.not.equal(0);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);

    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.amount).to.equal(4000);
    expect(response.body.splits[0].amount).to.equal(2250);
    expect(response.body.splits[0].fields?.forex?.billingCurrency?.amountRaw).to.be.undefined;
    expect(response.body.splits[0].fields?.forex?.originatingCurrency?.amountRaw).to.be.undefined;
  });

  it("Should not have any originatingCurrency.amountRaw field if there's no enriched forex data", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 4000;

    let request: any = {
      amount,
      dateTime: `${date}T${time}`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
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
    expect(response.body.fields).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields).to.not.exist;

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
          amount: 2200,
        },
        {
          purpose: "One regular plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          amount: 1000,
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };
    await Expenses.update(expenseID, request, 200);

    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.splits[0].fields?.forex?.originatingCurrency?.amountRaw).to.be.undefined;
    expect(response.body.splits[1].fields?.forex?.originatingCurrency?.amountRaw).to.be.undefined;

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
  });

  it("Distributes the pennies left over from forex conversion to the last split", async function () {
    FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

    const idMatchNumber = "04C7HR8Y7Z";
    const cardToken = "222U24J3X7";
    const approvalCode = 124846;
    const date = "2021-09-29";
    const time = "12:41:17";
    const amount = 15000;

    let request: any = {
      amount,
      dateTime: `${date}T${time}`,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Si, Tengo Bananas",
      purpose: "Buscando bananas",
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
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 5000,
                name: "EUR",
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
        {
          purpose: "One regular plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 5000,
                name: "EUR",
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(7499);
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(7501);

    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      splits: [
        {
          purpose: "One large plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 5003,
                name: "EUR",
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
        {
          purpose: "One regular plutonium cell",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          fields: {
            forex: {
              originatingCurrency: {
                amountRaw: 4997,
                name: "EUR",
              },
            },
          },
          merchantName: "LibyanRads Store",
          dateTime: Time.now(),
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    response = await Expenses.getByID(expenseID, 200);

    expect(response.body.splits[0].fields.forex.billingCurrency.amountRaw).to.equal(7503);
    expect(response.body.splits[1].fields.forex.billingCurrency.amountRaw).to.equal(7497);

    FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
  });

  it("should not pre-populate expenses with defaultValue for traveler", async function () {
    FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    const request: any = {
      amount: 500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.be.undefined;
    expect(response.body.fields?.travel?.travelerID).to.be.undefined;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.be.undefined;
    expect(response.body.fields?.travel?.travelerID).to.be.undefined;

    FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);
  });

  it("should set fields.travel.travelerID to userID if travel.related.transactions is enabled and isTravelRelated is toggled on", async function () {
    FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    const request: any = {
      amount: 500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "AirFrance",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    expect(response.body.userID).to.equal(ctx.user.ID);
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.be.undefined;
    expect(response.body.fields?.travel?.travelerID).to.be.undefined;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.be.undefined;
    expect(response.body.fields?.travel?.travelerID).to.be.undefined;

    const fields = { travel: { isTravelRelated: true } };
    response = await Expenses.update(expenseID, { fields }, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.true;
    expect(response.body.fields?.travel?.travelerID).to.equal(response.body.userID);

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.true;
    expect(response.body.fields?.travel?.travelerID).to.equal(response.body.userID);

    FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);
  });

  it("shouldn't set fields.travel.travelerID if travel.related.transactions is enabled and isTravelRelated is toggled off", async function () {
    FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    const request: any = {
      amount: 500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "AirFrance",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    expect(response.body.userID).to.equal(ctx.user.ID);
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.not.exist;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields).to.not.exist;
    expect(response.body.fields?.travel?.isTravelRelated).to.not.exist;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    const fields = { travel: { isTravelRelated: false } };
    response = await Expenses.update(expenseID, { fields }, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.false;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.false;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);
  });

  it("should unset travel related fields if travel.related.transactions is enabled and isTravelRelated is toggled on/off", async function () {
    FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    const request: any = {
      amount: 500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "AirFrance",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    expect(response.body.userID).to.equal(ctx.user.ID);
    expect(response.body.fields).to.not.exist;

    const fields = { travel: { isTravelRelated: true } };
    response = await Expenses.update(expenseID, { fields }, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.true;
    expect(response.body.fields?.travel?.travelerID).to.equal(response.body.userID);

    response = await Expenses.update(
      expenseID,
      { fields: { travel: { isTravelRelated: false } } },
      200,
    );
    expect(response.body.fields?.travel?.isTravelRelated).to.be.false;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.fields?.travel?.isTravelRelated).to.be.false;
    expect(response.body.fields?.travel?.travelerID).to.not.exist;

    FeatureFlags.withdrawFeatureFlags(["travel.related.transactions"], ctx.user);
  });

  it("FM should be able to edit an existing expense - updating expenseType", async function () {
    const cleaningServicesExpenseType = ExpenseTypes.find("Cleaning Services");

    const request: any = {
      amount: 3999,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Got Bananas?",
      purpose: "i love bananas - so tasty",
      isTransactionSettled: true,
    };

    // spender creates an expense
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Receipts.simulateUpload(expenseID, ctx.user.orgID, ctx);
    await Expenses.submit(expenseID, 200);

    // FM modifies the expenseType
    ctx.user = testUsers.financeManager;
    await Expenses.update(expenseID, { expenseTypeID: cleaningServicesExpenseType.ID }, 200);
    response = await Expenses.getByID(expenseID, 200);
    const updatedExpense: IExpense = response.body;
    // verify expenseTypeName is set
    expect(updatedExpense.expenseTypeName).to.equal(cleaningServicesExpenseType.name);

    const mongo = new MongoExpense(ctx);
    const expense = await mongo.getById(expenseID);
    Expect.exists(expense);

    expect(expense.expenseTypeName).to.equal(cleaningServicesExpenseType.name);
  });

  it("Admin user should be able to clear custom field on expenses", async function () {
    const idMatchNumber = "04C7HR8Y7frg";
    const request: any = {
      amount: 10,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "QA expense",
      purpose: "QA expense",
      isTransactionSettled: true,
      transactionID: idMatchNumber,
      customFields: {
        airlines_123: "test",
      },
      postedDateTime: Time.now(),
    };

    const response = await Expenses.create(request, 200);
    Expect.exists(response.body.ID);
    //Admin user as default
    ctx.user = testUsers.root;
    try {
      await Expenses.removeCustomField(ctx.user.orgID, "customFields.airlines_123", 204);
    } finally {
      // FM modifies as default
      ctx.user = testUsers.spender;
    }
  });

  it("should return the requested expense when it exists", async function () {
    const request: any = {
      amount: 4500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      notes: "These are my notes.",
      purpose: "I need petro!",
    };

    let response = await Expenses.create(request, 200);
    Expect.exists(response.body.ID);
    const expenseID: string = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.ID).to.equal(expenseID);
    expect(response.body.currentApprover).to.not.exist;
  });

  it("should include the user's ID and full name", async function () {
    const request: any = {
      amount: 4500,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      notes: "These are my notes.",
      purpose: "I need petro!",
    };

    let response = await Expenses.create(request, 200);
    response = await Expenses.getByID(response.body.ID, 200);
    expect(response.body.userID).to.equal(ctx.user.ID);
    expect(response.body.userFullName).to.equal(`${ctx.user.firstName} ${ctx.user.lastName}`);
  });

  it("should return 404 when an expense can't be found", async function () {
    await Expenses.getByID("11111111-2222-3333-4444-555555555555", 404);
  });

  it("spender should be able to make an expense personal", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.isPersonal).to.be.false;

    response = await Expenses.update(expenseID, { isPersonal: true }, 200);
    expect(response.body.isPersonal).to.be.true;

    response = await Expenses.update(expenseID, { isPersonal: false }, 200);
    expect(response.body.isPersonal).to.be.false;
  });

  it("spender should be able to add attendees", async function () {
    ctx.user = testUsers.spender;

    //Create a dining expense...
    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "5813",
      amountInPennies: 100,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response: any = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    //Add attendees...
    const request = {
      attendees: [
        { fullName: "Fred Flintstone", relationship: "Construction Contractor" },
        { fullName: "Wilma Flintstone", relationship: "Assistant" },
        { fullName: "Betty Rubble", relationship: "Assistant" },
      ],
      purpose: "Wining and dining.",
    };
    await Expenses.update(expense.ID, request, 200);

    response = await Expenses.getByID(expense.ID, 200, "readyToSubmit");
    expect(response.body.requiresAttention).to.be.false;
    Expect.exists(response.body.attendees);
    expect(response.body.attendees.length).to.equal(3);
    expect(response.body.attendees[0].fullName).to.equal("Fred Flintstone");
    expect(response.body.attendees[1].fullName).to.equal("Wilma Flintstone");
    expect(response.body.attendees[2].fullName).to.equal("Betty Rubble");
  });

  it("spender should be able to get a list of previously entered attendees", async function () {
    const request = { httpMethod: "GET", url: "/v3.0/attendees" };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);

    //Expect three attendees, in alphabetical order.
    expect(response.body.length).to.equal(3);
    expect(response.body[0].fullName).to.equal("Betty Rubble");
    expect(response.body[0].relationship).to.equal("Assistant");

    expect(response.body[1].fullName).to.equal("Fred Flintstone");
    expect(response.body[1].relationship).to.equal("Construction Contractor");

    expect(response.body[2].fullName).to.equal("Wilma Flintstone");
    expect(response.body[2].relationship).to.equal("Assistant");
  });

  it("the expense should update when the inputs are valid", async function () {
    const merchantName = "Arco";
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName,
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    const notes = "These are my notes...";
    const purpose = "Updated purpose";

    request = {
      //merchantName: "Arco (Kennydale Hill), Renton, WA",
      dateTime: Time.now(),
      notes,
      purpose,
    };
    response = await Expenses.update(expenseID, request, 200);

    expect(response.body.merchant.name).to.equal(merchantName);
    expect(response.body.notes).to.equal(notes);
    expect(response.body.purpose).to.equal(purpose);

    request = {
      dateTime: "DEC12",
      notes,
      purpose,
    };
    await Expenses.update(expenseID, request, 400);
  });

  it("a spender should be able to update the notes property", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.notes).to.not.exist;

    response = await Expenses.update(expenseID, { notes: "Now I have some notes" }, 200);
    expect(response.body.notes).to.equal("Now I have some notes");
  });

  it("should be able to update custom text property", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.notes).to.not.exist;

    response = await Expenses.update(
      expenseID,
      { "customFields.notes": "Now I have some notes" },
      200,
    );

    expect(response.body.customFields.notes).to.equal("Now I have some notes");
  });

  it("should be able to update custom list property", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.airlines_123).to.equal("other");

    await Expenses.update(expenseID, { "customFields.airlines_123": "delta" }, 200);

    response = await Expenses.getByID(expenseID, 200, "readyToSubmit");
    expect(response.body.customFields.airlines_123).to.equal("delta");
  });

  it("should be able to update custom list property by ID", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.airlines_123).to.equal("other");

    response = await Expenses.update(expenseID, { "customFields.airlines_123": "234-5" }, 200);

    expect(response.body.customFields.airlines_123).to.equal("delta");
  });

  it("should update custom list property with default value", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
      customFields: {
        airlines_123: "previous",
      },
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.airlines_123).to.equal("previous");

    response = await Expenses.update(expenseID, { "customFields.airlines_123": "other" }, 200);

    expect(response.body.customFields.airlines_123).to.equal("other");
  });

  it("should update custom list property with previous value", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
      customFields: {
        airlines_123: "previous",
      },
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.airlines_123).to.equal("previous");

    response = await Expenses.update(expenseID, { "customFields.airlines_123": "previous" }, 200);

    expect(response.body.customFields.airlines_123).to.equal("previous");
  });

  // Skip until field value validation is implemented in Forms service.
  it.skip("should not update custom list property with unknown value", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.airlines_123).to.equal("other");

    response = await Expenses.update(
      expenseID,
      { "customFields.airlines_123": "Now I have some notes" },
      400,
    );
    expect(response.body.customFields.airlines_123).to.equal("other");
  });

  it("should be able to update multiple custom properties", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.notes).to.not.exist;

    const updates = {
      "customFields.notes": "Now I have some notes",
      "customFields.airlines_123": "delta",
    };

    response = await Expenses.update(expenseID, updates, 200);

    expect(response.body.customFields.airlines_123).to.equal("delta");
    expect(response.body.customFields.notes).to.equal("Now I have some notes");
  });

  it("should be able to update multiple custom properties passed in customFields object", async function () {
    const request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isPersonal: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.notes).to.not.exist;

    const customFields = {
      notes: "Now I have some notes",
      airlines_123: "delta",
    };

    response = await Expenses.update(expenseID, { customFields }, 200);

    expect(response.body.customFields.airlines_123).to.equal("delta");
    expect(response.body.customFields.notes).to.equal("Now I have some notes");
  });

  it("values in unknown fields should be ignored", async function () {
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = { unknownField: "I want to inject a bad value! 3:-)" };
    response = await Expenses.update(expenseID, request, 200);
    expect(response.body.unknownField).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.unknownField).to.not.exist;
  });

  it("values in unknown custom fields should be ignored", async function () {
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = { "customFields.unknownField": "I want to inject a bad value! 3:-)" };
    response = await Expenses.update(expenseID, request, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.unknownField).to.not.exist;

    response = await Expenses.getByID(expenseID, 200);
    Expect.exists(response.body.customFields);
    expect(response.body.customFields.unknownField).to.not.exist;
  });

  it("values that do not change data should be ignored", async function () {
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Gas",
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = { purpose: "Petrol" };
    response = await Expenses.update(expenseID, request, 200);
    //Get the expense and ensure there is only a create event. Update should have been a NOOP.
    expect(response.body.events.length).to.equal(2);

    //Indicate no receipt affidavit exists.
    request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
    };
    response = await Expenses.update(expenseID, request, 200);
    //Get the expense and ensure there are two events: one for create, and one update.
    expect(response.body.events.length).to.equal(3);
    expect(response.body.events[2].values.receiptAffidavit).to.exist;
    expect(response.body.events[2].values.receiptAffidavit.receiptAffidavitAvailable).to.equal(
      true,
    );

    //Simulate saving the unedited form like iOS does. It should result in a NOOP.
    request = {
      purpose: "Gasoline",
      receiptAffidavit: {
        receiptAffidavitAvailable: false,
      },
    };
    response = await Expenses.update(expenseID, request, 200);
    //There should be a third event, with only receipt affidavit changed.
    expect(response.body.events.length).to.equal(4);
    expect(response.body.events[3].values.merchant).to.not.exist;
    expect(response.body.events[3].values.receiptAffidavit.receiptAffidavitAvailable).to.equal(
      false,
    );

    //Do one final update where all values are the same. There shouldn't be a new event.
    response = await Expenses.update(expenseID, request, 200);
    expect(response.body.events.length).to.equal(4);

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.events.length).to.equal(4);
  });

  it("the policyID should change when the expense is marked personal", async function () {
    const amountInPennies = 15000;
    const request: any = {
      amount: amountInPennies, //Make more than $75 so the service will require receipts.
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200, "unsubmitted");
    const originalPolicyID = response.body.policyID;

    //Update the expense.
    response = await Expenses.update(expenseID, { isPersonal: true }, 200);
    Expect.exists(response.body.policyID);
    const newPolicyID = response.body.policyID;

    //Make sure it changed.
    expect(newPolicyID).to.not.equal(originalPolicyID);
  });

  it("changes to attendees should be reflected in the expense", async function () {
    function verifyAttendees(expected, actual) {
      expect(actual.length).to.equal(expected.length);
      for (let i = 0; i < attendees.length; i++) {
        expect(actual[i].fullName).to.equal(expected[i].fullName);
        expect(actual[i].relationship).to.equal(expected[i].relationship);
      }
    }

    const attendees = [{ fullName: "John Doe", relationship: "Client" }];

    const amountInPennies = 15000;
    const request: any = {
      amount: amountInPennies, //Make more than $75 so the service will require receipts.
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.diningExpenseType.ID,
      merchantName: "El Gaucho",
      purpose: "Schmoozing",
      attendees,
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    response = await Expenses.getByID(expenseID, 200, "unsubmitted");
    verifyAttendees(attendees, response.body.attendees);

    //Add an attendee and verify.
    attendees.push({ fullName: "Jane Doe", relationship: "Client" });
    response = await Expenses.update(expenseID, { attendees }, 200);
    verifyAttendees(attendees, response.body.attendees);

    //Remove the first attendee and verify.
    attendees.splice(0, 1);
    response = await Expenses.update(expenseID, { attendees }, 200);
    verifyAttendees(attendees, response.body.attendees);

    //Remove the last attendee and verify.
    attendees.splice(0, 1);
    response = await Expenses.update(expenseID, { attendees }, 200);
    verifyAttendees(attendees, response.body.attendees);
  });

  it("should select the correct policies when switching from business to personal and back", async function () {
    const amountInPennies = 15000;
    const request: any = {
      amount: amountInPennies, //Make more than $75 so the service will require receipts.
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    response = await Expenses.getByID(expenseID, 200, "unsubmitted");
    Expect.exists(response.body.policyID);
    const originalPolicyID = response.body.policyID;

    //Change the expense type to personal.
    response = await Expenses.update(expenseID, { isPersonal: true }, 200);
    Expect.exists(response.body.policyID);
    const newPolicyID = response.body.policyID;
    expect(newPolicyID).to.not.equal(originalPolicyID);

    //Now change it back. Policy should be what it was before becoming personal.
    response = await Expenses.update(expenseID, { isPersonal: false }, 200);
    Expect.exists(response.body.policyID);
    const currentPolicyID = response.body.policyID;
    expect(currentPolicyID).to.equal(originalPolicyID);

    //Add business purpose and make sure it sticks.
    response = await Expenses.update(expenseID, { purpose: "Fixing a bug" }, 200);
    expect(response.body.purpose).to.equal("Fixing a bug");
    expect(response.body.policyID).to.equal(originalPolicyID);
  });

  it("syncStatus should be persisted on an expense and it's splits", async function () {
    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 60000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;
    const expenseID = expense.ID;

    const parentErrors = ["Bad error", "Not that bad error", "Just error"];
    const splitsErrors = { someID: ["Err"] };
    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          splitsErrors,
          errors: [],
          exportDateTime: Time.now(),
        },
      },
      200,
    );
    expect(response.body.exportInfo.status).to.equal("success");
    expect(response.body.exportInfo.splitsErrors).to.not.exist;

    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          splitsErrors: {},
          errors: parentErrors,
          exportDateTime: Time.now(),
        },
      },
      200,
    );

    expect(response.body.exportInfo.status).to.equal("error");
    Expect.exists(response.body.exportInfo.errors);
    expect(response.body.exportInfo.splitsErrors).to.not.exist;

    response = await Expenses.update(
      expenseID,
      {
        splits: [
          {
            purpose: "One plutonium cell",
            expenseTypeID: expense.expenseTypeID,
            amount: 30000,
            merchantName: "LibyanRads Store",
            dateTime: expense.dateTime,
          },
          {
            purpose: "One plutonium cell",
            expenseTypeID: expense.expenseTypeID,
            amount: 30000,
            merchantName: "LibyanRads Store",
            dateTime: expense.dateTime,
          },
        ],
      },
      200,
    );

    const firstSplitID = response.body.splits[0].ID;
    const secondSplitID = response.body.splits[1].ID;

    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          splitsErrors: { [firstSplitID]: [] },
          errors: parentErrors,
          exportDateTime: Time.now(),
        },
      },
      200,
    );

    expect(response.body.exportInfo.status).to.equal("error");
    Expect.exists(response.body.exportInfo.errors);
    expect(response.body.exportInfo.splitsErrors).to.not.exist;
    expect(response.body.splits[0].exportInfo.status).to.equal("success");
    expect(response.body.splits[1].exportInfo).to.not.exist;

    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          splitsErrors: { [firstSplitID]: [], [secondSplitID]: [] },
          errors: parentErrors,
          exportDateTime: Time.now(),
        },
      },
      200,
    );

    // We don't expect to have error status if there are no splits errors, expense has splits and all splits was exported
    expect(response.body.exportInfo.status).to.equal("success");
    Expect.exists(response.body.exportInfo.errors);
    expect(response.body.exportInfo.splitsErrors).to.not.exist;
    expect(response.body.splits[0].exportInfo.status).to.equal("success");
    expect(response.body.splits[1].exportInfo.status).to.equal("success");

    splitsErrors[firstSplitID] = ["First error"];
    splitsErrors[secondSplitID] = [];
    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          errors: parentErrors,
          splitsErrors,
          exportDateTime: Time.now(),
        },
      },
      200,
    );
    expect(response.body.exportInfo.status).to.equal("error");
    expect(response.body.exportInfo.splitsErrors).to.not.exist;
    expect(response.body.splits[0].exportInfo.status).to.equal("error");
    expect(response.body.splits[1].exportInfo.status).to.equal("success");

    splitsErrors[firstSplitID] = [];
    splitsErrors[secondSplitID] = ["Second error"];
    response = await Expenses.update(
      expenseID,
      {
        exportInfo: {
          errors: parentErrors,
          splitsErrors,
          exportDateTime: Time.now(),
        },
      },
      200,
    );
    expect(response.body.exportInfo.status).to.equal("error");
    expect(response.body.exportInfo.splitsErrors).to.not.exist;
    expect(response.body.splits[0].exportInfo.status).to.equal("success");
    expect(response.body.splits[1].exportInfo.status).to.equal("error");

    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.exportInfo.status).to.equal("error");
    expect(response.body.exportInfo.splitsErrors).to.not.exist;
    expect(response.body.splits[0].exportInfo.status).to.equal("success");
    expect(response.body.splits[1].exportInfo.status).to.equal("error");
  });

  it("Should manage Mileage fields properly", async () => {
    const request = {
      isOOP: true,
      isMileage: true,
      dateTime: Time.now(),
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    // distance updated, check distance is not modified by isRoundTrip, check default values
    response = await Expenses.update(expenseID, { fields: { mileage: { distance: 100 } } }, 200);
    expect(response.body.fields?.mileage?.distanceMode).to.equal(DistanceModeType.Manually);
    expect(response.body.fields?.mileage?.isRoundTrip).to.equal(false);
    expect(response.body.fields?.mileage?.distance).to.equal(100);
    expect(response.body.fields?.mileage?.route?.length).to.equal(0);

    // distanceMode updated, check distance is reseted to 0
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: false,
            distanceMode: DistanceModeType.Calculated,
            distance: 100,
            route: [],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.distanceMode).to.equal(DistanceModeType.Calculated);
    expect(response.body.fields?.mileage?.distance).to.equal(0);

    // route and distance updated, check result
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: false,
            distanceMode: DistanceModeType.Calculated,
            distance: 101,
            route: [
              { label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } },
              {
                label: "Samarkand",
                location: { lat: 39.6407995, lng: 66.8978473 },
              },
            ],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.distance).to.equal(101);
    expect(response.body.fields?.mileage?.route?.length).to.equal(2);

    // isRoundTrip updated, check distance is doubled
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: true,
            distanceMode: DistanceModeType.Calculated,
            distance: 101,
            route: [
              { label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } },
              {
                label: "Samarkand",
                location: { lat: 39.6407995, lng: 66.8978473 },
              },
            ],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.isRoundTrip).to.equal(true);
    expect(response.body.fields?.mileage?.distance).to.equal(202);

    // distance (and route) updated, check distance is still doubled
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: true,
            distanceMode: DistanceModeType.Calculated,
            distance: 303,
            route: [
              { label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } },
              {
                label: "Samarkand",
                location: { lat: 39.6407995, lng: 66.8978473 },
              },
              { label: "Damascus", location: { lat: 33.5075421, lng: 36.247876 } },
            ],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.isRoundTrip).to.equal(true);
    expect(response.body.fields?.mileage?.distance).to.equal(606);
    expect(response.body.fields?.mileage?.route?.length).to.equal(3);

    // isRoundTrip updated, check distance is divided
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: false,
            distanceMode: DistanceModeType.Calculated,
            distance: 606,
            route: [
              { label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } },
              {
                label: "Samarkand",
                location: { lat: 39.6407995, lng: 66.8978473 },
              },
              { label: "Damascus", location: { lat: 33.5075421, lng: 36.247876 } },
            ],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.isRoundTrip).to.equal(false);
    expect(response.body.fields?.mileage?.distance).to.equal(303);

    // distance (and route) updated, check distance is not divided
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: false,
            distanceMode: DistanceModeType.Calculated,
            distance: 101,
            route: [{ label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } }],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.distance).to.equal(101);
    expect(response.body.fields?.mileage?.route?.length).to.equal(1);

    // distanceMode updated, check 	route, isRoundTrip, distance is reseted
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: {
            isRoundTrip: false,
            distanceMode: DistanceModeType.Manually,
            distance: 101,
            route: [{ label: "Xi'an", location: { lat: 34.2596292, lng: 108.6870257 } }],
          },
        },
      },
      200,
    );
    expect(response.body.fields?.mileage?.isRoundTrip).to.equal(false);
    expect(response.body.fields?.mileage?.route?.length).to.equal(0);
    expect(response.body.fields?.mileage?.distance).to.equal(0);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
  });

  it("Should update distance", async () => {
    const request = {
      isMileage: true,
      isOOP: true,
      dateTime: Time.now(),
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    // distance updated, check that distance will gotten with old and new property
    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(expenseID, { fields: { mileage: { distance: 100 } } }, 200);
    expect(response.body.fields.mileage.distance).to.equal(100);
    expect(response.body.customFields.distance).to.equal(100);

    response = await Expenses.update(expenseID, { customFields: { distance: 200 } }, 200);
    expect(response.body.fields.mileage.distance).to.equal(200);
    expect(response.body.customFields.distance).to.equal(200);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(expenseID, { customFields: { distance: 300 } }, 200);
    expect(response.body.fields.mileage.distance).to.equal(300);
    expect(response.body.customFields.distance).to.equal(300);

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(expenseID, { "fields.mileage.distance": 400 }, 200);
    expect(response.body.fields.mileage.distance).to.equal(400);
    expect(response.body.customFields.distance).to.equal(400);

    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          distance: 500,
        },
        fields: {
          travel: {},
        },
      },
      200,
    );
    expect(response.body.fields.mileage.distance).to.equal(500);
    expect(response.body.customFields.distance).to.equal(500);

    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          distance: 500,
        },
        fields: {
          mileage: {
            distance: 600,
          },
        },
      },
      200,
    );
    expect(response.body.fields.mileage.distance).to.equal(600);
    expect(response.body.customFields.distance).to.equal(600);

    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          distance: 700,
        },
        fields: {
          mileage: {
            distance: 600,
          },
        },
      },
      200,
    );
    expect(response.body.fields.mileage.distance).to.equal(700);
    expect(response.body.customFields.distance).to.equal(700);
  });

  it("Should update distanceMode", async () => {
    const request = {
      isMileage: true,
      isOOP: true,
      dateTime: Time.now(),
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    // distanceMode updated, check that distanceMode will gotten with old and new property
    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      { fields: { mileage: { distanceMode: DistanceModeType.Calculated } } },
      200,
    );
    expect(response.body.fields.mileage.distanceMode).to.equal(DistanceModeType.Calculated);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Calculated);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      { customFields: { distanceMode: DistanceModeType.Manually } },
      200,
    );
    expect(response.body.fields.mileage.distanceMode).to.equal(DistanceModeType.Manually);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Manually);

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      { "fields.mileage.distanceMode": DistanceModeType.Calculated },
      200,
    );
    expect(response.body.fields.mileage.distanceMode).to.equal(DistanceModeType.Calculated);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Calculated);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      { customFields: { distanceMode: DistanceModeType.Manually } },
      200,
    );
    expect(response.body.fields.mileage.distanceMode).to.equal(DistanceModeType.Manually);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Manually);

    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          distanceMode: DistanceModeType.Calculated,
        },
        fields: {
          travel: {},
        },
      },
      200,
    );
    expect(response.body.fields.mileage.distanceMode).to.equal(DistanceModeType.Calculated);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Calculated);
  });

  it("Should update route", async () => {
    const request = {
      isMileage: true,
      isOOP: true,
      dateTime: Time.now(),
    };

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    // route updated, check that route will gotten with old and new property
    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      {
        fields: {
          mileage: { route: [{ location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" }] },
        },
      },
      200,
    );
    expect(response.body.fields.mileage.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" },
    ]);
    expect(response.body.customFields.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" },
    ]);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          route: [
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
          ],
        },
      },
      200,
    );
    expect(response.body.fields.mileage.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);
    expect(response.body.customFields.route).to.deep.equal([
      { location: { lng: 108.6870257, lat: 34.2596292 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      {
        "fields.mileage.route": [
          { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" },
        ],
      },
      200,
    );
    expect(response.body.fields.mileage.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" },
    ]);
    expect(response.body.customFields.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label" },
    ]);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          route: [
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
          ],
        },
      },
      200,
    );
    expect(response.body.fields.mileage.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);
    expect(response.body.customFields.route).to.deep.equal([
      { location: { lng: 108.6870257, lat: 34.2596292 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    response = await Expenses.update(
      expenseID,
      {
        customFields: {
          route: [
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
            { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
          ],
        },
        fields: {
          travel: {},
        },
      },
      200,
    );
    expect(response.body.fields.mileage.route).to.deep.equal([
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);
    expect(response.body.customFields.route).to.deep.equal([
      { location: { lng: 108.6870257, lat: 34.2596292 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
      { location: { lat: 34.2596292, lng: 108.6870257 }, label: "label_1" },
    ]);
  });

  it("Should not update to personal expense which has splits", async function () {
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Test",
      isTransactionSettled: true,
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = {
      hasSplits: true,
      splits: [
        {
          purpose: "Test",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          amount: 3000,
          merchantName: "Arco",
          dateTime: Time.now(),
        },
        {
          purpose: "Test",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          amount: 333,
          merchantName: "Arco",
          dateTime: Time.now(),
        },
      ],
    };

    await Expenses.update(expenseID, request, 200);
    request = { isPersonal: true };
    response = await Expenses.update(expenseID, request, 400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. Not possible to make personal split expense",
    );
  });

  it("Should update personal expens to split expense and remove personal flag", async function () {
    let request: any = {
      amount: 3333,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      merchantName: "Arco",
      purpose: "Test",
      isPersonal: true,
      isTransactionSettled: true,
    };
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    request = {
      hasSplits: true,
      splits: [
        {
          purpose: "Test",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          amount: 3000,
          merchantName: "Arco",
          dateTime: Time.now(),
        },
        {
          purpose: "Test",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          amount: 333,
          merchantName: "Arco",
          dateTime: Time.now(),
        },
      ],
    };

    response = await Expenses.update(expenseID, request, 200);
    expect(response.body.isPersonal).to.equal(false);
    expect(response.body.hasSplits).to.equal(true);
  });

  it("Should trim business purpose", async function () {
    const request = {
      isOOP: true,
      dateTime: Time.now(),
    };
    let response: any = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    await Expenses.update(expenseID, { purpose: "  purpose for test   " }, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.purpose).to.be.equal("purpose for test");

    await Expenses.update(expenseID, { purpose: "purpose for test   " }, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.purpose).to.be.equal("purpose for test");

    await Expenses.update(expenseID, { purpose: "purpose for test" }, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.purpose).to.be.equal("purpose for test");

    await Expenses.update(expenseID, { purpose: "purpose   for test   " }, 200);
    response = await Expenses.getByID(expenseID, 200);
    expect(response.body.purpose).not.to.be.equal("purpose for test");
  });

  describe("should return 426 status code on distance update", () =>
    [
      { distance: 600, useCustomFields: false },
      { distance: 0, useCustomFields: false },
      { distance: null, useCustomFields: false },
      { distance: 600, useCustomFields: true },
      { distance: 0, useCustomFields: true },
      { distance: null, useCustomFields: true },
    ].forEach(({ distance, useCustomFields }) =>
      it(`with distance ${distance} and useCustomFields ${useCustomFields}`, async () => {
        FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);

        const {
          body: { ID },
        } = await Expenses.create({ isMileage: true, isOOP: true, dateTime: Time.now() }, 200);

        await Expenses.update(
          ID,
          { fields: { mileage: { distanceMode: DistanceModeType.Calculated } } },
          200,
        );

        const distanceUpdate = useCustomFields
          ? { customFields: { distance } }
          : { fields: { mileage: { distance } } };

        const { statusCode } = await callAPI({
          httpMethod: "PUT",
          url: "/v3.0/{expenseID}",
          pathParams: { expenseID: ID },
          body: distanceUpdate,
          headers: { "User-Agent": "CenterCard/3.1.607.0 Android/12" },
        });

        expect(statusCode).to.equal(426);

        FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
      }),
    ));
});
