import { beforeAll, describe, expect, it } from "vitest";

import type { IExpenseMerchant, IExpenseType } from "@core/center-sdk";
import { Time, Utils, type IPaginatedResponse } from "@core/common";
import * as Test from "@core/test-utils";
import { Expect, getAuthToken, Mocks, TestCredentials, testLog } from "@core/test-utils";

import { Dwolla, Expenses, Organizations, Policies, Users } from "./integration-utils";

const { callAPI, Merchants } = Test;

const ONE_DAY_IN_MILLIS = 1000 * 24 * 60 * 60;
const env = "stage";

const ctx = Mocks.getMockContext({
  service: "dwolla-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: env,
});

enum DwollaWebhookEvent {
  customerTransferFailed = "customer_transfer_failed",
  customerTransferCompleted = "customer_transfer_completed",
  customerTransferCreated = "customer_transfer_created",
  customerTransferCancelled = "customer_transfer_cancelled",
  customerFundingSourceAdded = "customer_funding_source_added",
  customerFundingSourceRemoved = "customer_funding_source_removed",
}

enum DwollaTransferStatus {
  unpaid = "Unpaid",
  paidDirect = "Paid - Direct",
  paidIndirect = "Paid - Indirect",
  paymentCancelled = "Payment Cancelled",
  paymentError = "Payment Error",
  paymentPending = "Pending Payment",
}

// Reimbursements Integration org id for stage
const orgID = "51c7464b-25fa-4d6d-8de2-bb99f538ad03";
const spUserID = "64246ace0c4efe6ce41ebadd";

const getRandomAmount = () => Math.floor(Math.random() * 150) + 1;

let fmToken: string;
let spToken: string;
let customerId: string;
const email = `${Date.now().toString(36)}@live.domain`;
let fundingSourceId: string;
let merchant: IExpenseMerchant;
let expenseType: IExpenseType;

async function createAndApproveExpense(scheduledPaymentDateTime?) {
  const amount = getRandomAmount();
  const request = {
    isOOP: true,
    merchantName: merchant.name,
    merchantID: merchant.ID,
    amount,
    dateTime: Time.now(),
    expenseTypeID: expenseType.ID,
  };
  const expenseResponse = await Expenses.create(spToken, request);
  await Utils.wait(500);
  await Expenses.submit(spToken, expenseResponse?.data.ID);
  await Utils.wait(500);
  await Expenses.approve(fmToken, expenseResponse?.data.ID);
  let expense = await Expenses.getByID(fmToken, expenseResponse?.data.ID, 200);
  const yesterdayDate = Time.addMilliseconds(Time.now(), -ONE_DAY_IN_MILLIS);
  await Policies.addScheduledPaymentDateTime(
    fmToken,
    orgID,
    // @ts-expect-error TS18048
    expense.body,
    scheduledPaymentDateTime || yesterdayDate,
  );
  expense = await Expenses.getByID(fmToken, expenseResponse?.data.ID, 200);
  // @ts-expect-error TS18048
  expect(expense.body.fields.reimbursement.scheduledPaymentDateTime).to.exist;
  // @ts-expect-error TS18048
  return expense.body;
}

async function createExpense() {
  const amount = getRandomAmount();

  const request = {
    isOOP: true,
    merchantName: merchant.name,
    merchantID: merchant.ID,
    amount,
    dateTime: Time.now(),
    expenseTypeID: expenseType.ID,
  };
  const expenseResponse = await Expenses.create(spToken, request);
  await Expenses.submit(spToken, expenseResponse?.data.ID);
  return expenseResponse?.data;
}

async function createArchivedExpense() {
  const amount = getRandomAmount();

  const request = {
    isOOP: true,
    merchantName: merchant.name,
    merchantID: merchant.ID,
    amount,
    dateTime: Time.now(),
    expenseTypeID: expenseType.ID,
  };
  const expenseResponse = await Expenses.create(spToken, request);
  await Utils.wait(500);
  await Expenses.submit(spToken, expenseResponse?.data.ID);
  await Utils.wait(500);
  await Expenses.approve(fmToken, expenseResponse?.data.ID);
  let expense = await Expenses.getByID(fmToken, expenseResponse?.data.ID, 200);
  const yesterdayDate = Time.addMilliseconds(Time.now(), -ONE_DAY_IN_MILLIS);
  // @ts-expect-error TS2339
  await Policies.addScheduledPaymentDateTime(fmToken, orgID, expense.body, yesterdayDate);
  expense = await Expenses.getByID(fmToken, expenseResponse?.data.ID, 200);
  // @ts-expect-error TS2339
  expect(expense.body.fields.reimbursement.scheduledPaymentDateTime).to.exist;
  await Expenses.archive(fmToken, expenseResponse?.data.ID);
  await Utils.wait(500);
  // @ts-expect-error TS2339
  return expense.body;
}

