import { expect } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { Utils } from "@core/common";
import { callAPI, testLog } from "@core/test-utils";

const env = process.env.TSID_ENVIRONMENT || "dev";

// TODO: Move requests below to cid-test-utils
export class Expenses {
  static async create(token, body, expectedStatusCode = 200) {
    testLog("Creating expense...");
    const request = { method: "POST", url: "/expenses/v3.0", data: body };
    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.exist;
    return response;
  }

  // eslint-disable-next-line max-params
  static async updateV2(
    token: string,
    expenseID: string,
    splitID,
    requestBody,
    expectedStatusCode = 200,
  ) {
    testLog(`Updating expense ${expenseID}...`);
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/splits/${splitID}`,
      data: requestBody,
    };

    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async getByID(
    token: string,
    expenseID: string,
    expectedStatusCode = 200,
  ): Promise<IExpense> {
    testLog(`Get expense ${expenseID}...`);
    const request = { method: "GET", url: `/expenses/v3.0/${expenseID}` };
    const response = await callAPI(env, token, request);
    expect(response?.status).to.exist;
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) {
      expect(response?.data.ID).to.equal(expenseID);
      expect(response?.data.userID).to.exist;
      expect(response?.data.userFullName).to.exist;
    }
    return response?.data;
  }

  static async getExpenseTypes(token, expectedStatusCode = 200) {
    const request = {
      method: "GET",
      url: "/expenses/v3.0/expensetypes",
    };
    testLog("Get expense types...");
    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data).to.be.a("array");
    return response;
  }

  // eslint-disable-next-line max-params
  static async updateStatus(token: string, expenseID: string, status, expectedStatusCode = 200) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/status`,
      data: {
        status,
      },
    };
    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async approve(token: string, expenseID: string, expectedStatusCode?: number) {
    testLog(`Approving expense ${expenseID}...`);
    return await Expenses.updateStatus(token, expenseID, "approved", expectedStatusCode);
  }

  static async submit(token: string, expenseID: string, expectedStatusCode?: number) {
    testLog(`Submitting expense ${expenseID}...`);
    return await Expenses.updateStatus(token, expenseID, "submitted", expectedStatusCode);
  }

  static async reject(token: string, expenseID: string, expectedStatusCode?: number) {
    testLog(`Rejecting expense ${expenseID}...`);
    return await Expenses.updateStatus(token, expenseID, "rejected", expectedStatusCode);
  }

  static async archive(token: string, expenseID: string, expectedStatusCode?: number) {
    testLog(`Archiving expense ${expenseID}...`);
    return await Expenses.updateStatus(token, expenseID, "readyToPost", expectedStatusCode);
  }

