import _ from "lodash";
import { describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Time } from "@core/common";
import { Expect } from "@core/test-utils";

import {
  callAPI,
  mockCtx as ctx,
  EventBus,
  ExpensePolicies,
  Expenses,
  setup,
  Splits,
  testET,
  testLog,
  testPolicies,
  testUsers,
} from "./setup-unit-tests";

const reimbursementStatuses = {
  paid: "Paid - Direct",
  paidIndirect: "Paid - Indirect",
  failed: "Payment Error",
  pending: "Pending Payment",
  pendingTransfer: "Pending Transfer",
  paymentCancelled: "Payment Cancelled",
  deniedPayment: "Denied Payment",
  unpaid: "Unpaid",
};

describe(
  "Expense Search Flagged/Personal/Splits/Reimbursement Scenarios",
  { timeout: 50000 },
  () => {
    let nonPersonalResponses;
    let personalResponses;
    let splitExpense;
    let splitExpense2;
    let splitID;
    const expensesWithFlags = {
      overdueExpenseID: null,
      policyViolationExpenseID: null,
      splitExpenseID: null,
      personalExpenseID: null,
    };

    setup(async () => {
      const policyResponse = await ExpensePolicies.create(testPolicies.flagPolicy, 200);
      await ExpensePolicies.createMapping({
        policyID: policyResponse.body.ID,
        expenseTypeID: testET.vehicleServicesExpenseType?.ID,
        isPersonal: false,
        expectedStatusCode: 200,
      });

      const requestA: any = {
        merchantName: "test",
        customFields: {
          seller: "Apple Store",
        },
        amount: 66600,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "🖥",
      };
      const requestB: any = {
        merchantName: "test",
        customFields: {
          seller: "Apple Store",
        },
        amount: 9900,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "💻",
      };
      const requestC: any = {
        merchantName: "test",
        customFields: {
          seller: "Starbucks Store",
        },
        amount: 750,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "☕️",
      };
      const requestD: any = {
        merchantName: "test",
        customFields: {
          seller: "Starbucks Store",
        },
        amount: 750,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "☕️",
      };
      const requestE: any = {
        merchantName: "test",
        customFields: {
          seller: "Starbucks Store",
        },
        amount: 750,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "☕️",
      };

      const requestF: any = {
        merchantName: "test",
        customFields: {
          seller: "#40-Bellevue Village",
        },
        amount: 100000,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "🍪",
      };
      const requestG: any = {
        merchantName: "test",
        customFields: {
          seller: "Dodecki #12 WA",
        },
        amount: 1200,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        purpose: "🛰",
      };
      const requestH: any = {
        merchantName: "test",
        customFields: {
          seller: "40 Bellevue Village",
        },
        amount: 100000,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.vehicleServicesExpenseType.ID,
        purpose: "🍪",
      };

      const fmExpenses = [requestA, requestC, requestF, requestG];
      const bmExpenses = [requestB, requestD, requestE, requestH];

      ctx.user = testUsers.financeManager;
      nonPersonalResponses = await Promise.all(bmExpenses.map((r) => Expenses.create(r, 200)));
      await Promise.all(
        bmExpenses.map(({ customFields }, i) =>
          Expenses.update(nonPersonalResponses[i].body.ID, { customFields }, 200),
        ),
      );
      personalResponses = await Promise.all(fmExpenses.map((r) => Expenses.create(r, 200)));
      await Promise.all(
        fmExpenses.map(({ customFields }, i) =>
          Expenses.update(personalResponses[i].body.ID, { customFields }, 200),
        ),
      );

      testLog("Create split");
      ctx.user = testUsers.spender;

      let transactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 49999,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });

      let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
      [splitExpense] = response.body.items;

      let request: any = {
        receiptAffidavit: {
          receiptAffidavitAvailable: true,
        },
        purpose: "Plutonium recharge.",
      };
      await Expenses.update(splitExpense.ID, request, 200);

      testLog("Splitting expense...");
      request = {
        purpose: "One plutonium cell",
        expenseTypeID: splitExpense.expenseTypeID,
        amount: 24999,
        merchantName: "LibyanRads Store",
        dateTime: splitExpense.dateTime,
      };
      response = await Splits.create(splitExpense.ID, request, 200);
      splitID = _.get(response, "body.splits[0].ID", "ID");

      testLog("Create another split");
      transactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 50000,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });

      response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
      [splitExpense2] = response.body.items;

      request = {
        receiptAffidavit: {
          receiptAffidavitAvailable: true,
        },
        purpose: "Plutonium recharge.",
      };
      await Expenses.update(splitExpense2.ID, request, 200);

      testLog("Splitting expense...");
      request = {
        purpose: "One plutonium cell",
        expenseTypeID: splitExpense2.expenseTypeID,
        amount: 25000,
        merchantName: "LibyanRads Store",
        dateTime: splitExpense2.dateTime,
      };
      await Splits.create(splitExpense2.ID, request, 200);
      // @ts-expect-error TS18047
      request.expenseTypeID = testET.vehicleServicesExpenseType.ID;
      await Splits.create(splitExpense2.ID, request, 200);
      // Unsubmitted expenses are always in draft
      await Expenses.submit(splitExpense2.ID, 200);
      ctx.user = testUsers.financeManager;
    });

    it("FM should be able to search for personal expenses (no personal)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:true" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      expect(items).to.have.lengthOf(0);
    });

    it("FM should be able to search for personal expenses (without splits)", async function () {
      const request2 = personalResponses.map((expense) => ({
        ID: expense.body.ID,
        requestBody: { isPersonal: true },
      }));
      await Promise.all(
        request2.map(({ ID, requestBody }) => Expenses.update(ID, requestBody, 200)),
      );

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:true" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(4);
      personalResponses.forEach((x) => {
        expect(items.find((item) => x.body.ID === item.ID)).to.exist;
      });
    });

    it("FM should be able to search for personal expenses (with personal splits in draft)", async function () {
      await Splits.update({
        expenseID: splitExpense.ID,
        splitID,
        body: { isPersonal: true },
        expectedStatusCode: 200,
      });

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:true" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(5);
      personalResponses.forEach((x) => {
        expect(items.find((item) => x.body.ID === item.ID)).to.exist;
      });
    });

    it("FM should be able to search for personal expenses (with personal splits NOT in draft)", async function () {
      const request2 = {
        purpose: "One plutonium cell",
        expenseTypeID: splitExpense.expenseTypeID,
        amount: 25000,
        merchantName: "LibyanRads Store",
        dateTime: splitExpense.dateTime,
      };
      await Splits.create(splitExpense.ID, request2, 200);
      // Unsubmitted expenses are always in draft
      await Expenses.submit(splitExpense.ID, 200);

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:true" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(5);
    });

    //TODO: test with flag filters (policyViolation, Overdue, etc.)
    // Add more split expenses with different combinations of flags/isPersonal, draft/non-draft, statuses.

    // Dropping support of this filter until all client stop using combination of
    // `flags.group.type` and `isPersonal` filters for audit-cleared and flagged tiles
    it.skip("FM should be able to search for non-personal expenses", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:false" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(5);
      items.forEach((item) => {
        if (item.ID === splitExpense2.ID) return;
        expect(item.hasSplits).to.equal(false);
      });
      nonPersonalResponses.forEach((x) => {
        expect(items.find((item) => x.body.ID === item.ID)).to.exist;
      });
    });

    it("FM should be able to search for flagged expenses (having personal splits)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:true;flags.group.type[eq]:policyViolation" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(7);
      const splitItems = items.filter((item) => item.hasSplits);
      expect(splitItems).to.have.lengthOf(2);
      expect(splitItems.find((item) => splitExpense2.ID === item.ID)).to.exist;
      expect(splitItems.find((item) => splitExpense.ID === item.ID)).to.exist;
    });

    it("FM should be able to search for audit cleared expenses (not having personal splits)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "isPersonal[eq]:false;flags.group.type[neq]:policyViolation" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.lengthOf(3);
      const splitItem = items.find((item) => item.hasSplits);
      expect(splitItem).to.not.exist;
      nonPersonalResponses.forEach((x) => {
        // @ts-expect-error TS18047
        if (x.body.expenseTypeID === testET.vehicleServicesExpenseType.ID) return;
        expect(items.find((item) => x.body.ID === item.ID)).to.exist;
      });
    });

    it("FM should be able to search for flagged expenses (include personal, split, overdue, policyViolation)", async function () {
      ctx.user = testUsers.spender;
      const splitTransactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 75,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });

      const splitExpenseResponse = await Expenses.getByTransactionID(
        splitTransactionID,
        200,
        "unsubmitted",
      );
      const [splitExpenseItem] = splitExpenseResponse.body.items;

      await Expenses.update(
        splitExpenseItem.ID,
        {
          receiptAffidavit: {
            receiptAffidavitAvailable: true,
          },
          purpose: "Plutonium recharge.",
        },
        200,
      );

      testLog("Splitting expense...");
      await Splits.create(
        splitExpenseItem.ID,
        {
          purpose: "One plutonium cell",
          expenseTypeID: splitExpense.expenseTypeID,
          amount: 75,
          merchantName: "LibyanRads Store",
          dateTime: splitExpense.dateTime,
        },
        200,
      );
      await Expenses.submit(splitExpenseItem.ID, 200);

      ctx.user = testUsers.financeManager;

      const flaggedExpenses = [50, 75, 1000].map((amount) => ({
        merchantName: "test",
        customFields: {
          seller: "Apple Store",
        },
        amount,
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.vehicleServicesExpenseType.ID,
        purpose: "🖥",
      }));

      const flaggedResponses = await Promise.all(
        flaggedExpenses.map((r) => Expenses.create(r, 200)),
      );

      await Expenses.update(flaggedResponses[1]?.body.ID, { isPersonal: true }, 200);

      expensesWithFlags.splitExpenseID = splitExpenseItem.ID;

      expensesWithFlags.overdueExpenseID = flaggedResponses[0]?.body.ID;

      expensesWithFlags.personalExpenseID = flaggedResponses[1]?.body.ID;

      expensesWithFlags.policyViolationExpenseID = flaggedResponses[2]?.body.ID;

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          filter: "bubbles[contains]:overdue,policyViolation,personal,split;",
        },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const items = _.get(response, "body.items", []);

      const expenseWithSplitFlag = items.find(
        (item) => item.ID === expensesWithFlags.splitExpenseID,
      );
      const expenseWithPolicyFlag = items.find(
        (item) => item.ID === expensesWithFlags.policyViolationExpenseID,
      );
      const ExpenseWithOverdueFlag = items.find(
        (item) => item.ID === expensesWithFlags.overdueExpenseID,
      );
      const expenseWithPersonalFlag = items.find(
        (item) => item.ID === expensesWithFlags.personalExpenseID,
      );

      expect(expenseWithSplitFlag).to.exist;
      expect(expenseWithPolicyFlag).to.exist;
      expect(ExpenseWithOverdueFlag).to.exist;
      expect(expenseWithPersonalFlag).to.exist;
    });

    it("FM should be able to search for flagged expenses (include personal and splits)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "bubbles[contains]:personal,split" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      const expenseWithSplitFlag = items.find(
        (item) => item.ID === expensesWithFlags.splitExpenseID,
      );
      const expenseWithPolicyFlag = items.find(
        (item) => item.ID === expensesWithFlags.policyViolationExpenseID,
      );
      const ExpenseWithOverdueFlag = items.find(
        (item) => item.ID === expensesWithFlags.overdueExpenseID,
      );
      const expenseWithPersonalFlag = items.find(
        (item) => item.ID === expensesWithFlags.personalExpenseID,
      );

      expect(expenseWithSplitFlag).to.exist;
      expect(expenseWithPolicyFlag).to.not.exist;
      expect(ExpenseWithOverdueFlag).to.not.exist;
      expect(expenseWithPersonalFlag).to.exist;
    });

    it("FM should be able to search for flagged expenses (include overdue and splits)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "bubbles[contains]:overdue,split;" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      const expenseWithSplitFlag = items.find(
        (item) => item.ID === expensesWithFlags.splitExpenseID,
      );
      const expenseWithPolicyFlag = items.find(
        (item) => item.ID === expensesWithFlags.policyViolationExpenseID,
      );
      const ExpenseWithOverdueFlag = items.find(
        (item) => item.ID === expensesWithFlags.overdueExpenseID,
      );
      const expenseWithPersonalFlag = items.find(
        (item) => item.ID === expensesWithFlags.personalExpenseID,
      );

      expect(expenseWithSplitFlag).to.exist;
      expect(expenseWithPolicyFlag).to.not.exist;
      expect(ExpenseWithOverdueFlag).to.exist;
      expect(expenseWithPersonalFlag).to.not.exist;
    });

    it("FM should be able to search for flagged expenses (include overdue and policyViolation)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: "bubbles[contains]:overdue,policyViolation;" },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      const expenseWithSplitFlag = items.find(
        (item) => item.ID === expensesWithFlags.splitExpenseID,
      );
      const expenseWithPolicyFlag = items.find(
        (item) => item.ID === expensesWithFlags.policyViolationExpenseID,
      );
      const ExpenseWithOverdueFlag = items.find(
        (item) => item.ID === expensesWithFlags.overdueExpenseID,
      );
      const expenseWithPersonalFlag = items.find(
        (item) => item.ID === expensesWithFlags.personalExpenseID,
      );

      expect(expenseWithSplitFlag).to.not.exist;
      expect(expenseWithPolicyFlag).to.exist;
      expect(ExpenseWithOverdueFlag).to.exist;
      expect(expenseWithPersonalFlag).to.not.exist;
    });

    it("Should not return anything if there is a conflict in the filters (auditCleared and personal)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          filter:
            "bubbles[contains]:personal;isPersonal[eq]:false;flags.group.type[neq]:policyViolation",
        },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      expect(items).to.have.lengthOf(0);
    });

    it("Should not return anything if there is a conflict in the filters (auditCleared and policyViolation)", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: {
          filter:
            "bubbles[contains]:policyViolation;isPersonal[eq]:false;flags.group.type[neq]:policyViolation",
        },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;

      expect(items).to.have.lengthOf(0);
    });

    it("FM should be able to search for reimbursement flagged expenses (include Unpaid)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
            status: "Unpaid",
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };

      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.unpaid}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) => fields?.reimbursement?.status === reimbursementStatuses.unpaid,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include Pending Payment)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await EventBus.receiveReimbursementStatus({
        expenseID: res.body.ID,
        orgID: ctx.user.orgID,
        userID: ctx.user.ID,
        status: reimbursementStatuses.pending,
      });
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.pending}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) => fields?.reimbursement?.status === reimbursementStatuses.pending,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include Pending Transfer)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
            scheduledPaymentDateTime: Time.now(),
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      const scheduledPaymentDateTime = Time.now();
      await EventBus.receiveReimbursementScheduled(
        res.body.ID,
        ctx.user.orgID,
        scheduledPaymentDateTime,
      );
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.pendingTransfer}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) =>
          fields?.reimbursement?.status === reimbursementStatuses.unpaid &&
          fields.reimbursement.scheduledPaymentDateTime === scheduledPaymentDateTime,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include Paid - Indirect)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await EventBus.receiveReimbursementPaid(res.body.ID, ctx.user.orgID, ctx.user.ID);
      await EventBus.receiveReimbursementStatus({
        expenseID: res.body.ID,
        orgID: ctx.user.orgID,
        userID: ctx.user.ID,
        status: reimbursementStatuses.paidIndirect,
      });
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.paidIndirect}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) => fields?.reimbursement?.status === reimbursementStatuses.paidIndirect,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include Paid - Direct)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await EventBus.receiveReimbursementPaid(res.body.ID, ctx.user.orgID, ctx.user.ID);
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.paid}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) => fields?.reimbursement?.status === reimbursementStatuses.paid,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include Payment Error)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await EventBus.receiveReimbursementStatus({
        expenseID: res.body.ID,
        orgID: ctx.user.orgID,
        userID: ctx.user.ID,
        status: reimbursementStatuses.failed,
      });
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.failed}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(
        ({ fields }) => fields?.reimbursement?.status === reimbursementStatuses.failed,
      );
      expect(isExpensesMatchFilter).to.be.true;
    });

    it("FM should be able to search for reimbursement flagged expenses (include Denied Payment)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await Expenses.reject(expenseID, 200);

      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.deniedPayment}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpenseInResponse = items.some(({ ID }) => ID === expenseID);
      expect(isExpenseInResponse).to.be.true;
    });

    it("FM should be able to search for reimbursement flagged expenses (Payment Cancelled should be included in Payment Error result)", async function () {
      const expenseRequest: any = {
        dateTime: Time.now(),
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
        isOOP: true,
        purpose: "💻",
        amount: 9900,
        merchantName: "Arco",
        fields: {
          reimbursement: {
            isReimbursable: true,
          },
        },
        customFields: {
          seller: "Apple Store",
        },
        status: "unsubmitted",
      };
      ctx.user = testUsers.spender;

      const res = await Expenses.create(expenseRequest, 200);
      const expenseID = res.body.ID;
      await Expenses.submit(expenseID, 200);
      ctx.user = testUsers.financeManager;
      await EventBus.receiveReimbursementStatus({
        expenseID: res.body.ID,
        orgID: ctx.user.orgID,
        userID: ctx.user.ID,
        status: reimbursementStatuses.paymentCancelled,
      });
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:"${reimbursementStatuses.failed}";` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(({ fields }) =>
        [reimbursementStatuses.paymentCancelled, reimbursementStatuses.failed].includes(
          fields?.reimbursement?.status ?? "",
        ),
      );
      expect(isExpensesMatchFilter).to.be.true;
      const isExpenseInResponse = items.some(({ ID }) => ID === expenseID);
      expect(isExpenseInResponse).to.be.true;
    });
    it("FM should be able to search for reimbursement flagged expenses (include all statuses)", async function () {
      const statuses = Object.values(reimbursementStatuses);
      const filter = statuses.map((status) => `"${status}"`).join(",");
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { filter: `bubbles[contains]:${filter};` },
      };

      const response = await callAPI(request);
      Expect.paginatedResponse<IExpense>(response);
      const { items } = response.body;
      expect(items).to.have.length.above(0);
      const isExpensesMatchFilter = items.every(({ fields }) =>
        statuses.includes(fields?.reimbursement?.status ?? ""),
      );
      expect(isExpensesMatchFilter).to.be.true;
    });
  },
);