async function waitForStatusChange(token, eventData, expectedResult) {
  const { eventTopic, subscriptionId, orgID: eventOrgID, transferID } = eventData;
  let status = null;
  let maxRetryCount = 10;
  let eventRecieved = false;
  while (status !== expectedResult && maxRetryCount) {
    await Dwolla.processTransfers(token);
    const eventResult = await waitForWebhookEvent(
      eventTopic,
      subscriptionId,
      eventOrgID,
      transferID,
      10,
    );
    if (eventResult) {
      eventRecieved = true;
    }
    const result = await Dwolla.getTransferByID(token, transferID);
    status = result?.data.status;
    maxRetryCount--;
    await Utils.wait(2000);
  }
  if (status !== expectedResult) {
    const message = eventRecieved
      ? `${eventTopic} event received, but transfer status hasn't changed`
      : `${eventTopic} event never received. Transfer status hasn't changed.`;
    testLog(message);
  }
  return status;
}

// eslint-disable-next-line max-params
async function waitForWebhookEvent(
  eventTopic,
  subscriptionId,
  eventOrgID,
  resourceID,
  maxRetryCount = 20,
) {
  testLog(`Waiting for ${eventTopic} event for ${resourceID}`);
  let retryCount = 1;
  const transfer_topics = new Set([
    DwollaWebhookEvent.customerTransferFailed,
    DwollaWebhookEvent.customerTransferCompleted,
    DwollaWebhookEvent.customerTransferCreated,
    DwollaWebhookEvent.customerTransferCancelled,
  ]);
  let eventRecieved = false;
  let crRootToken = await getAuthToken(ctx, TestCredentials.CR.CR);
  while (!eventRecieved) {
    testLog("Getting Webhook event");
    const response = await Dwolla.getWebhookEvents(crRootToken, eventOrgID, subscriptionId);
    if (response?.status === 403) {
      crRootToken = await getAuthToken(ctx, TestCredentials.CR.CR);
    } else if (response?.status === 200) {
      response.data.forEach((event) => {
        if (event.topic === eventTopic) {
          event.attempts.forEach((attempt) => {
            const attemptID =
              transfer_topics.has(eventTopic) === true
                ? attempt.request.body.correlationId.split(".")[2]
                : attempt.request.body.resourceId;
            if (attemptID === resourceID) {
              testLog(`${eventTopic} event recieved`);
              eventRecieved = true;
            }
          });
        }
      });
    } else {
      testLog(`${response?.status} ${response?.data}`);
    }
    ++retryCount;
    if (retryCount === maxRetryCount) {
      testLog(`${eventTopic} event never recieved, Continuing in hopes the test still passes`);
      break;
    }
    await Utils.wait(1000);
  }
  return eventRecieved;
}

