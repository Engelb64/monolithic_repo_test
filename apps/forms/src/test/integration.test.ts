import { beforeAll, describe, expect, it } from "vitest";

import * as Test from "@core/test-utils";
import { Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "forms-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

let spToken: string;

describe("Forms And Fields", { sequential: true, timeout: 100_000, retry: 2 }, () => {
  beforeAll(async () => {
    expect(environment).to.equal("stage");
    Test.log(`Test environment is ${environment}.`);

    spToken = await getAuthToken(ctx, TestCredentials.ios.SP);
  }, 100_000);

  describe("Expense Types", () => {
    it("spender should be able to get the full list of all expense types", async () => {
      const response = await ExpenseTypes.getAll(spToken, 200);
      Expect.arrayResponse({
        statusCode: response?.status,
        body: response?.data,
      } as Test.IHTTPResponse);
    });

    it("system should return 404 when a user requests an expense type that can't be found", async () => {
      await ExpenseTypes.getByID(spToken, "invalidExpenseTypeID", 404);
    });

    it.skip("system should return the requested expense type", async () => {
      //Get the full list of expense types, get the ID of the first, and call the API.
      let response = await ExpenseTypes.getAll(spToken, 200);
      Expect.arrayResponse<{ ID: string }>({
        statusCode: response?.status,
        body: response?.data,
      } as Test.IHTTPResponse);
      const expenseTypeID = response?.data[0].ID;

      response = await ExpenseTypes.getByID(spToken, expenseTypeID, 200);
      Expect.exists(response?.data.ID);
      expect(response?.data.ID).to.equal(expenseTypeID);
    });
  });
});

class ExpenseTypes {
  static allExpenseTypes = [];

  static async getAll(token, expectedStatusCode) {
    const response = await Test.callAPI(environment, token, {
      method: "GET",
      url: "/expenses/v3.0/expensetypes?size=500",
    });
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) ExpenseTypes.allExpenseTypes = response.data;
    return response;
  }

  static async getByID(token, expenseTypeID, expectedStatusCode) {
    const request = { method: "GET", url: `/expenses/v3.0/expensetypes/${expenseTypeID}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}
