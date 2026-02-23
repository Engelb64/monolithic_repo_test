import _ from "lodash";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { BookingType, DistanceModeType, SUBMITTED_STATUSES, type IExpense } from "@core/center-sdk";
import { PaymentType } from "@core/rule-builder";
import { FeatureFlags } from "@core/test-utils";

import { DEFAULT_SIZE_LIMIT } from "../Elastic";
import type { IForm } from "../Forms";
import { FieldUIType, ValuesDataSource } from "../Types";
import { expenseExampleSplits } from "./expenseExampleSplits";
import { Expenses, Users } from "./external-services";
import { ctx, Fields, Forms, setup, spender, userED, userTA, userTM } from "./setup-unit-tests";
import { getFieldsMap } from "./utils";

describe("Forms evaluation tests", { timeout: 20_000, sequential: true }, () => {
  beforeAll(setup);
  describe("POST /v3.0/expense/evaluation", { sequential: true }, () => {
    it("should get correct list items inside an evaluated form", async () => {
      const distance = 10000;

      const expense = {
        dateTime: "2020",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        fields: {
          mileage: {
            distance,
            distanceUnits: "ml",
          },
        },
        isMileage: true,
      };

      const response = await Forms.evaluateUsing(expense, 200);

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;

      await Forms.getByID(response.body.ID, 200);
      const catsArray = [];
      const additionalItems = 20;
      for (let i = 0; i < DEFAULT_SIZE_LIMIT + additionalItems; i++) {
        // @ts-expect-error TS2345
        catsArray.push({ name: `${i} fluffy kittens` });
      }

      const fieldBody = {
        name: "Fluffy McKitten",
        uiType: "input-dropdown-list-search",
        values: catsArray,
      };

      const {
        body: { ID: newFieldID },
      } = await Fields.create(fieldBody, 200);

      const evalResponse = await Forms.evaluateUsing(
        expense,
        200,
        "false",
        undefined,
        null,
        undefined,
        undefined,
        DEFAULT_SIZE_LIMIT,
      );
      const evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      const newField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(newField.values.length).to.equal(DEFAULT_SIZE_LIMIT);
      expect(newField.totalValuesSize).to.equal(catsArray.length);
      expect(newField.offset).to.exist;

      // Try to use offset from the evaluated form

      const paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        // @ts-expect-error TS2345
        null,
        newField.offset,
        null,
      );
      expect(paginatedResponse.body.pagination.offset).to.equal(null);
      expect(paginatedResponse.body.pagination.totalItems).to.equal(120);
      expect(paginatedResponse.body.items).to.be.an("array");
      expect(paginatedResponse.body.items.length).to.equal(20);
    });

    it("if skipped should not get list items with evaluated form", async () => {
      const distance = 10000;

      const expense = {
        dateTime: "2020",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        fields: {
          mileage: {
            distance,
            distanceUnits: "ml",
          },
        },
        isMileage: true,
      };

      const response = await Forms.evaluateUsing(expense, 200);

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;

      await Forms.getByID(response.body.ID, 200);
      const catsArray = [];
      const additionalItems = 20;
      for (let i = 0; i < DEFAULT_SIZE_LIMIT + additionalItems; i++) {
        // @ts-expect-error TS2345
        catsArray.push({ name: `${i} fluffy kittens` });
      }

      const fieldBody = {
        name: "Fluffy McKitten",
        uiType: "input-dropdown-list-search",
        values: catsArray,
      };

      const {
        body: { ID: newFieldID },
      } = await Fields.create(fieldBody, 200);

      const evalResponse = await Forms.evaluateUsing(expense, 200, "true");
      const evaluatedFormWithoutValues = evalResponse.body;
      expect(evaluatedFormWithoutValues).to.exist;
      const newField = evaluatedFormWithoutValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(newField.values).to.not.exist;
    });

    it("should get correct list items based on visibility rules inside an evaluated form", async () => {
      const distance = 10000;

      const expense = {
        dateTime: "2020",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 107,
        fields: {
          mileage: {
            distance,
            distanceUnits: "ml",
          },
        },
        isMileage: true,
      };

      const response = await Forms.evaluateUsing(expense, 200);

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;

      const catsArray = [];
      const totalItems = 20;
      for (let i = 0; i < totalItems; i++) {
        // @ts-expect-error TS2345
        catsArray.push({ name: `${i} fluffy kittens` });
      }
      const fieldBody = {
        name: "Fluffy McKitten",
        uiType: "input-dropdown-list-search",
        values: catsArray,
      };

      const {
        body: { ID: newFieldID },
      } = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(newFieldID, 200);

      const newRule = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "amount",
            value: 107,
          },
        ],
        listItems: [createdField.values[0].ID],
      };
      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "amount",
            value: 200,
          },
        ],
        listItems: [createdField.values[1].ID, createdField.values[2].ID],
      };

      const newRule3 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "paymentType",
            value: PaymentType.Mileage,
          },
        ],
        listItems: [createdField.values[2].ID],
      };
      await Fields.addVisibilityRule(newFieldID, newRule, 200);
      await Fields.addVisibilityRule(newFieldID, newRule2, 200);
      await Fields.addVisibilityRule(newFieldID, newRule3, 200);
      const { body: testField } = await Fields.getByID(newFieldID, 200);
      expect(testField.visibilityRules.length).to.equal(3);
      let paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        null,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(17);

      let evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      let evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      let updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(19);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(2);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[0].ID);
      expect(updatedFormField.visibilityRuleIDs[1]).to.equal(testField.visibilityRules[2].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 1);

      expense.amount = 200;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(19);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(2);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[1].ID);
      expect(updatedFormField.visibilityRuleIDs[1]).to.equal(testField.visibilityRules[2].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 1);

      expense.amount = 300;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(18);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(1);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[2].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 2);

      expense.isMileage = false; //expense.amount = 300;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(17);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(0);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 3);

      expense.amount = 200; //expense.isMileage = false;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(19);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(1);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[1].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 1);
    });

    it("should get correct list items based on visibility rules related to receipt", async () => {
      const expense = {
        dateTime: "2020",
        expenseTypeID: "ID1",
        merchant: {
          name: "Merchant",
        },
        costCenterID: "ID1",
        purpose: "Test",
        amount: 200,
        hasReceipts: false,
        receiptAffidavit: {
          receiptAffidavitAvailable: false,
        },
      };

      const response = await Forms.evaluateUsing(expense, 200);

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;

      const catsArray = [];
      const totalItems = 20;
      for (let i = 0; i < totalItems; i++) {
        // @ts-expect-error TS2345
        catsArray.push({ name: `${i} fluffy kittens` });
      }
      const fieldBody = {
        name: "Test",
        uiType: "input-dropdown-list-search",
        values: catsArray,
      };

      const {
        body: { ID: newFieldID },
      } = await Fields.create(fieldBody, 200);
      const { body: createdField } = await Fields.getByID(newFieldID, 200);

      const newRule1 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "receiptAffidavit.receiptAffidavitAvailable",
            value: true,
          },
        ],
        listItems: [createdField.values[0].ID],
      };
      const newRule2 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "hasReceipts",
            value: true,
          },
        ],
        listItems: [createdField.values[1].ID],
      };
      const newRule3 = {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "receipt",
            value: true,
          },
        ],
        listItems: [createdField.values[2].ID],
      };
      await Fields.addVisibilityRule(newFieldID, newRule1, 200);
      await Fields.addVisibilityRule(newFieldID, newRule2, 200);
      await Fields.addVisibilityRule(newFieldID, newRule3, 200);
      const { body: testField } = await Fields.getByID(newFieldID, 200);
      expect(testField.visibilityRules.length).to.equal(3);
      let paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        null,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(17);

      let evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      let evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      let updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(17);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 3);

      expense.hasReceipts = true;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(19);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(2);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[1].ID);
      expect(updatedFormField.visibilityRuleIDs[1]).to.equal(testField.visibilityRules[2].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 1);

      expense.hasReceipts = false;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;

      expense.receiptAffidavit.receiptAffidavitAvailable = true;
      evalResponse = await Forms.evaluateUsing(expense, 200, "false");
      evaluatedFormWithValues = evalResponse.body;
      expect(evaluatedFormWithValues).to.exist;
      updatedFormField = evaluatedFormWithValues.fields.find((field) =>
        field.referenceID ? field.referenceID === newFieldID : field.ID === newFieldID,
      );
      expect(updatedFormField.values.length).to.equal(19);
      expect(updatedFormField.visibilityRuleIDs.length).to.equal(2);
      expect(updatedFormField.visibilityRuleIDs[0]).to.equal(testField.visibilityRules[0].ID);
      expect(updatedFormField.visibilityRuleIDs[1]).to.equal(testField.visibilityRules[2].ID);
      paginatedResponse = await Fields.getPaginatedItemsForAField(
        200,
        newFieldID,
        DEFAULT_SIZE_LIMIT,

        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        updatedFormField.visibilityRuleIDs,
        false,
      );
      expect(paginatedResponse.body.pagination.totalItems).to.equal(totalItems - 1);
    });

    it("should get a 404 when using non-existing expenseID", async () => {
      await Forms.evaluateUsingID("Test", 404);
    });

    it("should get a default form if no conditions match", async () => {
      const response = await Forms.evaluateUsing({ notes: "Test" }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
    });

    it("should get a mileage form", async () => {
      let response = await Forms.evaluateUsing({ isMileage: true }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");

      response = await Forms.evaluateUsing({ paymentType: PaymentType.Mileage }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
    });

    it("should get a personal form", async () => {
      let response = await Forms.evaluateUsing({ isPersonal: true }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Personal Expense Form");

      response = await Forms.evaluateUsing({ paymentType: PaymentType.Personal }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Personal Expense Form");
    });

    it("should get a personal form and have inactive forex fields when expense is not forex-enriched", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      ctx.user.hasToggle = (toggleName) => {
        return _.includes(ctx.user.toggles, toggleName);
      };

      const response = await Forms.evaluateUsing(
        {
          hasSplits: false,
          amount: 1500,
          merchant: {
            name: "LibyanRads Store",
          },
          isPersonal: true,
          orgID: "mock_org",
          isASplit: true,
          isOOP: false,
          currencyCode: "USD",
          status: "unsubmitted",
        },
        200,
        "true",
        ctx,
      );

      const forexOriginatingCurrencyAmountRawField = response.body.fields.find(
        (field) => field.property === "fields.forex.originatingCurrency.amountRaw",
      );
      const forexOriginatingCurrencyNameField = response.body.fields.find(
        (field) => field.property === "fields.forex.originatingCurrency.name",
      );
      expect(forexOriginatingCurrencyAmountRawField.isRequired).to.be.false;
      expect(forexOriginatingCurrencyAmountRawField.isEnabled).to.be.false;
      expect(forexOriginatingCurrencyNameField.isRequired).to.be.false;
      expect(forexOriginatingCurrencyNameField.isEnabled).to.be.false;

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("should get a personal form  and have active forex fields when expense is forex-enriched", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      ctx.user.hasToggle = (toggleName) => {
        return _.includes(ctx.user.toggles, toggleName);
      };

      const response = await Forms.evaluateUsing(
        {
          hasSplits: false,
          amount: 1500,
          merchant: {
            name: "LibyanRads Store",
          },
          isPersonal: true,
          orgID: "mock_org",
          isASplit: true,
          isOOP: false,
          fields: {
            forex: {
              exchangeRate: 1.4998,
              billingCurrency: {
                name: "USD",
                amountTotal: 1500,
                amountRaw: 1500,
                crossBorderFee: 0,
              },
              originatingCurrency: {
                name: "EUR",
                amountRaw: 1000,
              },
            },
          },
          currencyCode: "USD",
          status: "unsubmitted",
        },
        200,
        "true",
        ctx,
      );

      const forexOriginatingCurrencyAmountRawField = response.body.fields.find(
        (field) => field.property === "fields.forex.originatingCurrency.amountRaw",
      );
      const forexOriginatingCurrencyNameField = response.body.fields.find(
        (field) => field.property === "fields.forex.originatingCurrency.name",
      );
      expect(forexOriginatingCurrencyAmountRawField.isRequired).to.be.true;
      expect(forexOriginatingCurrencyAmountRawField.isEnabled).to.be.true;
      expect(forexOriginatingCurrencyAmountRawField.isVisible).to.be.true;
      expect(forexOriginatingCurrencyNameField.isRequired).to.be.false;
      expect(forexOriginatingCurrencyNameField.isEnabled).to.be.false;
      expect(forexOriginatingCurrencyNameField.isVisible).to.be.false;

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("should get a form with field properties evaluated for isOOP = true", async () => {
      const response = await Forms.evaluateUsing({ amount: 10000 }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      let fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["amount"].isVisible).to.equal(false);

      const response1 = await Forms.evaluateUsing({ amount: 10000, isOOP: true }, 200);
      expect(response1.body).to.exist;
      expect(response1.body.name).to.equal("General Expense Form");
      fieldsMap = _.keyBy(response1.body.fields, "property");

      expect(fieldsMap["amount"].isVisible).to.equal(false);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].isVisible).to.equal(true);
    });

    it("should get a form with field properties evaluated for hasSplits = true and most of them should not be required", async () => {
      const response = await Forms.evaluateUsing({ amount: 10000, hasSplits: false }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["purpose"].isRequired).to.equal(true);
      expect(fieldsMap["receipt"].isRequired).to.equal(false);

      const response1 = await Forms.evaluateUsing({ amount: 10000, hasSplits: true }, 200);
      expect(response1.body).to.exist;
      expect(response1.body.name).to.equal("General Expense Form");
      fieldsMap = _.keyBy(response1.body.fields, "property");
      expect(response1.body.fields.length).to.equal(1);
      expect(fieldsMap["receipt"].isRequired).to.equal(false);
    });

    it("should get a form with field properties evaluated for isASplit = true and check receipt", async () => {
      const response = await Forms.evaluateUsing(
        { amount: 10000, isASplit: true, hasReceipts: false },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["purpose"].isRequired).to.equal(true);
      expect(fieldsMap["receipt"]).to.equal(undefined);
    });

    it("should get a form with field properties evaluated for hasReceiptAffidavit = true", async () => {
      let response = await Forms.evaluateUsing(
        {
          dateTime: "2020",
          amount: 10000,
          purpose: "test",
          merchant: {
            name: "Merchant",
          },
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          hasReceipts: false,
        },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);

      let fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["receipt"].isRequired).to.equal(false);
      expect(fieldsMap["receipt"].isVisible).to.equal(true);
      expect(fieldsMap["hasReceiptAffidavit"].isRequired).to.equal(false);

      response = await Forms.evaluateUsing(
        {
          dateTime: "2020",
          amount: 10000,
          purpose: "test",
          merchant: {
            name: "Merchant",
          },
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          hasReceipts: false,
          receiptAffidavit: {
            receiptAffidavitAvailable: true,
          },
        },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);

      fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["receipt"].isRequired).to.equal(false);
      expect(fieldsMap["receipt"].isVisible).to.equal(true);
      expect(fieldsMap["hasReceiptAffidavit"].isRequired).to.equal(false);

      response = await Forms.evaluateUsing(
        {
          dateTime: "2020",
          amount: 10000,
          purpose: "test",
          merchant: {
            name: "Merchant",
          },
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          hasReceipts: true,
        },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);

      fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["receipt"].isRequired).to.equal(false);
      expect(fieldsMap["receipt"].isVisible).to.equal(true);
      expect(fieldsMap["hasReceiptAffidavit"].isRequired).to.equal(false);
    });

    // TODO: should be fixed and enabled again in CV3-15735
    it.skip("should get a form with field properties evaluated for isMileage = true", async () => {
      const distance = 10000;
      const response = await Forms.evaluateUsing(
        { fields: { mileage: { distance } }, isMileage: true },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      const fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.mileage.distance"].isRequired).to.equal(true);
      expect(fieldsMap["fields.mileage.distance"].isVisible).to.equal(true);
      expect(fieldsMap["fields.mileage.distance"].calculatedProperties[0].value).to.equal(5750);
      expect(fieldsMap["fields.mileage.distance"].calculatedProperties[0].rate).to.equal(57.5);
      expect(fieldsMap["fields.mileage.distanceUnits"].isVisible).to.equal(false);
      expect(fieldsMap["amount"].isVisible).to.equal(false);
    });

    it("should get correct value in isExpenseReadyToSubmit for a simple split expense", async () => {
      let response = await Forms.evaluateUsing(
        { purpose: "Test", hasReceipts: false, isASplit: true },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(false);
      expect(response.body.notReadyToSubmitReasons.length).to.not.equal(0);
      expect(response.body.areSplitsReadyToSubmit.length).to.equal(0);

      const singleFullSplit = {
        dateTime: "2020",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 10,
        isPersonal: false,
        merchant: {
          name: "Split Merchant",
        },
        isASplit: true,
        hasReceipts: false,
      };
      response = await Forms.evaluateUsing(singleFullSplit, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
      expect(response.body.areSplitsReadyToSubmit.length).to.equal(0);
    });

    it("amount field should have Spit Amount name for a split", async () => {
      let response = await Forms.evaluateUsing(
        { purpose: "Test", hasReceipts: false, isASplit: false },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let amountField = response.body.fields.find((field) => field.property === "amount");
      expect(amountField.name).to.equal("Amount");
      response = await Forms.evaluateUsing(
        { purpose: "Test", hasReceipts: false, isASplit: true },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      amountField = response.body.fields.find((field) => field.property === "amount");
      expect(amountField.name).to.equal("Split amount");
    });

    it("should be ready to submit if expense has splits even if missing data, while splits should not be ready to submit", async () => {
      const splits = [
        {
          amount: 40,
        },
        {
          amount: 49,
        },
      ];
      const response = await Forms.evaluateUsing({ splits }, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
      expect(response.body.areSplitsReadyToSubmit.length).to.equal(2);
      response.body.areSplitsReadyToSubmit.forEach((split) => {
        expect(split.isExpenseReadyToSubmit).to.equal(false);
        expect(split.notReadyToSubmitReasons.length).to.not.equal(0);
      });
    });

    it("should be ready to submit if expense has splits and splits have required data", async () => {
      const fullSplits = [
        {
          dateTime: "2020",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          isPersonal: false,
        },
        {
          dateTime: "2020",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          isPersonal: false,
        },
      ];
      const response = await Forms.evaluateUsing(
        {
          merchant: {
            name: "Split Merchant",
          },
          hasReceipts: true,
          splits: fullSplits,
        },
        200,
      );

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
      response.body.areSplitsReadyToSubmit.forEach((split) => {
        expect(split.notReadyToSubmitReasons).to.not.exist;
        expect(split.isExpenseReadyToSubmit).to.equal(true);
      });
    });

    it("should use personal form for personal split (no purpose needed)", async () => {
      const fullSplits = [
        {
          dateTime: "2020",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          isPersonal: false,
        },
        {
          dateTime: "2020",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          amount: 10,
          isPersonal: true,
        },
      ];
      const response = await Forms.evaluateUsing(
        {
          merchant: {
            name: "Split Merchant",
          },
          hasReceipts: true,
          splits: fullSplits,
        },
        200,
      );

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
      response.body.areSplitsReadyToSubmit.forEach((split) => {
        expect(split.notReadyToSubmitReasons).to.not.exist;
        expect(split.isExpenseReadyToSubmit).to.equal(true);
      });
    });

    it("parent expense should be ready for submit, but split not (this logic extend on appsync)", async () => {
      const response = await Forms.evaluateUsing(expenseExampleSplits, 200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
      response.body.areSplitsReadyToSubmit.forEach((split, i) => {
        if (i === 3) {
          expect(split.isExpenseReadyToSubmit).to.equal(false);
          expect(split.notReadyToSubmitReasons).to.exist;
        } else {
          expect(split.isExpenseReadyToSubmit).to.equal(true);
          expect(split.notReadyToSubmitReasons).to.not.exist;
        }
      });
    });

    it("should get correct value in isExpenseReadyToSubmit for a simple expense", async () => {
      const distance = 10000;
      let response = await Forms.evaluateUsing(
        { fields: { mileage: { distance } }, isMileage: true },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(false);
      expect(response.body.notReadyToSubmitReasons.length).to.not.equal(0);

      response = await Forms.evaluateUsing(
        {
          dateTime: "2020",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: {
            mileage: {
              distance,
              distanceUnits: "ml",
            },
          },
          isMileage: true,
        },
        200,
      );

      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
    });

    it("should return costCenterID field values with list of values by default", async () => {
      const userEDCtx = _.cloneDeep(ctx);
      userEDCtx.user = userED;
      const { body } = await Forms.evaluateUsing(
        { notes: "Test", userID: spender.ID },
        200,
        "false",
        userEDCtx,
      );
      const costCenterField = body.fields.find(({ property }) => property === "costCenterID");

      expect(costCenterField.values.length).to.equal(2);
      expect(costCenterField.valuesDataSource).to.equal(ValuesDataSource.formsResponse);
    });

    it("should not return costCenterID field values with list of values when query parameter skipValues is true", async () => {
      const { body } = await Forms.evaluateUsing({ notes: "Test" }, 200, "true");
      const costCenterField = body.fields.find(({ property }) => property === "costCenterID");

      expect(costCenterField.values).to.not.exist;
    });

    it("should return all active cost centers of organization when user sends query params prioritizerole is FM", async () => {
      const userEDCtx = _.cloneDeep(ctx);
      userEDCtx.user = userED;

      // @ts-expect-error TS2345
      const { body } = await Forms.evaluateUsing({ notes: "Test" }, 200, "false", userEDCtx, "FM");
      const costCenterField = body.fields.find(({ property }) => property === "costCenterID");

      expect(costCenterField.values.length).to.equal(3);
    });

    it("should return spender cost centers of organization when user sends query params prioritizerole is EA", async () => {
      const userEDCtx = _.cloneDeep(ctx);
      userEDCtx.user = userED;

      const { body } = await Forms.evaluateUsing(
        { notes: "Test", userID: spender.ID },
        200,
        "false",
        userEDCtx,
        // @ts-expect-error TS2345
        "EA",
      );
      const costCenterField = body.fields.find(({ property }) => property === "costCenterID");

      expect(costCenterField.values.length).to.equal(2);
    });

    it("should return spender cost centers of organization when user sends query params prioritizerole is SP", async () => {
      const userEDCtx = _.cloneDeep(ctx);
      userEDCtx.user = userED;

      const { body } = await Forms.evaluateUsing(
        { notes: "Test", userID: spender.ID },
        200,
        "false",
        userEDCtx,
        // @ts-expect-error TS2345
        "SP",
      );
      const costCenterField = body.fields.find(({ property }) => property === "costCenterID");

      expect(costCenterField.values.length).to.equal(2);
    });

    it("should use active (not draft) form version for evaluation", async () => {
      const formsResponse = await Forms.getForms(200);
      expect(formsResponse.body.length).to.not.equal(0);

      const testForm: IForm = formsResponse.body.find(
        (form) => form.name === "General Expense Form",
      );

      const updateBody: Partial<IForm> = {
        name: `${testForm.name} (updated)`,
        description: `${testForm.name} (updated)`,
      };
      await Forms.update(testForm.ID, null, updateBody, 200);

      const response = await Forms.evaluateUsing({ notes: "Test" }, 200);
      expect(response.body.name).to.equal("General Expense Form");
    });

    it("should get a form with new amount calculated from fields.forex.originatingCurrency.name and amount", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      let response = await Forms.evaluateUsing(
        {
          isOOP: true,
          isASplit: false,
          fields: { forex: { originatingCurrency: { name: "CAD" } } },
        },
        200,
        "false",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(1);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values[0].symbol).to.exist;
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);

      response = await Forms.evaluateUsing(
        {
          isOOP: true,
          isASplit: false,
          fields: { forex: { originatingCurrency: { name: "EUR" } } },
        },
        200,
        "false",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(Math.PI);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);

      const amountRaw = 1000;
      const responseWithAmount = await Forms.evaluateUsing(
        {
          isOOP: true,
          isASplit: false,
          fields: { forex: { originatingCurrency: { name: "EUR", amountRaw } } },
        },
        200,
        "false",
      );
      expect(responseWithAmount.body).to.exist;
      expect(responseWithAmount.body.name).to.equal("General Expense Form");
      fieldsMap = _.keyBy(responseWithAmount.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(Math.PI);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].value,
      ).to.equal(Math.round(Math.PI * amountRaw));

      for (const field of responseWithAmount.body.fields) {
        if (field.uiType === FieldUIType.listSearch || field.uiType === FieldUIType.list) {
          if (field.property === "merchant.name") {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.separateAPI);
          } else {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.formsResponse);
          }
        }
      }

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("OOP - should get a form with new amount calculated from fields.forex.originatingCurrency.name and amount - sections", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      let expense = {
        isOOP: true,
        isASplit: false,
        fields: { forex: { originatingCurrency: { name: "CAD" } } },
      };
      let response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");
      let OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      let OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values[0].symbol).to
        .exist;
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(1);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);

      expense = {
        isOOP: true,
        isASplit: false,
        fields: { forex: { originatingCurrency: { name: "EUR" } } },
      };
      response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");
      OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(Math.PI);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);

      const amountRaw = 1000;
      const expense1 = {
        isOOP: true,
        isASplit: false,
        fields: { forex: { originatingCurrency: { name: "EUR", amountRaw } } },
      };
      const responseWithAmount = await Forms.evaluateUsing(
        expense1,
        200,
        "false",
        ctx,
        null,
        "true",
      );
      expect(responseWithAmount.body).to.exist;
      expect(responseWithAmount.body.name).to.equal("General Expense Form");
      expenseDetailsSection = responseWithAmount.body.fields.find(
        (f) => f.name === "Expense Details",
      );

      expect(expenseDetailsSection.fields).to.be.an("array");
      OOPSection = responseWithAmount.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(Math.PI);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .value,
      ).to.equal(Math.round(Math.PI * amountRaw));

      for (const field of responseWithAmount.body.fields) {
        if (field.uiType === FieldUIType.listSearch || field.uiType === FieldUIType.list) {
          if (field.property === "merchant.name") {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.separateAPI);
          } else {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.formsResponse);
          }
        }
      }
      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("OOP - should get a form with new amount calculated from fields.forex.originatingCurrency.name and amount - sections", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      const openEchangeRateStub = vi.spyOn(ctx?.params?.ForeignCurrencyClient, "getCurrencyBy");
      const originalRate = Math.PI;
      const newRate = Math.PI + 1;

      openEchangeRateStub
        .mockImplementationOnce(() =>
          Promise.resolve({
            exchangeRate: originalRate,
          }),
        )
        .mockImplementationOnce(() =>
          Promise.resolve({
            exchangeRate: newRate,
          }),
        );

      let expenseDetailsSection, OOPSection, OOPSectionFieldsMap;
      const amountRaw = 1000;
      const expense: Partial<IExpense> = {
        isOOP: true,
        isASplit: false,
        fields: {
          forex: {
            originatingCurrency: { name: "EUR", amountRaw },
          },
        },
        status: "unsubmitted",
      };

      const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");
      OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(originalRate);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);

      const expense1: Partial<IExpense> = {
        ...expense,
        fields: {
          forex: {
            originatingCurrency: { name: "EUR", amountRaw },
            // with the old behavior, this gets overwritten if the exchange rate changed, as emulated by sinon
            exchangeRate: originalRate,
          },
        },
        status: "submitted",
      };

      if (expense1.fields?.forex) {
        expense1.fields.forex.billingCurrency = {
          name: "USD",
          amountRaw:
            OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"]
              .calculatedProperties[0].value,
        };
      }
      const responseWithAmount = await Forms.evaluateUsing(
        expense1,
        200,
        "false",
        ctx,
        null,
        "true",
      );
      expect(responseWithAmount.body).to.exist;
      expect(responseWithAmount.body.name).to.equal("General Expense Form");
      expenseDetailsSection = responseWithAmount.body.fields.find(
        (f) => f.name === "Expense Details",
      );

      expect(expenseDetailsSection.fields).to.be.an("array");
      OOPSection = responseWithAmount.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(originalRate);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .value,
      ).to.equal(Math.round(originalRate * amountRaw));

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
      vi.restoreAllMocks();
    });

    it("should get a form with new amount calculated from fields.forex.originatingCurrency.name and amount - flatlist", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      let expense = {
        isOOP: true,
        isASplit: false,
        fields: { forex: { originatingCurrency: { name: "CAD" } } },
      };
      let response = await Forms.evaluateUsing(expense, 200, "false");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      let fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values[0].symbol).to.exist;
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(1);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);

      expense = {
        isOOP: true,
        isASplit: false,
        fields: { forex: { originatingCurrency: { name: "EUR" } } },
      };
      response = await Forms.evaluateUsing(expense, 200, "false");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");

      fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(Math.PI);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);

      const amountRaw = 1000;
      const expense1 = {
        isOOP: true,
        isASplit: false,
        fields: {
          forex: { originatingCurrency: { name: "EUR", amountRaw } },
        },
      };
      const responseWithAmount = await Forms.evaluateUsing(expense1, 200, "false");
      expect(responseWithAmount.body).to.exist;
      expect(responseWithAmount.body.name).to.equal("General Expense Form");

      fieldsMap = _.keyBy(responseWithAmount.body.fields, "property");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(fieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal("CAD");
      expect(fieldsMap["fields.forex.originatingCurrency.name"].values.length).to.not.equal(0);
      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue).to.equal(0);

      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(Math.PI);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].value,
      ).to.equal(Math.round(Math.PI * amountRaw));

      for (const field of responseWithAmount.body.fields) {
        if (field.uiType === FieldUIType.listSearch || field.uiType === FieldUIType.list) {
          if (field.property === "merchant.name") {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.separateAPI);
          } else {
            expect(field.valuesDataSource).to.equal(ValuesDataSource.formsResponse);
          }
        }
      }
      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("forex OOP with splits - should get a form with amount calculated", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      const amountRaw = 10000;
      const expense = {
        isOOP: true,
        isASplit: false,
        dateTime: "2022",
        fields: { forex: { originatingCurrency: { name: "EUR", amountRaw } } },
        hasSplits: true,
        splits: [
          {
            fields: { forex: { originatingCurrency: { name: "EUR", amountRaw } } },
            isASplit: true,
          },
        ],
      };

      const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");
      const OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      const OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].isVisible).to.equal(true);
      expect(OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].defaultValue).to.equal(
        "CAD",
      );
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.name"].values.length,
      ).to.not.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].defaultValue,
      ).to.equal(0);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rate,
      ).to.equal(Math.PI);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .value,
      ).to.equal(Math.round(Math.PI * amountRaw));

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });
    it("forex OOP with forex - should get a form with amount calculated with correct rateCurrencyCode", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      const expense = {
        isOOP: true,
        amount: 629,
        status: "submitted",
        fields: {
          forex: {
            originatingCurrency: {
              amountRaw: 1000,
              name: "AUD",
              crossBorderFee: 0,
              amountTotal: 1000,
            },
            exchangeRate: 0.628527,
            billingCurrency: {
              name: "CAD",
              amountRaw: 629,
              crossBorderFee: 0,
            },
          },
        },
      };

      let response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      expect(expenseDetailsSection.fields).to.be.an("array");
      let OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.exist;
      expect(OOPSection.fields).to.be.an("array");

      let OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      const { calculatedProperties } =
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"];
      expect(calculatedProperties[0].rateCurrencyCode).to.equal("CAD");
      expense.status = "draft";
      response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expenseDetailsSection = response.body.fields.find((f) => f.name === "Expense Details");
      OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      OOPSectionFieldsMap = _.keyBy(OOPSection.fields, "property");
      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
      expect(
        OOPSectionFieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0]
          .rateCurrencyCode,
      ).to.equal("CAD");
    });

    it("Form should have correct properties for forex OOP expense with splits", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      const amountRaw = 1000;
      const expense = {
        isOOP: true,
        isASplit: true,
        fields: { forex: { originatingCurrency: { name: "EUR", amountRaw } } },
      };
      const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.not.exist;

      const amountRaw1 = response.body.fields.find(
        (f) => f.property === "fields.forex.originatingCurrency.amountRaw",
      );
      expect(amountRaw1).to.exist;
      expect(amountRaw1.isVisible).to.equal(true);
      expect(amountRaw1.isRequired).to.equal(true);
      expect(amountRaw1.isEnabled).to.equal(true);
      const amount = response.body.fields.find((f) => f.property === "amount");
      expect(amount).to.exist;
      expect(amount.isVisible).to.equal(false);
      expect(amount.isRequired).to.equal(true);
      expect(amount.isEnabled).to.equal(false);

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("Form should have correct properties for OOP split with amount", async () => {
      const expense = { isOOP: true, isASplit: true, amount: 300 };
      let response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.not.exist;
      let amount = response.body.fields.find((f) => f.property === "amount");
      expect(amount).to.exist;
      expect(amount.isVisible).to.equal(true);
      expect(amount.isRequired).to.equal(true);
      expect(amount.isEnabled).to.equal(true);
      let amountRaw = response.body.fields.find(
        (f) => f.property === "fields.forex.originatingCurrency.amountRaw",
      );
      expect(amountRaw).to.exist;
      expect(amountRaw.isVisible).to.equal(false);
      expect(amountRaw.isRequired).to.equal(false);
      expect(amountRaw.isEnabled).to.equal(false);

      const expenseNew = {
        isOOP: true,
        isASplit: true,
        fields: { forex: { originatingCurrency: { amountRaw: 700 } } },
      };
      response = await Forms.evaluateUsing(expenseNew, 200, "false", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      OOPSection = response.body.fields.find((f) => f.name === "OOP Transaction Details");
      expect(OOPSection).to.not.exist;
      amount = response.body.fields.find((f) => f.property === "amount");
      expect(amount).to.exist;
      expect(amount.isVisible).to.equal(false);
      expect(amount.isRequired).to.equal(true);
      expect(amount.isEnabled).to.equal(false);
      amountRaw = response.body.fields.find(
        (f) => f.property === "fields.forex.originatingCurrency.amountRaw",
      );
      expect(amountRaw).to.exist;
      expect(amountRaw.isVisible).to.equal(true);
      expect(amountRaw.isRequired).to.equal(true);
      expect(amountRaw.isEnabled).to.equal(true);
    });

    it("Forex default value should not be set if card expense has not been enriched with forex yet", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      const response = await Forms.evaluateUsing({ isOOP: false, amount: 100 }, 200, "false");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"]?.defaultValue).to.be.undefined;
      expect(fieldsMap["fields.forex.originatingCurrency.name"]?.defaultValue).to.be.undefined;

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("should get a form with new amount calculated for a split using parentID from fields.forex.originatingCurrency.name and amount", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      // Evaluate with parentID should be used by clients only to get a really up to date and correct form
      let response = await Forms.evaluateUsing(
        { isASplit: true, parentID: "someExpenseID" },
        200,
        "false",
      );
      let fieldsMap = _.keyBy(response.body.fields, "property");
      expect(fieldsMap["fields.forex.originatingCurrency.name"]).to.not.exist;

      // Evaluate with parentID should be used by clients only to get a really up to date and correct form
      response = await Forms.evaluateUsing(
        {
          isASplit: true,
          parentID: "someExpenseID",
          fields: { forex: { originatingCurrency: { name: "GBP", amountRaw: "3200" } } },
        },
        200,
        "false",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.name"]).to.not.exist;

      // Rate must equal exchange rate in parent expense forex
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(Expenses.testParentExpense.fields.forex.exchangeRate);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].value,
      ).to.equal(2378);

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("should get a form with new amount calculated for a split using parent from fields.forex.originatingCurrency.name and amount", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);

      const parentExpense = _.cloneDeep(Expenses.testParentExpense);
      parentExpense.fields.forex.exchangeRate = 0.842;
      // Evaluate with parent should be used by clients only to get a really up to date and correct form
      const response = await Forms.evaluateUsing(
        {
          isASplit: true,
          parent: parentExpense,
          fields: { forex: { originatingCurrency: { name: "GBP", amountRaw: "3200" } } },
        },
        200,
        "false",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.name"]).to.not.exist;

      // Rate must equal exchange rate in parent expense forex
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].rate,
      ).to.equal(parentExpense.fields.forex.exchangeRate);
      expect(
        fieldsMap["fields.forex.originatingCurrency.amountRaw"].calculatedProperties[0].value,
      ).to.equal(2694);

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    it("should render only one amount field fields.forex.originatingCurrency.amountRaw or amount", async () => {
      FeatureFlags.injectFeatureFlags(["forms.splits.forex"], ctx.user);
      const splitExpense = _.cloneDeep(Expenses.testSplitForex);
      const response = await Forms.evaluateUsing(
        splitExpense,
        200,
        "false",
        undefined,
        undefined,
        "true",
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const fieldsMap = _.keyBy(response.body.fields, "property");

      expect(fieldsMap["fields.forex.originatingCurrency.amountRaw"].isVisible).to.equal(true);
      expect(fieldsMap["amount"].isVisible).to.equal(false);

      FeatureFlags.withdrawFeatureFlags(["forms.splits.forex"], ctx.user);
    });

    describe("Travel/Trip/Booking properties", { sequential: true }, () => {
      beforeEach(() => {
        FeatureFlags.injectFeatureFlags(
          ["travel.related.transactions", "forms.travel.tripContext"],
          ctx.user,
        );
      });
      afterEach(() => {
        FeatureFlags.withdrawFeatureFlags(
          ["travel.related.transactions", "forms.travel.tripContext"],
          ctx.user,
        );
      });

      it("Trip Details Section should have correct properties if isTrip field is true", async () => {
        FeatureFlags.injectFeatureFlags(["forms.travel.bookingMatching"], ctx.user);

        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: true } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const expenseDetailsSection = response.body.fields.find(
          (f) => f.name === "Expense Details",
        );
        expect(expenseDetailsSection.fields).to.be.an("array");
        const fieldsMap = getFieldsMap(response.body);

        const tripDetailsFields = fieldsMap.tripDetails;

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.isTrip"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.isTrip"].isEnabled).to.equal(true);

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.travelerID"].isEnabled).to.equal(true);
        expect(response.body.notReadyToSubmitReasons).to.exist;
        expect(response.body.notReadyToSubmitReasons).to.include(
          "fields.travel.travelerID is required but has NOT been provided.",
        );

        FeatureFlags.withdrawFeatureFlags(["forms.travel.bookingMatching"], ctx.user);
      });

      it('"Add to Trip" should have correct name depending on isTrip\'s value', async () => {
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: true } },
        };
        let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        let fieldsMap = getFieldsMap(response.body);
        let tripDetailsFields = fieldsMap.tripDetails;

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.isTrip"].name).to.equal(
          "This is not a trip expense",
        );
        expense.fields.travel.isTrip = false;
        const expense2 = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: false } },
        };
        response = await Forms.evaluateUsing(expense2, 200, "true", ctx, null, "true");
        fieldsMap = getFieldsMap(response.body);
        tripDetailsFields = fieldsMap.tripDetails;

        // @ts-expect-error TS18048
        expect(tripDetailsFields["fields.travel.isTrip"].name).to.equal("Add to Trip");
      });

      it("Trip Details Section should not exist when isASplit = true", async () => {
        let response = await Forms.evaluateUsing(
          { amount: 10000, isASplit: true, isOOP: false },
          200,
        );
        expect(response.body).to.exist;
        for (const fld of response.body.fields) {
          expect(fld.property.includes("fields.travel")).to.equal(false);
        }
        response = await Forms.evaluateUsing({ amount: 10000, isASplit: true, isOOP: false }, 200);
        for (const fld of response.body.fields) {
          expect(fld.property.includes("fields.travel")).to.equal(false);
        }
        expect(response.body).to.exist;
      });

      it("Trip Details Section should have correct properties if isTrip is true and expense has splits", async () => {
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: true } },
          hasSplits: true,
          splits: [
            {
              expenseTypeID: "ID1",
              amount: 50,
              isASplit: true,
            },
          ],
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        expect(response.body.fields[0].fields.length, "should have 3 fields").to.equal(3);
        expect(response.body.fields[0].name).to.equal("Trip Details");
        expect(response.body.fields[0].fields[0].property).to.equal("fields.travel.isTrip");
        expect(response.body.fields[0].fields[1].property).to.equal("fields.travel.travelerID");
      });

      it("Trip Details Section should have correct properties if isTrip is true on and expense is OOP", async () => {
        const expense = {
          isOOP: true,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: true } },
          hasSplits: true,
          splits: [
            {
              expenseTypeID: "ID1",
              amount: 50,
              isASplit: true,
              isOOP: true,
            },
          ],
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        expect(response.body.fields[0].fields.length).to.equal(4);
        expect(response.body.fields[0].name).to.equal("OOP Transaction Details");
        expect(response.body.fields[1].fields.length).to.equal(3);
        expect(response.body.fields[1].name).to.equal("Trip Details");
        expect(response.body.fields[1].fields[0].property).to.equal("fields.travel.isTrip");
        expect(response.body.fields[1].fields[1].property).to.equal("fields.travel.travelerID");
      });

      it("isTrip field should exist if isTrip is false", async () => {
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          fields: { travel: { isTrip: false } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");

        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const expenseDetailsSection = response.body.fields.find(
          (f) => f.name === "Expense Details",
        );
        expect(expenseDetailsSection.fields).to.be.an("array");
        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
      });

      it.skip("travelerID default value should be set to userID if isTrip is false", async () => {
        const userID = "testUser";
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: { travel: { isTrip: true } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(false);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].defaultValue).to.equal(userID);
        expect(response.body.notReadyToSubmitReasons).to.exist;
        expect(response.body.notReadyToSubmitReasons).to.include(
          "fields.travel.travelerID is required but has NOT been provided.",
        );
      });

      // This scenario won't happen unless the expense is marked a isTrip, which is not part of the booking matching epic
      it.skip("travelerID should not be required if forms.travel.bookingMatching is not enabled", async () => {
        const userID = "testUser";
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: { travel: { booking: { ID: "123", type: BookingType.airfare } } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(false);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(false);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(false);
      });

      it("travelerID should only include the spender if the user is not a TA or TM", async () => {
        //
        const userID = userED.ID;
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: {
            travel: {
              isTrip: true,
              booking: { ID: "124", type: BookingType.airfare, transaction: { hasLevel2: true } },
            },
          },
        };
        const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(false);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values.length).to.equal(1);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values[0].ID).to.equal(userED.ID);
      });

      it("travelerID should have values that include the spender and users that the spender is a travel arranger for (Guest Travel disabled)", async () => {
        FeatureFlags.withdrawFeatureFlags(["web.ui.travel.guestTraveler"], ctx.user);
        const userID = userTA.ID;
        const [traveler] = userTA.travelArrangerOf;
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: { travel: { isTrip: true } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values.length).to.equal(2);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values[0].ID).to.equal(userTA.ID);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values[1].ID).to.equal(traveler.ID);
      });

      it("travelerID should have values that include the spender and users that the spender is a travel arranger for (Guest Travel enabled)", async () => {
        FeatureFlags.injectFeatureFlags(["web.ui.travel.guestTraveler"], ctx.user);
        Users.travelArrangerUsers = userTA.travelArrangerOfInfo.users;

        const userID = userTA.ID;
        const [traveler] = userTA.travelArrangerOfInfo.users;
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: { travel: { isTrip: true } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values.length).to.equal(2);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values[0].ID).to.equal(userTA.ID);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values[1].ID).to.equal(traveler.ID);
        FeatureFlags.withdrawFeatureFlags(["web.ui.travel.guestTraveler"], ctx.user);
      });

      it("travelerID should have values that include the spender and users that the spender is a travel manager for", async () => {
        const userID = userTM.ID;
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          userID,
          fields: { travel: { isTrip: true } },
        };
        const response = await Forms.evaluateUsing(expense, 200, "false", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");
        const fieldsMap = getFieldsMap(response.body).tripDetails;

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isRequired).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);

        // @ts-expect-error TS18048
        expect(fieldsMap["fields.travel.travelerID"].values.length).to.equal(Users.allUsers.length);
      });

      it.skip("Booking Section should have subsections when booking type is available and isTrip is true", async () => {
        FeatureFlags.injectFeatureFlags(["forms.travel.bookingMatching"], ctx.user);

        const expense = _.cloneDeep(Expenses.testBookingExpense);
        let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
        const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
        expect(bookingSection).to.exist;
        expect(bookingSection.isVisible).to.equal(true);
        expect(bookingSection.isRequired).to.equal(true);
        expect(bookingSection.isEnabled).to.equal(true);

        expect(response.body.notReadyToSubmitReasons).to.exist;

        // @ts-expect-error TS2322
        expense.fields.travel.travelerID = null;
        response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body.notReadyToSubmitReasons).to.include(
          "fields.travel.travelerID is required but has NOT been provided.",
        );

        FeatureFlags.withdrawFeatureFlags(["forms.travel.bookingMatching"], ctx.user);
      });

      it.skip("Booking Section should show booking type field if isTrip is true", async () => {
        FeatureFlags.injectFeatureFlags(["forms.travel.bookingMatching"], ctx.user);

        const expense = _.cloneDeep(Expenses.testAirfareExpense);

        // @ts-expect-error TS18048
        expense.fields.travel.isTrip = true;
        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
        const tripDetailsFieldsMap = _.keyBy(tripDetailsSection.fields, "property");
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isRequired).to.equal(true);
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);
        const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
        expect(bookingSection).to.exist;
        const bookingFieldsMap = _.keyBy(bookingSection.fields, "property");
        expect(bookingFieldsMap["fields.travel.booking.type"].isVisible).to.equal(true);
        expect(bookingFieldsMap["fields.travel.booking.type"].isRequired).to.equal(false);
        expect(bookingFieldsMap["fields.travel.booking.type"].isEnabled).to.equal(false);

        FeatureFlags.withdrawFeatureFlags(["forms.travel.bookingMatching"], ctx.user);
      });

      it.skip("Booking Section should show booking type field if isTrip is false and booking type is not none", async () => {
        FeatureFlags.injectFeatureFlags(["forms.travel.bookingMatching"], ctx.user);

        const expense = _.cloneDeep(Expenses.testAirfareExpense);

        // @ts-expect-error TS18048
        expense.fields.travel.isTrip = false;

        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.exist;
        const tripDetailsFieldsMap = _.keyBy(tripDetailsSection.fields, "property");
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isVisible).to.equal(true);
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isRequired).to.equal(false);
        expect(tripDetailsFieldsMap["fields.travel.travelerID"].isEnabled).to.equal(true);

        const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
        expect(bookingSection).to.exist;
        const bookingFieldsMap = _.keyBy(bookingSection.fields, "property");
        expect(bookingFieldsMap["fields.travel.booking.type"].isVisible).to.equal(true);
        expect(bookingFieldsMap["fields.travel.booking.type"].isRequired).to.equal(false);
        expect(bookingFieldsMap["fields.travel.booking.type"].isEnabled).to.equal(false);

        FeatureFlags.withdrawFeatureFlags(["forms.travel.bookingMatching"], ctx.user);
      });

      it("Booking Section should not show booking type field if isTrip is false and booking type is none", async () => {
        const expense = {
          isASplit: false,
          dateTime: "2022",
          expenseTypeID: "ID1",
          costCenterID: "ID1",
          purpose: "Test",
          amount: 10,
          hasTravelRelatedMerchant: true,
          fields: {
            travel: {
              isTrip: false,
              booking: {
                type: "none",
              },
            },
          },
        };

        const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
        expect(response.body).to.exist;
        expect(response.body.name).to.equal("General Expense Form");

        const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
        expect(tripDetailsSection).to.not.exist;
      });
    });

    it("Should show waitForL2Airfare msg for non-OOP airfare without spotanana BookingSource and level2", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"].isVisible).to.equal(true);
      expect(fieldsMap["message.travel.waitForL2Airfare"].isRequired).to.equal(false);
      expect(fieldsMap["message.travel.waitForL2Airfare"].isEnabled).to.equal(false);

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("Shouldn't show waitForL2Airfare msg for non-OOP airfare without spotanana BookingSource and level2, without forms.travel.bookingMatching ff", async () => {
      FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;
      expect(fieldsMap["message.travel.bookingDataIncomplete"]).to.not.exist;

      FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    });

    it("Shouldn't show waitForL2Airfare msg for non-OOP airfare with level2 ", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      expense.fields.travel.booking.sourceIDs[1].sourceName = "spotnana";
      expense.fields.travel.booking.transaction.hasLevel2 = true;
      let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      let tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      let bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      let fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      expense.fields.travel.booking.sourceIDs[1].sourceName = "test";
      expense.fields.travel.booking.isUnmanaged = true;
      response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      expense.fields.travel.booking.transaction.hasLevel2 = true;
      expense.fields.travel.booking.isUnmanaged = false;
      response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      expense.fields.travel.booking.transaction.hasLevel2 = false;
      expense.isOOP = true;
      response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("Shouldn't show waitForL2Airfare msg for non-OOP car rental without spotanana BookingSource and level2", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testCarRental);
      // _.set(expense, 'fields.travel.booking.transaction.hasLevel2', true);
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      FeatureFlags.injectFeatureFlags(["travel.related.transactions"], ctx.user);
    });

    it("Should show BookingDataIncomlete msg for OOP without spotanana BookingSource and full Transaction Details", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testOOPAirfare);
      expense.isOOP = true;
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isVisible).to.equal(true);
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isRequired).to.equal(false);
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isEnabled).to.equal(false);
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("Should show BookingDataIncomlete msg for non-OOP with level2 and without spotanana BookingSource when booked using spotnana", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      expense.fields.travel.booking.transaction.hasLevel2 = true;
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isVisible).to.equal(true);
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isRequired).to.equal(false);
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isEnabled).to.equal(false);
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("Shouldn't show BookingDataIncomlete msg for submitted expenses", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      expense.fields.travel.booking.transaction.hasLevel2 = true;
      let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      let tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      let bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      let fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.bookingDataIncomplete"].isVisible).to.equal(true);

      expense.status = "readyToPost";
      response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");

      expect(tripDetailsSection).to.exist;
      bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.bookingDataIncomplete"]).to.be.undefined;

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("Shouldn't show BookingDataIncomlete msg for OOP airfare with incomplete Transaction Details ", async () => {
      FeatureFlags.injectFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );

      const expense = _.cloneDeep(Expenses.testSpotnanaAirfare);
      expense.isOOP = true;
      expense.merchant = null;
      const response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("General Expense Form");
      const tripDetailsSection = response.body.fields.find((f) => f.name === "Trip Details");
      expect(tripDetailsSection).to.exist;
      const bookingSection = tripDetailsSection.fields.find((f) => f.name === "Booking");
      const fieldsMap = _.keyBy(bookingSection.fields, "property");
      expect(fieldsMap["message.travel.bookingDataIncomplete"]).to.not.exist;
      expect(fieldsMap["message.travel.waitForL2Airfare"]).to.not.exist;

      FeatureFlags.withdrawFeatureFlags(
        ["travel.related.transactions", "forms.travel.bookingMatching"],
        ctx.user,
      );
    });

    it("should get correct form if form has rule with toggles", async () => {
      const newField = {
        name: "Field_Test_Toggle",
        uiType: "input-dropdown-list-search",
        values: [],
      };

      const { body: createdField } = await Fields.create(newField, 200);

      const { body: forms } = await Forms.getForms(200);
      const testForm: IForm = forms.find((form) => form.name === "General Expense Form");

      // @ts-expect-error TS18048
      const testFormField = testForm.fields.find((field) =>
        field.referenceID ? field.referenceID === createdField.ID : field.ID === createdField.ID,
      );

      const ruleWithToggle = {
        if: "all",
        actions: [
          {
            operator: "set",
            property: "isRequired",
            value: true,
          },
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
        ],
        conditions: [
          {
            operator: "includes",
            property: "toggles",
            value: "test.toggle.for.form",
          },
        ],
      };

      let response = await Forms.addFormFieldRule(
        testForm.ID,
        // @ts-expect-error TS18048
        testFormField.ID,
        testForm.createdDateTime,
        ruleWithToggle,
        200,
      );

      response = await Forms.updateFormField(
        testForm.ID,
        // @ts-expect-error TS18048
        testFormField.ID,
        response.body.createdDateTime,
        { isVisible: false, isRequired: false },
        200,
      );
      await Forms.publishForm(response.body.ID, response.body.createdDateTime, 200);

      response = await Forms.evaluateUsing({ isOOP: true, amount: 100 }, 200);
      let testField = response.body.fields.find((field) =>
        field.referenceID ? field.referenceID === createdField.ID : field.ID === createdField.ID,
      );

      expect(testField.isRequired).to.be.false;
      expect(testField.isVisible).to.be.false;

      FeatureFlags.injectFeatureFlags(["test.toggle.for.form"], ctx.user);
      response = await Forms.evaluateUsing({ amount: 100 }, 200);
      testField = response.body.fields.find((field) =>
        field.referenceID ? field.referenceID === createdField.ID : field.ID === createdField.ID,
      );
      expect(testField.isRequired).to.be.true;
      expect(testField.isVisible).to.be.true;
    });

    it("should get correct list items inside an evaluated form with supportSections = true", async () => {
      FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
      const distance = 100;

      const expense = {
        dateTime: "2022",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test_Purpose",
        amount: 100,
        fields: {
          mileage: {
            distance,
            distanceUnits: "mi",
            distanceMode: DistanceModeType.Calculated,
            isRoundTrip: true,
          },
        },
        isMileage: true,
      };

      let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.isExpenseReadyToSubmit).to.equal(false);
      expect(response.body.notReadyToSubmitReasons).to.exist;

      const mileageSection = response.body.fields.find((f) => f.name === "Mileage Details");
      expect(mileageSection.fields).to.be.an("array");

      response = await Forms.evaluateUsing(
        {
          ...expense,
          ["fields.mileage.route"]: [
            { label: "origin_label", location: "origin_location" },
            { label: "destination_label", location: "destination_location" },
          ],
        },
        200,
        "true",
        ctx,
        null,
        "true",
      );
      expect(response.body.isExpenseReadyToSubmit).to.equal(true);
      expect(response.body.notReadyToSubmitReasons).to.not.exist;
    });

    it("should get correct isEnabled state for mileage expense", async () => {
      FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
      const expense = { isMileage: true, status: "unsubmitted" };

      let response = await Forms.evaluateUsing(expense, 200, "true", ctx, null, "true");
      let mileageSection = response.body.fields.find(({ name }) => name === "Mileage Details");
      mileageSection.fields.forEach((field) => {
        if (
          [
            "fields.mileage.distance",
            "fields.mileage.distanceMode",
            "fields.mileage.route",
            "fields.mileage.isRoundTrip",
            "dateTime",
          ].includes(field.property)
        ) {
          expect(field.isEnabled).to.be.true;
        }
      });

      for (const status of SUBMITTED_STATUSES) {
        response = await Forms.evaluateUsing(
          { ...expense, status },
          200,
          "true",
          ctx,
          null,
          "true",
        );
        mileageSection = response.body.fields.find(({ name }) => name === "Mileage Details");
        mileageSection.fields.forEach((field) => {
          if (
            [
              "fields.mileage.distance",
              "fields.mileage.route",
              "fields.mileage.isRoundTrip",
              "dateTime",
            ].includes(field.property)
          ) {
            expect(field.isEnabled).to.be.false;
          }
        });
      }
    });

    describe("Test default value", { sequential: true }, () => {
      const birdsArray = [];
      const totalItems = 20;
      for (let i = 0; i < totalItems; i++) {
        // @ts-expect-error TS2345
        birdsArray.push({ name: `${i} angry birds, ${i}` });
      }

      // @ts-expect-error TS2532
      const defaultValue = birdsArray[1].name;
      const fieldBody = {
        name: "My angry bird",
        uiType: "input-dropdown-list-search",
        values: birdsArray,
        defaultValue,
      };
      let testField = null;
      let testFieldID = null;
      let response = null;
      let updatedTestField = null;
      const expense = {
        dateTime: "2021",
        expenseTypeID: "ID1",
        costCenterID: "ID1",
        purpose: "Test",
        amount: 235,
        fields: {
          mileage: {
            distance: 1000,
            distanceUnits: "ml",
          },
        },
        isMileage: true,
      };
      beforeAll(async () => {
        FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);

        // @ts-expect-error TS2322
        response = await Fields.create(fieldBody, 200);

        // @ts-expect-error TS18047
        testFieldID = response.body.ID;

        // @ts-expect-error TS2322
        response = await Fields.getByID(testFieldID, 200);

        // @ts-expect-error TS18047
        testField = response.body;

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing(expense, 200, "false");

        // @ts-expect-error TS18047
        expect(response.body).to.exist;

        // @ts-expect-error TS18047
        expect(response.body.name).to.equal("Mileage Expense Form");

        // @ts-expect-error TS18047
        expect(response.body.isExpenseReadyToSubmit).to.equal(true);

        // @ts-expect-error TS18047
        expect(response.body.notReadyToSubmitReasons).to.not.exist;

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(defaultValue);

        // @ts-expect-error TS18047
        expect(updatedTestField.values.length).to.equal(totalItems);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === defaultValue)).to.exist;
      });

      it("should not return defaultValue when visibility rules do not apply to list item which is set as default value", async () => {
        const newRule = {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "amount",
              value: 235,
            },
          ],

          // @ts-expect-error TS18047
          listItems: [testField.values[1].ID],
        };

        await Fields.addVisibilityRule(testFieldID, newRule, 200);

        // @ts-expect-error TS2322
        response = await Fields.getByID(testFieldID, 200);

        // @ts-expect-error TS18047
        updatedTestField = response.body;

        // @ts-expect-error TS18047
        expect(updatedTestField.visibilityRules.length).to.equal(1);
        const paginatedResponse = await Fields.getPaginatedItemsForAField(
          200,

          // @ts-expect-error TS2345
          testFieldID,
          DEFAULT_SIZE_LIMIT,
          null,
          null,
          null,
          true,
          null,
          false,
        );
        expect(paginatedResponse.body.pagination.totalItems).to.equal(19);

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing(expense, 200, "false");

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(defaultValue);

        // @ts-expect-error TS18047
        expect(updatedTestField.values.length).to.equal(totalItems);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === defaultValue)).to.exist;

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing({ ...expense, amount: 200 }, 200, "false");

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(null);

        // @ts-expect-error TS18047
        expect(updatedTestField.values.length).to.equal(totalItems - 1);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === defaultValue)).to.not.exist;
      });

      it("should not return defaultValue when list item is deactivated", async () => {
        // @ts-expect-error TS18047
        const [testListItem] = testField.values.slice(10, 11);
        const newDefaultValue = testListItem.name;
        await Fields.update(testFieldID, { defaultValue: newDefaultValue }, 204);

        // @ts-expect-error TS2322
        response = await Fields.getByID(testFieldID, 200);

        // @ts-expect-error TS18047
        updatedTestField = response.body;

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(newDefaultValue);

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing(expense, 200, "false");

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(newDefaultValue);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === newDefaultValue)).to.exist;

        // Deactivate
        await Fields.updateListItemValuesStatus(
          testFieldID,
          {
            listItemIDs: [testListItem.ID],
            isDeleted: true,
          },
          204,
        );

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing(expense, 200, "false");

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(null);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === newDefaultValue)).to.not
          .exist;

        // Reactivate
        await Fields.updateListItemValuesStatus(
          testFieldID,
          {
            listItemIDs: [testListItem.ID],
            isDeleted: false,
          },
          204,
        );

        // @ts-expect-error TS2322
        response = await Forms.evaluateUsing(expense, 200, "false");

        // @ts-expect-error TS18047
        updatedTestField = _.find(response.body.fields, (item) =>
          item.referenceID ? item.referenceID === testFieldID : item.ID === testFieldID,
        );

        // @ts-expect-error TS18047
        expect(updatedTestField.defaultValue).to.equal(newDefaultValue);

        // @ts-expect-error TS18047
        expect(_.find(updatedTestField.values, (item) => item.name === newDefaultValue)).to.exist;
      });
    });
  });

  describe("POST /v3.0/ruleitems/evaluation", { sequential: true }, () => {
    let customFieldID;
    let customFieldProperties;

    beforeAll(async () => {
      const fieldBody = {
        defaultValue: "value1",
        values: [{ name: "value1" }, { name: "value2" }, { name: "value3" }],
        name: "Test Custom Fields",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);

      const { body: field } = await Fields.getByID(createdField.ID, 200);
      customFieldID = field.ID;
      customFieldProperties = field.values;
    });

    afterAll(async () => {
      await Fields.delete(customFieldID, 204);
    });

    it("should get correct list rule items", async () => {
      const ruleItems = [
        {
          conditions: {
            costCenterID: ["6a90b745-4c1f-4d5e-9215-3532e75ea81a"],
          },
          set: {
            amount: 123,
          },
          ID: "testCC",
        },
        {
          conditions: {
            [customFieldProperties[0].name]: [customFieldProperties[0].ID],
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testID1",
        },
        {
          conditions: {
            [customFieldProperties[1].name]: [customFieldProperties[1].ID],
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testID2",
        },
        {
          conditions: {
            userID: ["5e501c5a7853a9107537cc96"],
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testUser",
        },
        {
          conditions: {
            expenseTypeID: ["df55f1ae-b5d0-410e-9a35-e6efb9279a34"],
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testET",
        },
      ];

      const response = await Forms.evaluateRuleItems(ruleItems, 200);

      expect(response.body).to.exist;
      expect(response.body.length).to.equal(5);
    });

    it("should get correct custom field", async () => {
      const ruleItems = [
        {
          conditions: {
            [customFieldProperties[0].name]: [customFieldProperties[0].ID],
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testID1",
        },
      ];

      const response = await Forms.evaluateRuleItems(ruleItems, 200);

      expect(response.body).to.exist;
      expect(response.body.length).to.equal(1);
      expect(response.body[0].conditions).to.deep.equal({
        [customFieldProperties[0].name]: [
          { name: customFieldProperties[0].name, ID: customFieldProperties[0].ID },
        ],
      });
      expect(response.body[0].set).to.deep.equal({
        [customFieldProperties[2].name]: {
          name: customFieldProperties[2].name,
          ID: customFieldProperties[2].ID,
        },
      });
    });

    it("should get correct result when condition value = null", async () => {
      const ruleItems = [
        {
          conditions: {
            [customFieldProperties[0].name]: null,
          },
          set: {
            [customFieldProperties[2].name]: customFieldProperties[2].ID,
          },
          ID: "testID1",
        },
      ];

      const response = await Forms.evaluateRuleItems(ruleItems, 200);

      expect(response.body).to.exist;
      expect(response.body.length).to.equal(1);
      expect(response.body[0].conditions).to.deep.equal({ value1: null });
    });

    it('should return error "Invalid evaluate Rule Items" when ruleItems = undefined', async () => {
      const ruleItems = undefined;
      const response = await Forms.evaluateRuleItems(ruleItems, 400);
      expect(response.body.errorMessage).to.include("Invalid evaluate Rule Items");
    });

    it('should return error "Request ruleItems should not be empty" when ruleItems = []', async () => {
      const ruleItems = [];
      const response = await Forms.evaluateRuleItems(ruleItems, 400);
      expect(response.body.errorMessage).to.include("Request ruleItems should not be empty");
    });

    // TODO: should be fixed and enabled again in CV3-15735
    it.skip("should get a form with fields.mileage.route in notReadyToSubmitReasons property for isMileage = true", async () => {
      const distance = 10000;
      const response = await Forms.evaluateUsing(
        {
          fields: {
            mileage: {
              distance,
              route: [{ label: "", location: null }],
              distanceMode: DistanceModeType.Calculated,
            },
          },
          isMileage: true,
        },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.notReadyToSubmitReasons).to.exist;
      expect(response.body.notReadyToSubmitReasons).to.include(
        "fields.mileage.route is required but has NOT been provided.",
      );
    });

    it("should get a form without fields.mileage.route in notReadyToSubmitReasons property for isMileage = true", async () => {
      const distance = 10000;
      const response = await Forms.evaluateUsing(
        {
          fields: {
            mileage: {
              distance,
              route: [{ label: "label", location: { property_1: 1, property_2: 2 } }],
              distanceMode: DistanceModeType.Calculated,
            },
          },
          isMileage: true,
        },
        200,
      );
      expect(response.body).to.exist;
      expect(response.body.name).to.equal("Mileage Expense Form");
      expect(response.body.notReadyToSubmitReasons).to.exist;
      expect(response.body.notReadyToSubmitReasons).to.not.include(
        "fields.mileage.route is required but has NOT been provided.",
      );
    });

    it("should get a from without synthetic `Expense Details Section` to split expense", async () => {
      let response = await Forms.evaluateUsing(
        {
          hasSplits: false,
          amount: 1500,
          merchant: {
            name: "LibyanRads Store",
          },
          isPersonal: true,
          orgID: "mock_org",
          isASplit: false,
          isOOP: false,
          currencyCode: "USD",
          status: "unsubmitted",
        },
        200,
        "true",
        ctx,
        null,
        "true",
      );

      let expenseDetailsSection = response.body.fields.find(
        (field) => field.name === "Expense Details",
      );
      expect(_.isNil(expenseDetailsSection)).to.be.false;

      response = await Forms.evaluateUsing(
        {
          hasSplits: false,
          amount: 1500,
          merchant: {
            name: "LibyanRads Store",
          },
          isPersonal: true,
          orgID: "mock_org",
          isASplit: true,
          isOOP: false,
          currencyCode: "USD",
          status: "unsubmitted",
        },
        200,
        "true",
        ctx,
        null,
        "true",
      );

      expenseDetailsSection = response.body.fields.find(
        (field) => field.name === "Expense Details",
      );
      expect(_.isNil(expenseDetailsSection)).to.be.true;
    });
  });
});