describe(
  "Dwolla Integration Tests",
  {
    retry: 2,
    timeout: 1_800_000,
    // TODO: Delays in Dwolla's API responses make these unreliable. Some of these are covered in
    // other tests but we should find a way to make these pass without overwhelming their system.
    todo: true,
  },
  () => {
    beforeAll(async () => {
      fmToken = await getAuthToken(ctx, TestCredentials.reimbursement.FM);
      spToken = await getAuthToken(ctx, TestCredentials.reimbursement.SP);
      const response = await callAPI(env, fmToken, {
        method: "POST",
        url: "/dwolla/v3.0/customers/",
        data: {
          firstName: "NEW",
          lastName: "CUSTOMER",
          email,
        },
      });
      expect(response?.status).to.equal(201);
      customerId = response?.data;
      expect(customerId).to.be.a("string");
      expect(customerId.length).to.equal(36);
    });

    it("Should update and validate a customer", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/customers/${customerId}`,
        data: {
          firstName: "NEW",
          lastName: "CUSTOMER",
          email,
          address1: "Str. G-ral Traian Mosoiu, nr.24, Bran",
          city: "Transylvania",
          state: "DC",
          postalCode: "20006",
          dateOfBirth: "1960-07-14",
          ssn: "555-66-7777",
          type: "personal",
        },
      });
      expect(response?.status).to.equal(200);
    });

    it("Should try to update SSN", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/customers/${customerId}`,
        data: {
          ssn: "555-66-1234",
        },
      });
      expect(response?.status).to.equal(400);
      expect(response?.data._embedded.errors[0].code).to.equal("ReadOnly");
      expect(response?.data._embedded.errors[0].message).to.equal("Ssn cannot be modified.");
    });

    it("Should try to update firstName", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/customers/${customerId}`,
        data: {
          firstName: "OLD",
        },
      });
      expect(response?.status).to.equal(400);
      expect(response?.data._embedded.errors[0].code).to.equal("ReadOnly");
      expect(response?.data._embedded.errors[0].message).to.equal("FirstName cannot be modified.");
    });

    it("Should try to update lastName", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/customers/${customerId}`,
        data: {
          lastName: "REMOTSUC",
        },
      });
      expect(response?.status).to.equal(400);
      expect(response?.data._embedded.errors[0].code).to.equal("ReadOnly");
      expect(response?.data._embedded.errors[0].message).to.equal("LastName cannot be modified.");
    });

    it("Should try to update dateOfBirth", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/customers/${customerId}`,
        data: {
          dateOfBirth: "1980-07-14",
        },
      });
      expect(response?.status).to.equal(400);
      expect(response?.data._embedded.errors[0].code).to.equal("ReadOnly");
      expect(response?.data._embedded.errors[0].message).to.equal(
        "DateOfBirth cannot be modified.",
      );
    });

    it("Should should verify a created customer", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/customers/${customerId}`,
      });

      expect(response?.status).to.equal(200);
      const newConsumer = response?.data;
      expect(newConsumer.firstName).to.equal("NEW");
      expect(newConsumer.lastName).to.equal("CUSTOMER");
      expect(newConsumer.address1).to.equal("Str. G-ral Traian Mosoiu, nr.24, Bran");
      expect(newConsumer.city).to.equal("Transylvania");
      expect(newConsumer.id).to.equal(customerId);
    });

    it("Should get a customer", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/customers/${customerId}`,
      });

      expect(response?.status).to.equal(200);
      expect(response?.data["state"]).to.equal("DC");
    });

    it("Should get client-token", async () => {
      const response = await callAPI(env, fmToken, {
        method: "POST",
        url: "/dwolla/v3.0/client-token",
        data: {
          action: "customer.update",
          _links: {
            customer: {
              href: `https://api-sandbox.dwolla.com/customers/${customerId}`,
            },
          },
        },
      });
      expect(response?.data.token).to.be.a("string");
    });

    it("Should get funding-sources-token", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/funding-sources-token/${customerId}`,
      });

      expect(response?.data.token).to.be.a("string");
    });

    it("Should get business-classifications", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: "/dwolla/v3.0/business-classifications",
      });

      expect(response?.data).to.be.a("array");
    });

    it("Should create a funding-source", async () => {
      const accountNumber: string = (
        "00000000000" + (Date.now() - new Date("2022-01-01").getTime()).toString()
      ).slice(-12);
      const response = await callAPI(env, fmToken, {
        method: "POST",
        url: `/dwolla/v3.0/customers/${customerId}/funding-sources`,
        data: {
          routingNumber: "121000358",
          accountNumber,
          bankAccountType: "checking",
          name: "Unit Test Account",
        },
      });
      fundingSourceId = response?.data;
      expect(response?.status).to.equal(201);
      expect(fundingSourceId).to.be.a("string");
    });

    it("Should list funding-sources", async () => {
      // const accountNumber: string = (
      //   "00000000000" + (Date.now() - new Date("2022-01-01").getTime()).toString()
      // ).slice(-12);
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/customers/${customerId}/funding-sources`,
      });
      expect(response?.status).to.equal(200);
    });

    it("Should update a funding-source", async () => {
      // const accountNumber: string = (
      //   "00000000000" + (Date.now() - new Date("2022-01-01").getTime()).toString()
      // ).slice(-12);
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
        data: {
          id: fundingSourceId,
          name: "Mr Underhill's Checking",
        },
      });
      expect(response?.status).to.equal(200);
    });

    it("Should get a funding-source", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
      });
      expect(response?.status).to.equal(200);
      expect(response?.data["name"]).to.equal("Mr Underhill's Checking");
    });

    it("Should initiate a micro-deposit", async () => {
      const response = await callAPI(env, fmToken, {
        method: "POST",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}/micro-deposits`,
      });
      expect(response?.status).to.equal(201);
    });

    it("Should get a micro-deposit", async () => {
      const response = await callAPI(env, fmToken, {
        method: "GET",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}/micro-deposits`,
      });
      expect(response?.status).to.equal(200);
      expect(response?.data["status"]).to.equal("pending");
    });

    it("Should verify a micro-deposit", async () => {
      const response = await callAPI(env, fmToken, {
        method: "PUT",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}/micro-deposits`,
        data: {
          amount1: "0.04",
          amount2: "0.07",
        },
      });
      expect(response?.status).to.equal(200);
    });

    it("Should delete a funding-source", async () => {
      const response = await callAPI(env, fmToken, {
        method: "DELETE",
        url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
      });
      expect(response?.status).to.equal(200);
    });

    describe("Money transfers", () => {
      let orgFundingSourceID: string;
      let orgCustomerID: string;
      let spCustomerID: string;
      let spFundingSourceID: string;
      let subscriptionId: string;

      beforeAll(async () => {
        const rootToken = await getAuthToken(ctx, TestCredentials.CR.CR);
        const response = await Dwolla.getWebhookSubscription(rootToken, orgID, 200);
        subscriptionId = response?.data[0].id;

        // Clean up org
        // ===========================
        const orgDwollaCustomerInfoResponse = await Organizations.getOrgDwollaCustomerInfo(
          fmToken,
          orgID,
        );
        orgCustomerID = orgDwollaCustomerInfoResponse?.data.customerID;
        const orgFundingSources = orgDwollaCustomerInfoResponse?.data.fundingSources ?? [];
        for (const fs of orgFundingSources) {
          await Dwolla.deleteFundingSource(fmToken, fs.id);
        }
        // ===========================

        // Clean up spender
        // ===========================
        const userDwollaCustomerInfoResponse = await Users.getUserDwollaCustomerInfo(
          fmToken,
          spUserID,
        );
        spCustomerID = userDwollaCustomerInfoResponse?.data.customerID;
        const spFundingSources = userDwollaCustomerInfoResponse?.data.fundingSources ?? [];
        for (const fs of spFundingSources) {
          await Dwolla.deleteFundingSource(fmToken, fs.id);
        }
        // ===========================

        // Add FS to org
        // ===========================
        const orgFundingSourceResponse = await Dwolla.addFundingSource(fmToken, orgCustomerID);
        orgFundingSourceID = orgFundingSourceResponse?.data;
        await waitForWebhookEvent(
          DwollaWebhookEvent.customerFundingSourceAdded,
          subscriptionId,
          orgID,
          orgFundingSourceID,
        );
        await Dwolla.initiateMicroDeposit(fmToken, orgFundingSourceID);
        await Dwolla.verifyMicroDeposit(fmToken, orgFundingSourceID);

        const requestBody = {
          isDirectReimbursable: true,
        };
        await Organizations.updateDwollaCustomer(fmToken, orgID, requestBody);
        // ===========================

        // Add FS to sp
        // ===========================
        const fundingSourceResponse = await Dwolla.addFundingSource(spToken, spCustomerID);
        spFundingSourceID = fundingSourceResponse?.data;
        await waitForWebhookEvent(
          DwollaWebhookEvent.customerFundingSourceAdded,
          subscriptionId,
          orgID,
          spFundingSourceID,
        );
        await Dwolla.initiateMicroDeposit(spToken, spFundingSourceID);
        await Dwolla.verifyMicroDeposit(spToken, spFundingSourceID);
        // ===========================

        // Create transfers to make sure that previously created expenses will not affect the tests below
        // ===========================
        await Dwolla.prepareTransfers(fmToken, orgID);
        await Dwolla.processTransfers(fmToken);
        // ===========================

        const merchants = await Merchants.asyncGetMerchants(env, "v3.0", spToken);
        Expect.axiosSuccess<IPaginatedResponse<IExpenseMerchant>>(merchants);
        expect(merchants.data.items).to.exist;
        expect(merchants.data.items).to.have.length.above(0);
        // @ts-expect-error TS2322
        [merchant] = merchants.data.items;
        const expenseTypes = await Expenses.getExpenseTypes(spToken, 200);
        [expenseType] = expenseTypes?.data ?? [];
        expect(expenseType).to.exist;
      });

      it("Critical - The sum of transfers should be the same as the sum of approved OOP expenses", async () => {
        const scheduledPaymentDateTime = Time.addMilliseconds(Time.now(), -(ONE_DAY_IN_MILLIS * 2));
        const expenseA = await createAndApproveExpense(scheduledPaymentDateTime);
        const expenseB = await createAndApproveExpense(scheduledPaymentDateTime);
        const expenses = [expenseA, expenseB];

        await Dwolla.prepareTransfers(fmToken, orgID);

        const expensesSum = expenses.reduce((acc, expense) => acc + expense.amount, 0);

        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expenseA.ID);

        expect(transferResponse?.data.length).to.equal(1);

        const [transfer] = transferResponse?.data ?? [];
        const spendersExpenses = transfer.expenses;
        const transferTotal = spendersExpenses.reduce((acc, expense) => acc + expense.amount, 0);

        await waitForWebhookEvent(
          DwollaWebhookEvent.customerTransferCreated,
          subscriptionId,
          orgID,
          transfer.ID,
        );

        expect(spendersExpenses.length).to.be.equal(expenses.length);
        expect(transferTotal).to.be.equal(expensesSum);

        const isExpensesAmountValid = spendersExpenses.every((transferExpense) =>
          expenses.some((expense) => {
            return transferExpense.ID === expense.ID && transferExpense.amount === expense.amount;
          }),
        );
        expect(isExpensesAmountValid).to.be.equal(true);

        const eventData = {
          eventTopic: DwollaWebhookEvent.customerTransferCompleted,
          subscriptionId,
          orgID,
          transferID: transfer.ID,
        };
        const transferStatus = await waitForStatusChange(
          fmToken,
          eventData,
          DwollaTransferStatus.paidDirect,
        );
        expect([
          DwollaTransferStatus.paidDirect,
          DwollaTransferStatus.paymentError,
          DwollaTransferStatus.paymentPending,
        ]).to.include(transferStatus);
      });

      it("Critical - Should include expense in transfer only once", async () => {
        await createAndApproveExpense();

        const prepareTransfersResponse1 = await Dwolla.prepareTransfers(fmToken, orgID);
        expect(prepareTransfersResponse1?.data.totalTransfers).to.equal(1);

        const transfersResponse1 = await Dwolla.getTransfers(fmToken);

        const prepareTransfersResponse2 = await Dwolla.prepareTransfers(fmToken, orgID);
        expect(prepareTransfersResponse2?.data.totalTransfers).to.equal(0);

        const transfersResponse2 = await Dwolla.getTransfers(fmToken);
        expect(transfersResponse1?.data.totalTransfers).to.be.equal(
          transfersResponse2?.data.totalTransfers,
        );
      });

      it("Critical - Should never have an expense that isn't approved be sent as part of a batch", async () => {
        await Dwolla.prepareTransfers(fmToken, orgID);

        const approvedExpense = await createAndApproveExpense();
        const unapprovedExpense = await createExpense();

        const prepareTransferResponse = await Dwolla.prepareTransfers(fmToken, orgID);
        expect(prepareTransferResponse?.data.totalTransfers).to.equal(1);

        const [{ data: approvedExpenseTransfers }, { data: unapprovedExpenseTransfers }] =
          await Promise.all([
            Dwolla.getTransferByExpenseID(fmToken, approvedExpense.ID),
            Dwolla.getTransferByExpenseID(fmToken, unapprovedExpense.ID),
          ]);
        expect(!!approvedExpenseTransfers.length).to.equal(true);
        expect(!!unapprovedExpenseTransfers.length).to.equal(false);
      });

      it("Critical - Should never have an expense that is not approved/archived and unpaid be sent as part of a batch", async () => {
        await Dwolla.prepareTransfers(fmToken, orgID);

        const approvedExpense = await createAndApproveExpense();
        const archivedExpense = await createArchivedExpense();
        const unapprovedExpense = await createExpense();

        expect(approvedExpense.fields.reimbursement.status).to.equal(DwollaTransferStatus.unpaid);
        expect(archivedExpense.fields.reimbursement.status).to.equal(DwollaTransferStatus.unpaid);

        const prepareTransferResponse = await Dwolla.prepareTransfers(fmToken, orgID);

        expect(prepareTransferResponse?.data.totalTransfers).to.equal(1);

        const [
          { data: approvedExpenseTransfers },
          { data: archivedExpenseTransfers },
          { data: unapprovedExpenseTransfers },
        ] = await Promise.all([
          Dwolla.getTransferByExpenseID(fmToken, approvedExpense.ID),
          Dwolla.getTransferByExpenseID(fmToken, archivedExpense.ID),
          Dwolla.getTransferByExpenseID(fmToken, unapprovedExpense.ID),
        ]);
        expect(!!approvedExpenseTransfers.length).to.equal(true);
        expect(!!archivedExpenseTransfers.length).to.equal(true);
        expect(!!unapprovedExpenseTransfers.length).to.equal(false);
      });

      it("Critical - Shall not return duplicate expenseID's", async () => {
        await createAndApproveExpense();
        const expense = await createAndApproveExpense();
        await Dwolla.prepareTransfers(fmToken, orgID);

        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
        expect(transferResponse?.data.length).to.equal(1);
        const [transfer] = transferResponse?.data ?? [];
        expect(transfer.expenses).to.exist;
        const idsArray = [];
        // @ts-expect-error TS2345
        transfer.expenses.forEach((_expense) => idsArray.push(_expense.ID));

        const isDuplicatesExist = new Set(idsArray).size !== idsArray.length;
        expect(isDuplicatesExist).to.equal(false);
      });

      it("Critical - An expense reimbursement status should never change after it has been Paid - Direct", async () => {
        const expense = await createAndApproveExpense();
        await Dwolla.prepareTransfers(fmToken, orgID);
        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
        expect(transferResponse?.data.length).to.equal(1);
        const [transfer] = transferResponse?.data ?? [];
        expect(transfer).to.exist;

        await waitForWebhookEvent(
          DwollaWebhookEvent.customerTransferCreated,
          subscriptionId,
          orgID,
          transfer.ID,
        );

        const eventData = {
          eventTopic: DwollaWebhookEvent.customerTransferCompleted,
          subscriptionId,
          orgID,
          transferID: transfer.ID,
        };
        const transferStatus = await waitForStatusChange(
          fmToken,
          eventData,
          DwollaTransferStatus.paidDirect,
        );

        expect(transferStatus).to.equal(DwollaTransferStatus.paidDirect);

        let result = await Expenses.getByID(fmToken, expense.ID);
        // @ts-expect-error TS2532
        const expenseBeforeUpdate = result.body;
        const paidDirectBubble = expenseBeforeUpdate.bubbles.find(
          (bubble) => bubble.title === DwollaTransferStatus.paidDirect,
        );
        expect(paidDirectBubble).to.exist;

        await Expenses.archive(fmToken, expense.ID);
        await Expenses.unarchive(fmToken, expense.ID);

        result = await Expenses.getByID(fmToken, expense.ID);
        // @ts-expect-error TS2532
        const expenseAfterUpdate = result.body;
        const paidDirectBubbleAfterUpdate = expenseAfterUpdate.bubbles.find(
          (bubble) => bubble.title === DwollaTransferStatus.paidDirect,
        );
        expect(paidDirectBubbleAfterUpdate).to.exist;

        expect(expenseBeforeUpdate.fields.reimbursement).to.deep.equal(
          expenseAfterUpdate.fields.reimbursement,
        );
      });

      it("the transfer funds endpoint should return the same response for the same request body and idempotency-key (no new transaction is created)", async () => {
        const transferBody = {
          type: "fullyPaid",
          status: "Pending Payment",
          currencyCode: "USD",
          totalAmount: 611,
          spender: {
            firstName: "Test",
            lastName: "Spender",
            prefix: "",
            userID: "637d1b1fafc7183253e99c0c",
            avatar: {
              color: "",
              uri: "",
            },
          },
          createdDateTime: "2023-03-24T00:00:00.000Z",
          updatedDateTime: "2023-03-24T16:22:10.064Z",
          expenses: [
            {
              ID: "919fca48-30f4-41c9-8099-5ff4915c3841",
              amount: 611,
            },
          ],
          sourceFundingSourceId: orgFundingSourceID,
          destinationFundingSourceId: spFundingSourceID,
          batchID: Utils.newID(),
          ID: Utils.newID(),
          orgID,
        };

        const dwollaResponseOne = await callAPI(env, fmToken, {
          method: "POST",
          url: "/dwolla/v3.0/transfers",
          data: transferBody,
        });
        expect(dwollaResponseOne?.status).to.equal(201);

        const dwollaResponseTwo = await callAPI(env, fmToken, {
          method: "POST",
          url: "/dwolla/v3.0/transfers",
          data: transferBody,
        });
        expect(dwollaResponseTwo?.status).to.equal(201);
        expect(dwollaResponseOne?.data).to.equal(dwollaResponseTwo?.data);
      });

      it("Critical - An expense reimbursement status should never change after it has been Paid - Indirect", async () => {
        const expense = await createAndApproveExpense();
        await Dwolla.prepareTransfers(fmToken, orgID);

        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
        expect(transferResponse?.data.length).to.equal(1);
        const [transfer] = transferResponse?.data ?? [];
        expect(transfer).to.exist;

        await waitForWebhookEvent(
          DwollaWebhookEvent.customerTransferCreated,
          subscriptionId,
          orgID,
          transfer.ID,
        );

        const updateFundingSourceRequest = {
          id: spFundingSourceID,
          name: "R01",
        };
        await Dwolla.updateFundingSource(spToken, spFundingSourceID, updateFundingSourceRequest);

        const eventData = {
          eventTopic: DwollaWebhookEvent.customerTransferFailed,
          subscriptionId,
          orgID,
          transferID: transfer.ID,
        };
        const transferStatus = await waitForStatusChange(
          fmToken,
          eventData,
          DwollaTransferStatus.paymentError,
        );
        expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

        /**
         * Sometimes we get duplicate events from the dwolla sandbox after 1-2 seconds.
         * Because of this, the status is overwritten again, so a delay is needed here to avoid this.
         */
        await Utils.wait(5000);

        const updateTransferRequest = {
          status: DwollaTransferStatus.paidIndirect,
        };
        await Dwolla.updateTransferByID(fmToken, transfer.ID, updateTransferRequest);

        let response = await Expenses.getByID(fmToken, expense.ID);
        // @ts-expect-error TS2532
        const expenseBeforeUpdate = response.body;
        const paidIndirectBubble = expenseBeforeUpdate.bubbles.find(
          (bubble) => bubble.title === DwollaTransferStatus.paidIndirect,
        );
        expect(paidIndirectBubble).to.exist;

        await Expenses.archive(fmToken, expense.ID);
        await Expenses.unarchive(fmToken, expense.ID);

        response = await Expenses.getByID(fmToken, expense.ID);
        // @ts-expect-error TS2532
        const expenseAfterUpdate = response.body;

        const paidIndirectBubbleAfterUpdate = expenseAfterUpdate.bubbles.find(
          (bubble) => bubble.title === DwollaTransferStatus.paidIndirect,
        );
        expect(paidIndirectBubbleAfterUpdate).to.exist;

        expect(expenseBeforeUpdate.fields.reimbursement).to.deep.equal(
          expenseAfterUpdate.fields.reimbursement,
        );
      });

      it("Pending transfer will not get included in the batch when switching from direct -> indirect -> direct policy", async () => {
        const approvedExpense = await createAndApproveExpense();

        await Dwolla.prepareTransfers(fmToken, orgID);

        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, approvedExpense.ID);
        expect(transferResponse?.data.length).to.equal(1);
        const [transfer] = transferResponse?.data ?? [];
        expect(transfer).to.exist;

        await waitForWebhookEvent(
          DwollaWebhookEvent.customerTransferCreated,
          subscriptionId,
          orgID,
          transfer.ID,
        );

        let requestBody = {
          isDirectReimbursable: false,
        };
        await Organizations.updateDwollaCustomer(fmToken, orgID, requestBody);

        const eventData = {
          eventTopic: DwollaWebhookEvent.customerTransferFailed,
          subscriptionId,
          orgID,
          transferID: transfer.ID,
        };

        const transferStatus = await waitForStatusChange(
          fmToken,
          eventData,
          DwollaTransferStatus.paymentError,
        );
        expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

        requestBody = {
          isDirectReimbursable: true,
        };
        await Organizations.updateDwollaCustomer(fmToken, orgID, requestBody);

        const transferResponse2 = await Dwolla.getTransferByExpenseID(fmToken, approvedExpense.ID);
        expect(transferResponse2?.data.length).to.equal(1);
        expect(transferResponse2?.data[0].status).to.equal("Payment Error");

        const prepareTransfersResonse = await Dwolla.prepareTransfers(fmToken, orgID);
        expect(prepareTransfersResonse?.data.totalTransfers).to.equal(0);
      });

      describe("Transfer Retries", () => {
        let transferToRetry;
        it("Critical - Should create transfer to retry", async () => {
          const expense = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

          const initiateRetryResponse = await Dwolla.initiateRetryTransferByID(
            fmToken,
            transfer.ID,
          );

          transferToRetry = initiateRetryResponse?.data;
          expect(transferToRetry.retryOf.transferID).to.equal(transfer.ID);
          expect(transferToRetry.status).to.equal("Payment Requested");
          expect(transferToRetry.expenses).to.exist;
          expect(transferToRetry.expenses.length).to.equal(1);

          await Dwolla.finalizeRetryTransferByID(fmToken, transferToRetry.ID);
        });

        it("Critical - should fail to create retry transfer that already has been created", async () => {
          const response = await Dwolla.initiateRetryTransferByID(
            fmToken,
            transferToRetry.retryOf.transferID,
            400,
          );
          expect(response?.data.errorMessage).to.equal(
            "Invalid request. Transfer is not eligible for retry",
          );
        });

        it("Critical - should fail to create retry transfer from transfer with status not equal payment error", async () => {
          const expense = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;
          const response = await Dwolla.initiateRetryTransferByID(fmToken, transfer.ID, 400);
          expect(response?.data.errorMessage).to.equal(
            "Invalid request. Transfer is not eligible for retry",
          );
        });

        it("Critical - Should update expenses amount in transfer to retry", async () => {
          const expenseA = await createAndApproveExpense();
          const expenseB = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expenseA.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

          await Expenses.sendBackExpense(fmToken, expenseB.ID);
          const requestBody = { amount: 150 };
          await Expenses.updateV2(spToken, expenseB.ID, expenseB.ID, requestBody);
          await Expenses.submit(spToken, expenseB.ID);
          await Expenses.approve(fmToken, expenseB.ID);

          const initiateRetryResponse = await Dwolla.initiateRetryTransferByID(
            fmToken,
            transfer.ID,
          );

          transferToRetry = initiateRetryResponse?.data;
          expect(transferToRetry.retryOf.transferID).to.equal(transfer.ID);
          expect(transferToRetry.status).to.equal("Payment Requested");
          expect(transferToRetry.expenses).to.exist;
          expect(transferToRetry.expenses.length).to.equal(2);

          const untouchedExpense = transferToRetry.expenses.find(
            (expense) => expense.ID === expenseA.ID,
          );
          expect(untouchedExpense).to.exist;
          expect(untouchedExpense.amount).to.equal(expenseA.amount);

          const updatedExpense = transferToRetry.expenses.find(
            (expense) => expense.ID === expenseB.ID,
          );
          expect(updatedExpense).to.exist;
          expect(updatedExpense.amount).to.equal(requestBody.amount);

          const expectedTotalAmount = requestBody.amount + expenseA.amount;
          expect(transferToRetry.totalAmount).to.equal(expectedTotalAmount);

          await Dwolla.finalizeRetryTransferByID(fmToken, transferToRetry.ID);
        });

        it("should fail to create retry transfer if direct reimbursable is equal false", async () => {
          const expense = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

          let requestBody = {
            isDirectReimbursable: false,
          };
          await Organizations.updateDwollaCustomer(fmToken, orgID, requestBody);

          const response = await Dwolla.initiateRetryTransferByID(fmToken, transferToRetry.ID, 400);
          expect(response?.data.errorMessage).to.equal(
            "Invalid request. Organization is not opted into direct payments.",
          );

          requestBody = {
            isDirectReimbursable: true,
          };
          await Organizations.updateDwollaCustomer(fmToken, orgID, requestBody);
        });

        it("Critical - Expenses that were sent back or denied should not be included in retry transfer", async () => {
          const expenseA = await createAndApproveExpense();
          const expenseB = await createAndApproveExpense();
          const expenseC = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expenseA.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

          await Expenses.sendBackExpense(fmToken, expenseB.ID);
          await Expenses.reject(fmToken, expenseC.ID);

          const initiateRetryResponse = await Dwolla.initiateRetryTransferByID(
            fmToken,
            transfer.ID,
          );

          const newTransfer = initiateRetryResponse?.data;
          expect(newTransfer.retryOf.transferID).to.equal(transfer.ID);
          expect(newTransfer.status).to.equal("Payment Requested");
          expect(newTransfer.expenses).to.exist;
          expect(newTransfer.expenses.length).to.equal(1);
          expect(newTransfer.expenses[0].amount).to.equal(expenseA.amount);
          expect(newTransfer.totalAmount).to.equal(expenseA.amount);

          const expenseWhichWasSentBack = newTransfer.expenses.find(
            (expense) => expense.ID === expenseB.ID,
          );
          expect(expenseWhichWasSentBack).to.not.exist;

          const expenseWhichWasDenied = newTransfer.expenses.find(
            (expense) => expense.ID === expenseC.ID,
          );
          expect(expenseWhichWasDenied).to.not.exist;
        });
      });

      it("Transfer shall not return duplicate expenseID's after adding payment error", async () => {
        await createAndApproveExpense();
        const expense = await createAndApproveExpense();
        await Dwolla.prepareTransfers(fmToken, orgID);

        const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
        expect(transferResponse?.data.length).to.equal(1);
        const [transfer] = transferResponse?.data ?? [];
        expect(transfer).to.exist;

        await waitForWebhookEvent(
          DwollaWebhookEvent.customerTransferCreated,
          subscriptionId,
          orgID,
          transfer.ID,
        );

        const eventData = {
          eventTopic: DwollaWebhookEvent.customerTransferFailed,
          subscriptionId,
          orgID,
          transferID: transfer.ID,
        };
        const transferStatus = await waitForStatusChange(
          fmToken,
          eventData,
          DwollaTransferStatus.paymentError,
        );
        expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);

        const response = await Dwolla.prepareTransferForPayment(fmToken, transfer.ID);

        const transferWithPayment = response?.data;
        expect(transferWithPayment).to.exist;
        expect(transferWithPayment.expenses).to.exist;
        const idsArray = [];
        // @ts-expect-error TS2345
        transferWithPayment.expenses.forEach((_expense) => idsArray.push(expense.ID));

        const isDuplicatesExist = new Set(idsArray).size !== idsArray.length;
        expect(isDuplicatesExist).to.equal(false);
      });

      describe("Bank Account Verification", () => {
        it("Critical - Should not initiate a transfer if the recipient does not have a bank account", async () => {
          const expense = await createAndApproveExpense();

          await Dwolla.deleteFundingSource(spToken, spFundingSourceID);
          await waitForWebhookEvent(
            DwollaWebhookEvent.customerFundingSourceRemoved,
            subscriptionId,
            orgID,
            spFundingSourceID,
          );

          const spFundingSource = await Dwolla.getFundingSource(spToken, spFundingSourceID);
          expect(spFundingSource?.data.removed).to.equal(true);

          const prepareTransfersResponse = await Dwolla.prepareTransfers(fmToken, orgID);
          expect(prepareTransfersResponse?.data.totalTransfers).to.equal(1);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);
        });

        it("Should fail a transfer if the recipient deleted a bank account after transfer has been created", async () => {
          const fundingSourceResponse = await Dwolla.addFundingSource(spToken, spCustomerID);
          spFundingSourceID = fundingSourceResponse?.data;
          await Dwolla.initiateMicroDeposit(spToken, spFundingSourceID);
          await Dwolla.verifyMicroDeposit(spToken, spFundingSourceID);

          const expense = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          const updateResponse = await Dwolla.deleteFundingSource(spToken, spFundingSourceID);
          await waitForWebhookEvent(
            DwollaWebhookEvent.customerFundingSourceRemoved,
            subscriptionId,
            orgID,
            updateResponse?.data.id,
          );

          const spFundingSource = await Dwolla.getFundingSource(spToken, spFundingSourceID);
          expect(spFundingSource?.data.removed).to.equal(true);

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferCancelled,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentCancelled,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentCancelled);
        });

        it("Should not initiate a transfer if the recipient's bank account is not verified", async () => {
          const expense = await createAndApproveExpense();

          await Dwolla.deleteFundingSource(fmToken, spFundingSourceID);
          await waitForWebhookEvent(
            DwollaWebhookEvent.customerFundingSourceRemoved,
            subscriptionId,
            orgID,
            spFundingSourceID,
          );

          const fundingSourceResponse = await Dwolla.addFundingSource(spToken, spCustomerID);
          expect(fundingSourceResponse?.data).to.be.a("string");
          spFundingSourceID = fundingSourceResponse?.data;
          await Dwolla.initiateMicroDeposit(spToken, spFundingSourceID);

          const prepareTransfersResponse = await Dwolla.prepareTransfers(fmToken, orgID);
          expect(prepareTransfersResponse?.data.totalTransfers).to.equal(1);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferFailed,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paymentError,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paymentError);
        });

        it("Should initiate a transfer if the recipient has a verified bank account", async () => {
          await Dwolla.deleteFundingSource(fmToken, spFundingSourceID);
          await waitForWebhookEvent(
            DwollaWebhookEvent.customerFundingSourceRemoved,
            subscriptionId,
            orgID,
            spFundingSourceID,
          );

          const fundingSourceResponse = await Dwolla.addFundingSource(spToken, spCustomerID);
          expect(fundingSourceResponse?.data).to.be.a("string");
          spFundingSourceID = fundingSourceResponse?.data;
          await waitForWebhookEvent(
            DwollaWebhookEvent.customerFundingSourceAdded,
            subscriptionId,
            orgID,
            spFundingSourceID,
          );
          await Dwolla.initiateMicroDeposit(spToken, spFundingSourceID);
          await Dwolla.verifyMicroDeposit(spToken, spFundingSourceID);

          const expense = await createAndApproveExpense();

          await Dwolla.prepareTransfers(fmToken, orgID);

          const transferResponse = await Dwolla.getTransferByExpenseID(fmToken, expense.ID);
          expect(transferResponse?.data.length).to.equal(1);
          const [transfer] = transferResponse?.data ?? [];
          expect(transfer).to.exist;

          await waitForWebhookEvent(
            DwollaWebhookEvent.customerTransferCreated,
            subscriptionId,
            orgID,
            transfer.ID,
          );

          const eventData = {
            eventTopic: DwollaWebhookEvent.customerTransferCompleted,
            subscriptionId,
            orgID,
            transferID: transfer.ID,
          };
          const transferStatus = await waitForStatusChange(
            fmToken,
            eventData,
            DwollaTransferStatus.paidDirect,
          );
          expect(transferStatus).to.equal(DwollaTransferStatus.paidDirect);
        });
      });
    });
  },
);