  static async unarchive(token: string, expenseID: string, expectedStatusCode = 204) {
    testLog(`Unarchiving expense ${expenseID}...`);

    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/unarchive`,
    };

    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);

    return response;
  }

  static async sendBackExpense(token, expenseID, expectedStatusCode = 204) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/sendback`,
      data: {
        comment: "Sendback integration test",
      },
    };
    testLog(`Send back expense ${expenseID}...`);
    const response = await callAPI(env, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}

export class Policies {
  // eslint-disable-next-line max-params
  static async addScheduledPaymentDateTime(
    token,
    orgID,
    expense,
    scheduledPaymentDateTime = null,
    expectedStatusCode = 204,
  ) {
    // Override approvedDateTime to set scheduledPaymentDateTime
    const approvedDateTime = scheduledPaymentDateTime
      ? { approvedDateTime: scheduledPaymentDateTime }
      : {};
    const data = {
      ...expense,
      orgID,
      ...approvedDateTime,
    };
    delete data.fields?.reimbursement?.scheduledPaymentDateTime;
    const evalRequest = {
      method: "PUT",
      url: "/policies/v3.0/expense/workflow/execution",
      data,
    };
    testLog("Updating scheduledPaymentDateTime...");
    const response = await callAPI(env, token, evalRequest);
    expect(response?.status).to.equal(expectedStatusCode);
    /*
			For some reason, sometimes the expense does not have time to update
			before the transaction is created, so a delay is needed here
		*/
    await Utils.wait(5000);
    return response;
  }
}

export class Dwolla {
  static async deleteTransfers(token, expectedStatusCode = 204) {
    testLog("Delete transfers...");
    const response = await callAPI(env, token, {
      method: "DELETE",
      url: "/dwolla/v3.0/transfers",
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async prepareTransfers(token, orgID, expectedStatusCode = 200) {
    testLog("Prepare transfers...");
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/transfers/prepare/${orgID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async transferFunds(token, transfer, expectedStatusCode = 200) {
    testLog("Transfer funds...");
    const response = await callAPI(env, token, {
      method: "POST",
      url: "/dwolla/v3.0/transfers",
      data: transfer,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async updateTransferByID(token, transferID, data, expectedStatusCode = 200) {
    testLog(`Update transfer by ID ${transferID}...`);
    const response = await callAPI(env, token, {
      method: "PUT",
      url: `/dwolla/v3.0/transfer/${transferID}`,
      data,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async getTransferByExpenseID(token, expenseID, expectedStatusCode = 200) {
    testLog(`Get transfer by expense ID ${expenseID}...`);
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/transfer/expense/${expenseID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async prepareTransferForPayment(token, transferID, expectedStatusCode = 200) {
    testLog(`Post payment in transfer by transfer ID ${transferID}...`);
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/transfer/payment/${transferID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async getTransferByID(token, transferID, expectedStatusCode = 200) {
    testLog(`Get transfer by ID ${transferID}...`);
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/transfer/${transferID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async getTransfers(token, expectedStatusCode = 200) {
    testLog("Get transfers...");
    const response = await callAPI(env, token, {
      method: "GET",
      url: "/dwolla/v3.0/transfers",
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async deleteFundingSource(token, fundingSourceId, expectedStatusCode = 200) {
    testLog("Delete funding source...");
    const response = await callAPI(env, token, {
      method: "DELETE",
      url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async addFundingSource(
    token,
    customerId,
    name = "Integration Test Account",
    expectedStatusCode = 201,
  ) {
    testLog("Add funding source...");
    const accountNumber: string = (
      "00000000000" + (Date.now() - new Date("2022-01-01").getTime()).toString()
    ).slice(-12);
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/customers/${customerId}/funding-sources`,
      data: {
        routingNumber: "222222226",
        accountNumber,
        bankAccountType: "checking",
        name,
      },
    });
    expect(response?.status, "failed to add funding source").to.equal(expectedStatusCode);
    return response;
  }

  static async getFundingSource(token, fundingSourceId, expectedStatusCode = 200) {
    testLog("Getting funding source...");
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async getFundingSources(token: string, customerId: string, expectedStatusCode = 200) {
    testLog("Getting funding source...");
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/customers/${customerId}/funding-sources`,
    });

    expect(response?.status, "failed to get funding sources").to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async updateFundingSource(token, fundingSourceId, data, expectedStatusCode = 200) {
    testLog("Update funding source...");
    const response = await callAPI(env, token, {
      method: "PUT",
      url: `/dwolla/v3.0/funding-sources/${fundingSourceId}`,
      data,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async initiateMicroDeposit(token, fundingSourceId, expectedStatusCode = 201) {
    testLog("Initiate micro-deposit...");
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/funding-sources/${fundingSourceId}/micro-deposits`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async verifyMicroDeposit(token, fundingSourceId, expectedStatusCode = 200) {
    testLog("Verify micro-deposit...");
    const response = await callAPI(env, token, {
      method: "PUT",
      url: `/dwolla/v3.0/funding-sources/${fundingSourceId}/micro-deposits`,
      data: {
        amount1: "0.04",
        amount2: "0.07",
      },
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async webhook(token, orgID, data, expectedStatusCode = 204) {
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/webhooks?orgid=${orgID}`,
      data,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async getWebhookEvents(token, orgID, subscriptionId, expectedStatusCode = 200) {
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/webhook-subscriptions/${subscriptionId}/webhooks?orgid=${orgID}`,
    });
    expect(response?.status, "failed to get webhook events").to.equal(expectedStatusCode);
    return response;
  }

  static async getWebhookSubscription(token, orgID, expectedStatusCode) {
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/dwolla/v3.0/webhook-subscriptions?orgid=${orgID}`,
    });
    expect(response?.status, "failed to get webhook subscription").to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async deleteWebhookSubscription(token, orgID, subscriptionId, expectedStatusCode) {
    const response = await callAPI(env, token, {
      method: "DELETE",
      url: `/dwolla/v3.0/webhook-subscriptions/${subscriptionId}?orgid=${orgID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async processTransfers(token, expectedStatusCode = 200) {
    testLog("Processing transfers...");
    const response = await callAPI(env, token, {
      method: "POST",
      url: "/dwolla/v3.0/transfers/process",
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async initiateRetryTransferByID(token, transferID, expectedStatusCode = 200) {
    testLog(`Initiate retry transfer ${transferID}...`);
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/transfer/initiate-retry/${transferID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async finalizeRetryTransferByID(token, transferID, expectedStatusCode = 204) {
    testLog(`Finalize retry transfer ${transferID}...`);
    const response = await callAPI(env, token, {
      method: "POST",
      url: `/dwolla/v3.0/transfer/finalize-retry/${transferID}`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}

export class Organizations {
  static async getOrgDwollaCustomerInfo(token, orgID, expectedStatusCode = 200) {
    testLog("Get OrgDwollaCustomerInfo...");
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/organizations/v3.0/${orgID}/dwolla`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  // eslint-disable-next-line max-params
  static async updateDwollaCustomer(token, orgID, data, expectedStatusCode = 204) {
    testLog("Update DwollaCustomer...");
    const response = await callAPI(env, token, {
      method: "PATCH",
      url: `/organizations/v3.0/${orgID}/dwolla`,
      data,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}

export class Users {
  static async getUserDwollaCustomerInfo(token, userID, expectedStatusCode = 200) {
    testLog("Get UserDwollaCustomerInfo...");
    const response = await callAPI(env, token, {
      method: "GET",
      url: `/users/v3.0/${userID}/dwolla`,
    });
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}
