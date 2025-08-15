import { S3 } from "aws-sdk";
import type { AxiosResponse } from "axios";
import _ from "lodash";
import moment from "moment";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { BookingType, type IExpense } from "@core/center-sdk";
import {
  RoleCode,
  Services,
  Time,
  Utils,
  type IContext,
  type IPaginatedResponse,
  type IUserExternal,
} from "@core/common";
import { DynamoDBClient, getDBClient } from "@core/dynamodb";
import { Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";
import * as Test from "@core/test-utils";

import type { IExpenseForm } from "../ExpenseForm";
import type { SpendData } from "../PivotTypes";
import defaultPolicy from "../policies/default.json";
import hotelPolicy from "../policies/hotel.json";
import mealsPolicy from "../policies/meals.json";
import personalPolicy from "../policies/personal.json";
import OpenAPI from "../swagger.json";
import type { IPurposesResponse, IStatusCodeResponse } from "../Types";

const EXPENSE_TYPES_TABLE = "ExpenseTypes";

const ctx = Mocks.getMockContext({
  service: "expenses-integration-tests",
  useLogger: true,
  params: {
    S3,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    OpenAPI,
    IsIntegrationTest: true,
    dbClient: new DynamoDBClient(),
  },
  // Note: this really should be running against stage but that currently results in 403 during beforeAll()
  overrideEnv: "stage",
});
vi.stubEnv("TSID_ENVIRONMENT", ctx.env);
const environment: string = ctx.env;

let fmToken: string;
let spToken: string;
let spTravelToken: string;
const createdExpenseIDs: Record<string, Set<string>> = {};

const ExpenseForm = {
  expectField: (form, name, required?) => {
    const match = _.find(form.fields, (field) => {
      return field.property === name;
    });
    expect(match).to.exist;
    if (required) expect(match.required).to.equal(required);
  },

  get: async (expenseTypeName, amountInPennies, expectedStatusCode) => {
    const expenseType = ExpenseTypes.find(expenseTypeName);
    const request = {
      method: "GET",
      url: `/expenses/v3.0/policies/forms?expensetypeid=${expenseType.ID}`,
    };
    if (amountInPennies) request.url += `&amount=${amountInPennies}`;
    const response = await Test.callAPI(environment, spToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200)
      Expect.paginatedResponse({ statusCode: response.status, body: response.data });
    return response;
  },
};

class Expenses {
  static async create(
    token,
    body: Partial<IExpense>,
    expectedStatusCode: number,
  ): Promise<AxiosResponse<IExpense>> {
    const request = { method: "POST", url: "/expenses/v3.0", data: body };
    const response = await Test.callAPI<IExpense>(environment, token, request);
    Expect.exists(response?.status);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) {
      Expect.exists(response?.data?.ID);
      Expect.exists(response?.data?.orgID);
      if (!createdExpenseIDs[response.data.orgID]) {
        createdExpenseIDs[response.data.orgID] = new Set<string>();
      }
      createdExpenseIDs[response.data.orgID]?.add(response.data.ID);
    }
    return response;
  }

  static async getByID(token, expenseID, expectedStatusCode) {
    const request = { method: "GET", url: `/expenses/v3.0/${expenseID}` };
    const response = await Test.callAPI<IExpense>(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    Expect.exists(response?.status);
    if (response.status === 200) {
      Expect.exists(response?.data?.ID);
      expect(response.data.ID).to.equal(expenseID);
      expect(response.data.userID).to.exist;
      expect(response.data.userFullName).to.exist;
    }
    return response;
  }

  static async getMine(token) {
    const expenses: IExpense[] = [];

    const limit = 100;
    let offset: string | null = null;

    let currentPage = 0;

    for (;;) {
      currentPage++;

      const request = { method: "GET", url: `/expenses/v3.0/me?limit=${limit}` };
      if (offset) request.url += `&offset=${offset}`;

      const response = await Test.callAPI(environment, token, request);
      expect(response?.status).to.equal(200);

      Expect.paginatedResponse({ statusCode: response.status, body: response.data });

      //Copy the items to the results array.

      response?.data.items.forEach((item: IExpense) => expenses.push(item));

      //If we've reached the last page then we're done.
      if (currentPage === response?.data.pagination.pages) {
        break;
      }
      ({ offset } = response.data.pagination);
    }

    return expenses;
  }

  // eslint-disable-next-line max-params
  static async executePolicyRules(queryOrgID: string, token, expenseID, expectedStatusCode) {
    const request = {
      method: "POST",
      url: `/expenses/v3.0/${expenseID}/policyrun?orgid=${queryOrgID}`,
    };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);

    return response;
  }

  static async cleanUp(requestCtx: IContext, cleanupOrgID: string, expenseIDs?: string[]) {
    Test.log("Cleanup expenses...");
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "DELETE",
      "/v3.0/cleanUp/{orgID}/private",
      requestCtx,
    );
    request.timeout = 25000;
    request.pathParams = { orgID: cleanupOrgID };
    request.queryParams = { note: "expenses integration tests" };
    if (expenseIDs) {
      request.queryParams.expenseIDs = expenseIDs.join(",");
    }
    await request.send();
  }
}

function policyExists(policies, policyName) {
  return policies.find((policy) => policy.name === policyName);
}

class ExpenseTypes {
  static allExpenseTypes = [];

  // eslint-disable-next-line max-params
  static async create(
    token,
    parentExpenseTypeID,
    name,
    generalLedgerAccountCodeID,
    expectedStatusCode,
  ) {
    const request = {
      method: "POST",
      url: `/expenses/v3.0/expensetypes/${parentExpenseTypeID}`,
      data: { name },
    };

    if (generalLedgerAccountCodeID) _.set(request, "body.glCodeID", generalLedgerAccountCodeID);

    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async delete(token, expenseTypeID, expectedStatusCode) {
    const request = { method: "DELETE", url: `/expenses/v3.0/expensetypes/${expenseTypeID}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static find(name) {
    return _.find(ExpenseTypes.allExpenseTypes, (expenseType: any) => {
      return expenseType.name === name;
    });
  }

  static async getAll(token, expectedStatusCode) {
    const response = await Test.callAPI(environment, token, {
      method: "GET",
      url: "/expenses/v3.0/expensetypes?size=500",
    });
    expect(response?.status).to.equal(expectedStatusCode);
    if (response.status === 200) ExpenseTypes.allExpenseTypes = response.data;
    return response;
  }

  static async getByID(token, expenseTypeID, expectedStatusCode) {
    const request = { method: "GET", url: `/expenses/v3.0/expensetypes/${expenseTypeID}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}

const CostCenters = {
  create: async function (name, expectedStatusCode) {
    const request = {
      method: "POST",
      url: "/costcenters/v3.0",
      data: { name },
    };

    //Create the policy.
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.exist;
    return response;
  },

  getAll: async function (expectedStatusCode) {
    const request = { method: "GET", url: "/costcenters/v3.0" };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },
};

const Policies = {
  create: async function (policy, expectedStatusCode) {
    const request: any = {
      method: "POST",
      url: "/expenses/v3.0/policies",
      data: policy,
    };

    //Create the policy.
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.exist;
    return response;
  },

  delete: async function (policyID, expectedStatusCode) {
    const request = { method: "DELETE", url: `/expenses/v3.0/policies/${policyID}` };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },

  getAll: async function (expectedStatusCode?) {
    const request = { method: "GET", url: "/expenses/v3.0/policies" };
    const response = await Test.callAPI(environment, fmToken, request);
    if (expectedStatusCode) {
      expect(response?.status).to.equal(expectedStatusCode);
    }
    return response;
  },

  getByID: async function (policyID, expectedStatusCode) {
    const request = { method: "GET", url: `/expenses/v3.0/policies/${policyID}` };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.equal(policyID);
    return response;
  },

  update: async function (policyID, policy, expectedStatusCode) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/policies/${policyID}`,
      data: policy,
    };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },
};

const PolicyMappings = {
  create: async function (mapping, expectedStatusCode) {
    const request: any = {
      method: "POST",
      url: "/expenses/v3.0/policies/mappings",
      data: mapping,
    };

    //Create the policy.
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.exist;
    return response;
  },

  delete: async function (mappingID, expectedStatusCode) {
    const request = { method: "DELETE", url: `/expenses/v3.0/policies/mappings/${mappingID}` };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },

  getAll: async function (expectedStatusCode) {
    const request = { method: "GET", url: "/expenses/v3.0/policies/mappings" };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },

  getByID: async function (mappingID, expectedStatusCode) {
    const request = { method: "GET", url: `/expenses/v3.0/policies/mappings/${mappingID}` };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) expect(response.data.ID).to.equal(mappingID);
    return response;
  },
};

const Booking = {
  create: async function (expenseID, token, expectedStatusCode) {
    const request: any = {
      method: "POST",
      url: `/expenses/v3.0/${expenseID}/booking`,
    };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },
  // eslint-disable-next-line max-params
  update: async function (expenseID, token, body, expectedStatusCode) {
    const request: any = {
      method: "PATCH",
      url: `/expenses/v3.0/${expenseID}/booking`,
      body,
    };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  },
};

describe("Expense Integration Tests", { sequential: true, timeout: 300_000, retry: 2 }, () => {
  let fmUser: IUserExternal;

  beforeAll(
    async () => {
      expect(environment).to.equal("stage");
      Test.log(`Test environment is ${environment}.`);

      Test.log("Authenticating spender...");
      spToken = await getAuthToken(ctx, TestCredentials.ios.SP);

      //Get User info
      Test.log("Validating spender user info...");
      const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spToken);
      expect(spInfo?.roles).to.deep.equal([RoleCode.SP]);

      Test.log("Authenticating FM...");
      fmToken = await getAuthToken(ctx, TestCredentials.ios.FM);
      fmUser = await Test.Users.getMe(ctx.env, "v3.0", fmToken);

      spTravelToken = await getAuthToken(ctx, TestCredentials.travel.TM);

      console.log("clean up our db contribution");
      // cleaning up org specific expense types
      await getDBClient(ctx).write({
        tableName: EXPENSE_TYPES_TABLE,
        keyToDelete: { orgID: fmUser.orgID },
      });

      ctx.user = fmUser;
    },
    // This can take a long time to run if there is a lambda cold start
    90_000,
  );

  afterAll(async () => {
    for (const [cleanupOrgID, orgExpenseIDs] of Object.entries(createdExpenseIDs)) {
      const expenseIDs: string[] = [...orgExpenseIDs];
      console.log(`cleanup expenses for orgID ${cleanupOrgID}:`, expenseIDs);
      await Expenses.cleanUp(ctx, cleanupOrgID, expenseIDs);
      orgExpenseIDs.clear();
    }
  }, 30_000);

  describe("Configuration", () => {
    // DEPRECATED: This describe is testing functionality (Expense type administration) that was moved to forms service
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
        expect(response?.data.ID).to.equal(expenseTypeID);
      });
    });

    describe("Policies", () => {
      it("integration test should load out-of-the-box IRS-compliant policies", async () => {
        const response = await Policies.getAll();
        const policies = response.data || [];

        if (!policyExists(policies, "Default Expense Policy")) {
          await Policies.create(defaultPolicy, 200);
        }

        if (!policyExists(policies, "Default Hotel Policy")) {
          await Policies.create(hotelPolicy, 200);
        }

        if (!policyExists(policies, "Default Meals Policy")) {
          await Policies.create(mealsPolicy, 200);
        }

        if (!policyExists(policies, "Default Personal Expense Policy")) {
          await Policies.create(personalPolicy, 200);
        }
      });

      it("FM should be able to add, get, update, and delete an expense policy", async () => {
        let policy: any = {
          name: "Test Policy",
          form: {},
          rules: [],
        };
        let response = await Policies.create(policy, 200);
        const policyID = response.data.ID;

        //Make sure it gets returned in the list of policies.
        response = await Policies.getAll(200);
        const match = _.find(response.data, (p) => {
          return p.ID === policyID;
        });
        expect(match).to.exist;

        //Make sure it can be retried by it's ID.
        response = await Policies.getByID(policyID, 200);
        policy = response.data;
        expect(policy.name).to.equal("Test Policy");
        expect(policy.ID).to.equal(policyID);

        //Copy the policy, remove the IDs, and update the name.
        const updatedPolicy = _.cloneDeep(policy);
        updatedPolicy.name = "Updated Test Policy";
        delete updatedPolicy.ID;
        delete updatedPolicy.orgID;
        await Policies.update(policyID, updatedPolicy, 204);

        //Make sure the change took effect.
        response = await Policies.getByID(policyID, 200);
        expect(response.data.name).to.equal(updatedPolicy.name);

        await Policies.delete(policyID, 204);
      });

      it("Policy engine should return all forms when no query parameters pare passed", async () => {
        const request = { method: "GET", url: "/expenses/v3.0/policies/forms" };
        const response = await Test.callAPI(environment, spToken, request);
        Expect.paginatedResponse<IExpenseForm>({
          statusCode: response?.status,
          body: response?.data,
        } as Test.IHTTPResponse);

        response?.data.items.forEach((form) => {
          expect(form.fields).to.have.length.above(0);
        });
      });

      it.skip("Policy engine should return 400 if query includes expensetypeid but not amount", async () => {
        const expenseType = ExpenseTypes.find("Fuel");

        const request = {
          method: "GET",
          url: `/expenses/v3.0/policies/forms?expensetypeid=${expenseType.ID}`,
        };
        const response = await Test.callAPI(environment, spToken, request);
        Expect.httpInvalidRequest(response);
        expect(response.data.errorMessage).to.equal(
          "Invalid request. You must provide a value for amount if you specify provide expensetypeid.",
        );
      });

      it.skip("Policy engine should return the personal expense form when the expense is marked personal", async () => {
        //Upload the policy & map it.
        let response = await Policies.create(personalPolicy, 200);
        const { ID: policyID } = response.data;
        response = await PolicyMappings.create({ policyID, isPersonal: true }, 200);
        const { ID: mappingID } = response.data;

        //Test the lookup...
        const request = {
          method: "GET",
          url: "/expenses/v3.0/policies/forms?personal=true&amount=2500",
        };
        response = await Test.callAPI(environment, spToken, request);
        expect(response.status).to.equal(200);
        Expect.exists(response);
        const { items } = response.data;
        expect(items.length).to.equal(1);
        const [form] = items;
        expect(form.fields.length).to.equal(6);
        ExpenseForm.expectField(form, "costCenterID", true);

        //Cleanup.
        await PolicyMappings.delete(mappingID, 204);
        await Policies.delete(policyID, 204);
      });

      it.skip("Policy engine should return the form for the Dining & Meals expense type", async () => {
        //Upload the policy & map it.
        let response = await Policies.create(mealsPolicy, 200);
        const policyID = response.data.ID;
        const expenseType = ExpenseTypes.find("Dining & Meals");
        response = await PolicyMappings.create({ policyID, expenseTypeID: expenseType.ID }, 200);
        const mappingID = response.data.ID;

        response = await ExpenseForm.get("Dining & Meals", 5000, 200);
        const [form] = response.data.items;
        ExpenseForm.expectField(form, "notes", false);
        ExpenseForm.expectField(form, "purpose", true);
        ExpenseForm.expectField(form, "receipt", true);

        //Cleanup.
        await PolicyMappings.delete(mappingID, 204);
        await Policies.delete(policyID, 204);
      });

      it.skip("Policy engine should return the form defined on the default policy when no policy matches", async () => {
        const request = {
          method: "GET",
          url: "/expenses/v3.0/policies/forms?expensetypeid=3&amount=1000",
        };

        const response = await Test.callAPI(environment, spToken, request);
        Expect.paginatedResponse({
          statusCode: response?.status,
          body: response?.data,
        } as Test.IHTTPResponse);
        expect(response?.data.items.length).to.equal(1);

        const [form] = response?.data.items ?? [];
        ExpenseForm.expectField(form, "notes", false);
        ExpenseForm.expectField(form, "purpose", true);
        ExpenseForm.expectField(form, "receipt", false);
      });

      it.skip("Form for default system policy should require receipts for expenses over $75", async () => {
        let amountInPennies = 5000;
        let request = {
          method: "GET",
          url: `/expenses/v3.0/policies/forms?expensetypeid=3&amount=${amountInPennies}`,
        };
        let response = await Test.callAPI(environment, spToken, request);

        let [form] = response.data.items;
        ExpenseForm.expectField(form, "receipt", false);

        amountInPennies = 7501;
        request = {
          method: "GET",
          url: `/expenses/v3.0/policies/forms?expensetypeid=3&amount=${amountInPennies}`,
        };
        response = await Test.callAPI(environment, spToken, request);

        [form] = response.data.items;
        ExpenseForm.expectField(form, "receipt", true);
      });

      it.skip("Policy engine should flag an expense with amount greater than $50", async () => {
        let policyID = "";
        let mappingID = "";

        const flagID = await getValidFlagID();

        try {
          const policy: any = {
            name: "Test Policy",
            form: { fields: [] },
            rules: [
              {
                description: "Flag Expense",
                if: "all",
                conditions: [{ operator: "gte", property: "amount", value: 5000 }],
                actions: [
                  {
                    operator: "flagExpense",
                    flag: {
                      ID: flagID,
                      title: "integrationTestFlag",
                      description: "Integration test is flagging this expense.",
                      type: "amountExceedsPolicy",
                      group: { name: "Policy Violation", type: "policyViolation" },
                    },
                    text: "Flag expense",
                  },
                ],
              },
              {
                description: "Unflag Expense",
                if: "all",
                conditions: [{ operator: "lt", property: "amount", value: 5000 }],
                actions: [
                  {
                    operator: "unFlagExpense",
                    flag: { ID: flagID },
                    text: "Unflag expense",
                  },
                ],
              },
            ],
          };
          let response = await Policies.create(policy, 200);
          policyID = response.data.ID;

          //Make sure it gets returned in the list of policies.
          response = await Policies.getAll(200);
          const match = _.find(response.data, (p) => {
            return p.ID === policyID;
          });
          expect(match).to.exist;

          //Find the "Bus" expense type.
          const transportation = ExpenseTypes.find("Internet Services");
          expect(transportation).to.exist;

          // Create policy mapping
          response = await PolicyMappings.create(
            {
              policyID,
              expenseTypeID: transportation.ID,
            },
            200,
          );
          mappingID = response.data.ID;

          const request = {
            amount: 7900,
            dateTime: Time.now(),
            expenseTypeID: transportation.ID,
            isPersonal: false,
            isOOP: true, // we can only change amount for OOP expenses
            merchantName: "Integration Test Merchant",
          };

          //Create the expense...
          response = await Expenses.create(spToken, request, 200);
          const expenseID = response.data.ID;

          //Make sure spender can get it by ID.
          response = await getExpenseWithRetry(
            spToken,
            expenseID,
            (expense) => expense?.flags && expense.flags.length === 1,
          );
          const expense = response.data;
          expect(expense.merchant.name).to.equal("Integration Test Merchant");
          expect(expense.flags.length).to.equal(1);

          const fields = {
            forex: {
              originatingCurrency: {
                amountRaw: 4000,
              },
            },
          };

          // Update an expense to trigger unFlagExpense action
          if (expense) {
            // Update the expense amount
            const updateRequest = {
              method: "PUT",
              url: `/expenses/v3.0/${expense.ID}`,
              data: { fields },
            };

            response = await Test.callAPI(environment, fmToken, updateRequest);
            expect(response.status).to.equal(200);

            // verify amount change
            response = await getExpenseWithRetry(spToken, expense.ID, (e) => e?.amount == 4000);
            expect(response.status).to.equal(200);

            response = await getExpenseWithRetry(
              spToken,
              expense.ID,
              (e) => e?.flags?.length === 0,
            );
            expect(response.status).to.equal(200);
            const updatedExpense = response.data;
            expect(updatedExpense.flags.length).to.equal(0);
          }
        } finally {
          const clearPolicyMapping = async () => {
            // Delete policy mapping
            await PolicyMappings.delete(mappingID, 204);
          };

          const clearPolicy = async () => {
            // Delete policy
            await Policies.delete(policyID, 204);
          };

          await clearDataWithRetry(clearPolicyMapping);
          await clearDataWithRetry(clearPolicy);
        }
      });

      it.skip("Policy engine should run policy actions when the runpolicy endpoint is used", async () => {
        let newExpenseID: string;
        let transportationPolicyID: string;
        let transportationMappingID: string;

        const flagID = await getValidFlagID();

        try {
          const transportationPolicy: any = {
            name: "Transportation Policy",
            form: { fields: [] },
            rules: [
              {
                description: "Flag Expense",
                if: "all",
                conditions: [
                  { operator: "gte", property: "amount", value: 5000 },
                  { operator: "daysAfter", property: "dateTime", value: 10 },
                ],
                actions: [
                  {
                    operator: "flagExpense",
                    flag: {
                      ID: flagID,
                      title: "integrationTestFlag",
                      description: "Integration test is flagging this expense.",
                      type: "amountExceedsPolicy",
                      group: { name: "Policy Violation", type: "policyViolation" },
                    },
                    text: "Flag expense",
                  },
                ],
              },
              {
                description: "Flag that shouldn't trigger",
                if: "any",
                conditions: [{ operator: "daysAfter", property: "dateTime", value: 20 }],
                action: [
                  {
                    operator: "flagExpense",
                    flag: {
                      ID: flagID,
                      name: "unwantedIntegrationTestFlag",
                      description: "Integration test shouldn't be flagging this expense.",
                      group: { name: "Policy Violation", type: "policyViolation" },
                    },
                    text: "Don't flag this expense",
                  },
                ],
              },
            ],
          };

          let response = await Policies.create(transportationPolicy, 200);
          transportationPolicyID = response.data.ID;

          //Find the "Bus" expense type.
          const transportation = ExpenseTypes.find("Legal Expenses");
          expect(transportation).to.exist;

          // Create policy mapping
          response = await PolicyMappings.create(
            {
              policyID: transportationPolicyID,
              expenseTypeID: transportation.ID,
            },
            200,
          );
          transportationMappingID = response.data.ID;

          // Create a new expense with expenseType Bus
          const request = {
            amount: 7900,
            expenseTypeID: transportation.ID,
            dateTime: moment().utc().subtract(15, "days").format(),
            isPersonal: false,
            isOOP: true, // we can only change amount for OOP expenses
            merchantName: "Integration Test Merchant",
          };

          response = await Expenses.create(spToken, request, 200);
          newExpenseID = response.data.ID;

          response = await getExpenseWithRetry(spToken, newExpenseID, (expense) => expense);

          await Expenses.executePolicyRules(fmUser.orgID, fmToken, newExpenseID, 204);

          // response = await Expenses.getByID(spToken, newExpenseID, 200)
          response = await getExpenseWithRetry(
            spToken,
            newExpenseID,
            (expense) => expense?.flags && expense.flags.length === 1,
          );

          expect(response.data.flags, "flags").to.be.an("array");
          expect(response.data.flags.length, "flags.length").to.equal(1);
          expect(response.data.flags[0].ID, "flags[0].ID").to.equal(flagID);
        } finally {
          const clearPolicyMapping = async () => {
            // Delete policy mapping
            await PolicyMappings.delete(transportationMappingID, 204);
          };

          const clearPolicy = async () => {
            // Delete policy
            await Policies.delete(transportationPolicyID, 204);
          };

          await clearDataWithRetry(clearPolicyMapping);
          await clearDataWithRetry(clearPolicy);
        }
      });

      // Product requirements are unclear about this, need to clarify
      // current behavior is still to remove flags (perhaps was changed back and force)
      it.skip("Policy engine should not(or should?) clear old flags when policyID on expense changes", async () => {
        let transportationPolicyID = "";
        let transportationMappingID = "";
        let entertainmentPolicyID = "";
        let entertainmentMappingID = "";

        const flagID = await getValidFlagID();

        try {
          const transportationPolicy: any = {
            name: "Transportation Policy",
            form: { fields: [] },
            rules: [
              {
                description: "Flag Expense",
                if: "all",
                conditions: [{ operator: "gte", property: "amount", value: 5000 }],
                actions: [
                  {
                    operator: "flagExpense",
                    flag: {
                      ID: flagID,
                      title: "integrationTestFlag",
                      description: "Integration test is flagging this expense.",
                      type: "amountExceedsPolicy",
                      group: { name: "Policy Violation", type: "policyViolation" },
                    },
                    text: "Flag expense",
                  },
                ],
              },
              {
                description: "Unflag Expense",
                if: "all",
                conditions: [{ operator: "lt", property: "amount", value: 5000 }],
                actions: [
                  {
                    operator: "unFlagExpense",
                    flag: { ID: flagID },
                    text: "Unflag expense",
                  },
                ],
              },
            ],
          };
          let response = await Policies.create(transportationPolicy, 200);
          transportationPolicyID = response.data.ID;

          //Make sure it gets returned in the list of policies.
          response = await Policies.getAll(200);
          let match = _.find(response.data, (policy) => {
            return policy.ID === transportationPolicyID;
          });
          expect(match).to.exist;

          //Find the "Bus" expense type.
          const bus = ExpenseTypes.find("Ground Transportation");
          expect(bus).to.exist;

          // Create policy mapping
          response = await PolicyMappings.create(
            {
              policyID: transportationPolicyID,
              expenseTypeID: bus.ID,
            },
            200,
          );
          transportationMappingID = response.data.ID;

          // Create a new expense with expenseType Bus
          const request = {
            amount: 7900,
            dateTime: Time.now(),
            expenseTypeID: bus.ID,
            isPersonal: false,
            isOOP: true,
            merchantName: "Integration Test Merchant",
          };

          //Create the expense...
          response = await Expenses.create(spToken, request, 200);
          const expenseID = response.data.ID;

          //Make sure spender can get it by ID.
          response = await getExpenseWithRetry(
            spToken,
            expenseID,
            (expense) => expense?.flags?.length === 1,
          );
          const expense = response.data;
          expect(expense.merchant.name).to.equal("Integration Test Merchant");
          expect(expense.flags.length).to.equal(1);

          // Create a new policy and map it to expenseType entertainment
          const entertainmentPolicy: any = {
            name: "Entertainment Policy",
            form: { fields: [] },
            rules: [],
          };
          response = await Policies.create(entertainmentPolicy, 200);
          entertainmentPolicyID = response.data.ID;

          //Make sure it gets returned in the list of policies.
          response = await Policies.getAll(200);
          match = _.find(response.data, (policy) => {
            return policy.ID === entertainmentPolicyID;
          });
          expect(match).to.exist;

          //Find the "Entertainment" expense type.
          const entertainment = ExpenseTypes.find("Entertainment");
          expect(entertainment).to.exist;

          // Create policy mapping
          response = await PolicyMappings.create(
            {
              policyID: entertainmentPolicyID,
              expenseTypeID: entertainment.ID,
            },
            200,
          );
          entertainmentMappingID = response.data.ID;

          // Update an expenseType field on expense to trigger unFlagExpense action
          if (expense) {
            // Update the expense amount
            const updateRequest = {
              method: "PUT",
              url: `/expenses/v3.0/${expense.ID}`,
              data: { expenseTypeID: entertainment.ID },
            };

            response = await Test.callAPI(environment, fmToken, updateRequest);
            expect(response.status).to.equal(200);

            // response = await Expenses.getByID(spToken, expense.ID, 200);
            response = await getExpenseWithRetry(spToken!, expense.ID, (e) => e?.flags);
            expect(response.status).to.equal(200);
            const updatedExpense = response.data;
            expect(updatedExpense.flags.length).to.equal(1);
          }
        } finally {
          const clearTransportationMapping = async () => {
            await PolicyMappings.delete(transportationMappingID, 204);
          };
          const clearEntertainmentMapping = async () => {
            await PolicyMappings.delete(entertainmentMappingID, 204);
          };
          const clearTransportationPolicy = async () => {
            await Policies.delete(transportationPolicyID, 204);
          };
          const clearEntertainmentPolicy = async () => {
            await Policies.delete(entertainmentPolicyID, 204);
          };

          await clearDataWithRetry(clearTransportationMapping);
          await clearDataWithRetry(clearEntertainmentMapping);
          await clearDataWithRetry(clearTransportationPolicy);
          await clearDataWithRetry(clearEntertainmentPolicy);
        }
      });
    });

    describe("Policy Mapping", () => {
      let allCostCenters = null;
      let allPolicies = null;

      function findRootCostCenter() {
        return _.find(allCostCenters, (costCenter) => {
          // @ts-expect-error TS18046
          return !costCenter.parentID;
        });
      }

      function findPolicyByName(name) {
        const policy = _.find(allPolicies, (p) => {
          // @ts-expect-error TS18046
          return p.name === name;
        });
        expect(policy).to.exist;
        return policy;
      }

      describe("Test Setup", () => {
        it("should cache cost centers, expense types, and policies", async () => {
          let response = await CostCenters.getAll(200);
          allCostCenters = response.data;

          //If there are no cost centers, then create a root one.
          // @ts-expect-error TS18047
          if (allCostCenters.length === 0) {
            await CostCenters.create("Company", 200);
            response = await CostCenters.getAll(200);
            allCostCenters = response.data;
          }

          response = await Policies.getAll(200);
          allPolicies = response.data;
        });

        it("should allow FM to get all policy mappings for the organization", async () => {
          await PolicyMappings.getAll(200);
        });
      });

      describe("Basic Error Cases", () => {
        it("should prevent FM from mapping a policy when the policyID is invalid", async () => {
          const mapping = { policyID: Utils.newID() };
          await PolicyMappings.create(mapping, 404);
        });

        it("should prevent FM from mapping a policy for an expense type when expenseTypeID is invalid", async () => {
          const testPolicy = findPolicyByName("Default Expense Policy");
          const expenseTypeID = Utils.newID();
          // @ts-expect-error TS18046
          const mapping = { policyID: testPolicy.ID, expenseTypeID };
          await PolicyMappings.create(mapping, 400);
        });

        it("should prevent FM from mapping a policy for a cost center when costCenterID is invalid", async () => {
          const testPolicy = findPolicyByName("Default Expense Policy");
          const costCenterID = Utils.newID();
          // @ts-expect-error TS18046
          const mapping = { policyID: testPolicy.ID, costCenterID };
          await PolicyMappings.create(mapping, 400);
        });
      });

      describe("Company-wide Policies", () => {
        it("should allow FM to create a company-wide expense policy for all expense types", async () => {
          const policy = findPolicyByName("Default Expense Policy");
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: false,
            costCenter: null,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it.skip("should allow FM to create a company-wide expense policy for a single expense type", async () => {
          const policy = findPolicyByName("Default Expense Policy");
          const expenseType = ExpenseTypes.find("Fuel");
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID, expenseTypeID: expenseType.ID };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType,
            isPersonal: false,
            costCenter: null,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it("should allow FM to create a company-wide expense policy for personal expenses", async () => {
          const policy = findPolicyByName("Default Personal Expense Policy");
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID, isPersonal: true };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: true,
            costCenter: null,
          });

          await PolicyMappings.delete(mappingID, 204);
        });
      });

      describe("Cost Center Policies", () => {
        it("should allow FM to create an expense policy for a cost center, for all expense types", async () => {
          const policy = findPolicyByName("Default Expense Policy");
          const costCenter = findRootCostCenter();
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID, costCenterID: costCenter.ID };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: false,
            costCenter,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it.skip("should allow FM to create an expense policy for a cost center, for a single expense type", async () => {
          const policy = findPolicyByName("Default Expense Policy");
          const expenseType = ExpenseTypes.find("Fuel");
          const costCenter = findRootCostCenter();
          const mapping: any = {
            // @ts-expect-error TS18046
            policyID: policy.ID,
            // @ts-expect-error TS18046
            costCenterID: costCenter.ID,
            expenseTypeID: expenseType.ID,
          };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType,
            isPersonal: false,
            costCenter,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it("should allow FM to create an expense policy for a cost center, for personal expenses", async () => {
          const policy = findPolicyByName("Default Personal Expense Policy");
          const costCenter = findRootCostCenter();
          const mapping: any = {
            // @ts-expect-error TS18046
            policyID: policy.ID,
            // @ts-expect-error TS18046
            costCenterID: costCenter.ID,
            isPersonal: true,
          };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: true,
            costCenter,
          });

          await PolicyMappings.delete(mappingID, 204);
        });
      });

      describe("User Group Policies", () => {
        it("should allow FM to create an expense policy for a user group, for all expense types", async () => {
          const policy = findPolicyByName("Default Personal Expense Policy");
          const groupID = Utils.newID();
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID, groupID };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: false,
            costCenter: null,
            groupID,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it.skip("should allow FM to create an expense policy for a user group, for a single expense type", async () => {
          const policy = findPolicyByName("Default Personal Expense Policy");
          const groupID = Utils.newID();
          const expenseType = ExpenseTypes.find("Fuel");
          const mapping: any = {
            // @ts-expect-error TS18046
            policyID: policy.ID,
            groupID,
            expenseTypeID: expenseType.ID,
          };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType,
            isPersonal: false,
            costCenter: null,
            groupID,
          });

          await PolicyMappings.delete(mappingID, 204);
        });

        it("should allow FM to create an expense policy for a user group, for personal expenses", async () => {
          const policy = findPolicyByName("Default Personal Expense Policy");
          const groupID = Utils.newID();
          // @ts-expect-error TS18046
          const mapping: any = { policyID: policy.ID, groupID, isPersonal: true };
          let response = await PolicyMappings.create(mapping, 200);
          const mappingID = response.data.ID;

          response = await PolicyMappings.getByID(mappingID, 200);
          expectMapping({
            response,
            mappingID,
            policy,
            expenseType: null,
            isPersonal: true,
            costCenter: null,
            groupID,
          });

          await PolicyMappings.delete(mappingID, 204);
        });
      });
    });
  });

  describe("Expenses", () => {
    let lastExpenseID: string;

    describe("Basic Scenarios", () => {
      it.skip("Spender should be able to create and get an expense", async () => {
        //Find the "Dining and Meals" expense type.
        const diningAndMeals = ExpenseTypes.find("Dining & Meals");
        expect(diningAndMeals).to.exist;

        const request = {
          amount: 7600,
          dateTime: Time.now(),
          expenseTypeID: diningAndMeals.ID,
          isPersonal: false,
          isOOP: true, // we can only change amount for OOP expenses
          merchantName: "Integration Test Merchant",
        };

        //Create the expense...
        let response = await Expenses.create(spToken, request, 200);
        Expect.exists(response?.data?.ID);
        const expenseID = response.data.ID;

        //Make sure spender can get it by ID.
        response = await Expenses.getByID(spToken, expenseID, 200);
        let expense: IExpense | undefined = response.data;
        expect(expense.merchant.name).to.equal("Integration Test Merchant");

        //Make sure the spender can get it in the list.
        await Utils.wait(1000);
        const expenses = await Expenses.getMine(spToken);
        expense = _.find(expenses, (item) => {
          return item.ID === expense?.ID;
        });
        Expect.exists(expense);
        expect((expense as IExpense).merchant?.name).to.equal(request.merchantName);
      });
    });

    describe("POST /expenses/v3.0", () => {
      it.skip("should create a new expense", async () => {
        //Find the "Dining and Meals" expense type.
        const diningAndMeals = ExpenseTypes.find("Dining & Meals");
        expect(diningAndMeals).to.exist;

        const request = {
          amount: 7600,
          dateTime: Time.now(),
          expenseTypeID: diningAndMeals.ID,
          isPersonal: false,
          isOOP: true, // we can only change amount for OOP expenses
          merchantName: "Integration Test Merchant",
        };

        //Create the expense...
        let response: any = await Expenses.create(spToken, request, 200);
        lastExpenseID = response.data.ID;

        //Make sure spender can get it by ID.
        response = await Expenses.getByID(spToken, lastExpenseID, 200);
        const expense = response.data;

        expect(expense.isASplit).to.equal(false);
        expect(expense.merchant.name).to.equal("Integration Test Merchant");

        // //NOTE: There is a little delay in when the expense is created and the snapshot
        // //is created. So it may not show up in the response right away.
        //
        // //Make sure the spender can get it in the list.
        // await sleep(1000);
        // const expenses = await Expenses.getMine(spToken, 200);
        // expense = _.find(expenses, (item) => { return item.ID === expenseID; });
        // expect(expense.merchant.name).to.equal("Integration Test Merchant");
      });

      it.skip("should convert local dateTime to GMT", async () => {
        //Find the "Dining and Meals" expense type.
        const diningAndMeals = ExpenseTypes.find("Dining & Meals");
        expect(diningAndMeals).to.exist;

        const request = {
          amount: 7600,
          dateTime: "2019-01-15T12:00:00-08:00",
          expenseTypeID: diningAndMeals.ID,
          isPersonal: false,
          isOOP: true, // we can only change amount for OOP expenses
          merchantName: "Integration Test Merchant",
        };

        //Create the expense...
        let response: any = await Expenses.create(spToken, request, 200);
        lastExpenseID = response.data.ID;

        //Make sure spender can get it by ID.
        response = await Expenses.getByID(spToken, lastExpenseID, 200);
        const expense = response.data;
        expect(expense.dateTime).to.not.equal(request.dateTime);
        expect(expense.dateTime.endsWith("Z")).to.be.true;
      });
    });

    describe("GET /expenses/v3.0/expensetypes", () => {
      it(
        "should allow Center Root to get expense types",
        {
          // Safe to run for now, but keep an eye on this for security reasons.
          skip: false,
        },
        async () => {
          const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
          const response = await Test.callAPI(environment, crToken, {
            method: "GET",
            url: `/expenses/v3.0/expensetypes?orgid=${fmUser.orgID}`,
          });
          expect(response.status).to.equal(200);
        },
      );

      it("should allow FM to get expense types", async () => {
        const response = await Test.callAPI(environment, fmToken, {
          method: "GET",
          url: "/expenses/v3.0/expensetypes",
        });
        expect(response.status).to.equal(200);
      });
    });

    describe("PUT /expenses/v3.0", () => {
      it.skip("should create an out-of-pocket expense field", async () => {
        //Find the "Dining and Meals" expense type.
        const diningAndMeals = ExpenseTypes.find("Dining & Meals");
        expect(diningAndMeals).to.exist;

        const request = {
          amount: 7123,
          dateTime: Time.now(),
          expenseTypeID: diningAndMeals.ID,
          isPersonal: false,
          isOOP: true,
          merchantName: "Integration Test Merchant",
        };

        //Create the expense...
        let response: any = await Expenses.create(spToken, request, 200);
        lastExpenseID = response.data.ID;

        //Make sure spender can get it by ID.
        response = await Expenses.getByID(spToken, lastExpenseID, 200);
        const expense = response.data;

        expect(expense.isASplit).to.equal(false);
        expect(expense.isOOP).to.be.true;
        expect(expense.merchant.name).to.equal("Integration Test Merchant");
      });

      // CV3-4952
      it.skip("should clear merchant field of an out-of-pocket expense", async () => {
        //const knownMerchantID = "58e7ed75-9b37-4a49-8a92-90981ddb7d83";	// BREWDOG
        // Get OOP expenses

        // TODO: enable when filters fixed
        //const filterValue = encodeURIComponent("isOOP[eq]:true");
        //const response = await Test.callAPI(environment, fmToken, { method: "GET", url: `/expenses/v3.0?filter=${filterValue}` });
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        const expense = response.data;
        expect(expense.isOOP).to.equal(true);

        // Filter OOP expenses that have no merchant assigned
        //const expenses: any[] = _.filter(response, (res) => res.merchant === null);
        //expect(expenses[0]).to.exist;
        const merchant = _.get(expense, "merchant");
        expect(!_.isNil(merchant)).to.be.true; // not cleared y et

        // clear the merchant
        const request: any = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            merchantID: "",
          },
        };
        const putResponse = await Test.callAPI(environment, spToken, request);
        expect(putResponse.status).to.equal(200);

        const updatedExpense = putResponse.data;
        expect(updatedExpense.merchant).to.not.exist;
      });

      it.skip("should update an out-of-pocket expense merchant field", async () => {
        const knownMerchantID = "00629e47-35c5-4ab3-b006-c7b8f51ed83e"; // Home Depot (curated)

        // Get OOP expenses

        // TODO: enable when filters fixed
        //const filterValue = encodeURIComponent("isOOP[eq]:true");
        //const response = await Test.callAPI(environment, fmToken, { method: "GET", url: `/expenses/v3.0?filter=${filterValue}` });
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        const expense = response.data;
        expect(expense?.isOOP, "isOOP").to.be.true;

        // Filter OOP expenses that have no merchant assigned
        //const expenses: any[] = _.filter(response, (res) => res.merchant === null);
        //expect(expenses[0]).to.exist;
        expect(expense?.merchant?.ID, "merchant.ID").to.not.exist;

        // set the merchant by ID
        const request: any = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            merchantID: knownMerchantID,
          },
        };
        const putResponse = await Test.callAPI(environment, spToken, request);
        expect(putResponse.status).to.equal(200);

        const updatedExpense = putResponse.data;
        expect(updatedExpense.merchant?.name, "merchant.name").to.exist;
        expect(updatedExpense.merchant?.ID, "merchant.ID").to.equal(knownMerchantID);
      });

      it.skip("should DELETE an out-of-pocket expense", async () => {
        // Get OOP expenses

        // TODO: enable when filters fixed
        //const filterValue = encodeURIComponent("isOOP[eq]:true");
        //const response = await Test.callAPI(environment, fmToken, { method: "GET", url: `/expenses/v3.0?filter=${filterValue}` });
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        const expense = response.data;
        expect(expense.isOOP).to.equal(true);

        // DELETE it
        const request: any = {
          method: "DELETE",
          url: `/expenses/v3.0/${lastExpenseID}`,
        };
        const deleteResponse = await Test.callAPI(environment, spToken, request);
        expect(deleteResponse.status).to.equal(204);

        // Should now be missing
        const response2 = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        expect(response2.status).to.equal(404);
      });

      it.skip("should update an new expense", async () => {
        //First, we need to get the expense types so we can get the ID of a valid expense type.
        let response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: "/expenses/v3.0/expensetypes",
        });
        expect(response.status).to.equal(200);
        const expenseTypes = response.data;

        //Find the "Dining and Meals" expense type.
        const diningAndMeals = _.find(expenseTypes, (expenseType: any) => {
          return expenseType.name === "Dining & Meals";
        });
        expect(diningAndMeals).to.exist;

        let request: any = {
          method: "POST",
          url: "/expenses/v3.0",
          data: {
            amount: 7600,
            dateTime: Time.now(),
            expenseTypeID: diningAndMeals.ID,
            isPersonal: false,
            merchantName: "Datacenter Pub and Grill",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response.status).to.equal(200);
        expect(response.data.ID).to.exist;
        lastExpenseID = response.data.ID;

        request = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            purpose: "I updated the business purpose!",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response.status).to.equal(200);
      });

      it.skip("all updates to an expense should be persisted", async () => {
        //First, we need to get the expense types so we can get the ID of a valid expense type.
        let response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: "/expenses/v3.0/expensetypes",
        });
        expect(response.status).to.equal(200);
        const expenseTypes = response.data;

        //Find the "Dining and Meals" expense type.
        const diningAndMeals = _.find(expenseTypes, (expenseType: any) => {
          return expenseType.name === "Dining & Meals";
        });
        expect(diningAndMeals).to.exist;

        const request: any = {
          method: "POST",
          url: "/expenses/v3.0",
          data: {
            amount: 7600,
            dateTime: Time.now(),
            expenseTypeID: diningAndMeals.ID,
            isPersonal: false,
            isOOP: true, // CV3-8249 can be verified by removing this
            merchantName: "Datacenter Pub and Grill",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response.status).to.equal(200);
        expect(response.data.ID).to.exist;
        lastExpenseID = response.data.ID;

        const request0 = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            amount: 4200,
          },
        };

        const request1 = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            purpose: "I updated the business purpose!",
          },
        };

        const request2 = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            notes:
              "https://www.google.com/maps/dir/H-MART+USA+Bellevue,+North+Gibson+Road,+Bell,+NV/H-MART+of+Belleveue,+261+Auto+Mall+Dr,+Henderson,+NV+89014/@36.0516654,-115.0307872,16z/data=!3m1!4b1!4m14!4m13!1m5!1m1!1s0x80c8d0e1899bda75:0x8851c2d7a51966c1!2m2!1d-115.0282875!2d36.0547733!1m5!1m1!1s0x80c8d118f41ac8d7:0x67c986afbd2e0f05!2m2!1d-115.0345788!2d36.0468732!3e0?hl=en&authuser=0",
          },
        };

        const request3 = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            attendees: [
              { firstName: "Joe", lastName: "" },
              { firstName: "Jane", lastName: " " },
              { firstName: "", lastName: "X" },
            ],
          },
        };

        const allRequests = [
          Test.callAPI(environment, spToken, request0),
          Test.callAPI(environment, spToken, request1),
          Test.callAPI(environment, spToken, request2),
          Test.callAPI(environment, spToken, request3),
        ];

        for (let i = 0; i < 10; i++) {
          allRequests.push(
            Test.callAPI(environment, spToken, {
              method: "PUT",
              url: `/expenses/v3.0/${lastExpenseID}`,
              data: {
                exportInfo: {
                  errors: [`Test Error ${i}`],
                  exportDateTime: "2020-05-15T18:33:14.681Z",
                  status: "error",
                },
              },
            }),
          );
        }
        // allRequests.push(Test.callAPI(environment, spToken, requestSubmit));

        await Promise.all(allRequests).then((values) => {
          values.forEach((value) => {
            expect(value!.status).to.equal(200);
          });
        });

        response = await getExpenseWithRetry(spToken, lastExpenseID, (expense) => {
          if (expense) {
            // TRAV-547: amount set no longer supported
            //const isCorrectAmount = expense.amount && expense.amount === request0.data.amount;
            const isCorrectPurpose = expense.purpose && expense.purpose === request1.data.purpose;
            const isCorrectNotes = expense.notes && expense.notes === request2.data.notes;
            const isCorrectAttendeesLength =
              expense.attendees && expense.attendees.length === request3.data.attendees.length;
            return isCorrectPurpose && isCorrectNotes && isCorrectAttendeesLength; //&& isCorrectAmount;
          }
          return false;
        });

        expect(response?.status).to.equal(200);
        expect(response?.data.ID).to.equal(lastExpenseID);
        expect(response?.data.purpose).to.equal(request1.data.purpose);
        expect(response?.data.notes).to.equal(request2.data.notes);
        expect(response?.data.attendees.length).to.equal(request3.data.attendees.length);
      });

      // TODO: find a way to set ctx.params.IsIntegrationTest to true when Lambda is invoked by integration tests (perhaps specific user)
      // Non-test users are not allowed to create non-OOP expenses via POST /expenses/v3.0 endpoint.
      it.skip("should fail to update a non-OOP expense merchantName or merchantID", async () => {
        //First, we need to get the expense types so we can get the ID of a valid expense type.
        let response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: "/expenses/v3.0/expensetypes",
        });
        expect(response?.status).to.equal(200);
        const expenseTypes = response?.data;

        //Find the "Dining and Meals" expense type.
        const diningAndMeals = _.find(expenseTypes, (expenseType: any) => {
          return expenseType.name === "Dining & Meals";
        });
        expect(diningAndMeals).to.exist;

        let request: any = {
          method: "POST",
          url: "/expenses/v3.0",
          data: {
            amount: 7600,
            dateTime: Time.now(),
            expenseTypeID: diningAndMeals.ID,
            isOOP: false,
            isPersonal: false,
            merchantName: "testing",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response?.status).to.equal(200);
        expect(response?.data.ID).to.exist;
        expect(response?.data.isOOP).to.be.false;
        lastExpenseID = response?.data.ID;

        request = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            merchantName: "This name is not going anywhere",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response?.status).to.equal(400);

        request = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}`,
          data: {
            merchantID: "this ID should be rejected",
          },
        };

        response = await Test.callAPI(environment, spToken, request);
        expect(response?.status).to.equal(400);
      });
    });

    describe("GET /expenses/v3.0/me", () => {
      it("should return a paginated response", async () => {
        const request = {
          method: "GET",
          url: "/expenses/v3.0/me",
        };

        const response = await Test.callAPI(environment, spToken, request);
        Expect.paginatedResponse({
          statusCode: response?.status,
          body: response?.data,
        } as Test.IHTTPResponse);
      });
    });

    describe("GET /expenses/v3.0", () => {
      // spToken shows unstable behavior, sometimes it returns 403, sometimes 200.
      // Perhaps some other test add/removes EA or FM role.
      it.skip("should return forbidden when called by a spender", async () => {
        const response = await Test.callAPI<AxiosResponse<IPaginatedResponse<unknown>>>(
          environment,
          spToken,
          {
            method: "GET",
            url: "/expenses/v3.0",
          },
        );
        Expect.httpForbidden(response);
      });

      it("should return filtered expenses", async () => {
        const filterValue = encodeURIComponent(
          "dateTime[gt]:2019-03-28T16:25:59.318Z;merchant.name[eq]:Datacenter PUB and Grill",
        );
        const response = await Test.callAPI(environment, fmToken, {
          method: "GET",
          url: `/expenses/v3.0?filter=${filterValue}`,
        });
        expect(response?.status).to.equal(200);
      });

      it(
        "should allow Center Root to get cost center name through the supplied orgID",
        {
          // Safe to run for now, but keep an eye on this for security reasons.
          skip: false,
        },
        async () => {
          const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
          const response = await Test.callAPI(environment, crToken, {
            method: "GET",
            url: `/expenses/v3.0?orgid=${fmUser.orgID}`,
          });
          const [firstExpense] = response?.data.items ?? [];
          // dev cost centers are not really great
          expect(firstExpense?.costCenterName).to.be.not.null;
        },
      );
    });

    describe("GET /expenses/v3.0/{expenseID}", () => {
      it("should return the requested expense", async () => {
        //Get all expenses so we can get a valid ID.
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: "/expenses/v3.0/me",
        });
        Expect.paginatedResponse<IExpense>({
          statusCode: response?.status,
          body: response?.data,
        } as Test.IHTTPResponse);

        //If no expenses were returned, then we can't continue the test, but we don't want it to fail.
        const expenses = response?.data.items;
        if (expenses.length === 0) {
          Test.log("Skipping test because no expenses were returnd from the database.");
          return;
        }

        const expense = expenses[0]!;

        //Get the ID of the first expense returned and attempt to fetch it.
        const response2 = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${expense.ID}`,
        });
        Expect.httpSuccess<IExpense>(response2);
        expect(response2.status).to.equal(200);
        expect(response2.data.ID).to.equal(expenses[0]?.ID);

        //Make sure the user's info exists on the expense.
        expect(response2.data.userID).to.exist;
        expect(response2.data.userFullName).to.exist;
      });
    });

    describe("PUT /expenses/v3.0/{expenseID}/status", () => {
      // lastExpenseID is never set, all tests above that set it are skipped
      it.skip("should submit an expense", async () => {
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        Expect.httpSuccess<IExpense>(response);
        if (response.data.status !== "readyToSubmit") return;

        const request = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}/status`,
          data: {
            status: "submitted",
          },
        };

        const response2 = await Test.callAPI(environment, spToken, request);
        Expect.httpNoContent(response2);

        //Get the expense to verify the status was changed.
        const response3 = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: `/expenses/v3.0/${lastExpenseID}`,
        });
        Expect.httpSuccess<IExpense>(response3);
        expect(response3.data.status).to.equal("submitted");
      });

      // lastExpenseID is never set, all tests above that set it are skipped
      it.skip("should not allow you to submit an expense that is not unsubmitted", async () => {
        const request = {
          method: "PUT",
          url: `/expenses/v3.0/${lastExpenseID}/status`,
          data: {
            status: "submitted",
          },
        };

        const response = await Test.callAPI(environment, spToken, request);
        Expect.httpInvalidRequest(response);
      });
    });

    describe("Workflow Engine Scenarios", { todo: true }, () => {
      describe("Auto Approval", () => {
        it("Auto Approval Needs Tests", { fails: true }, () => {
          throw new Error("Replace this test with something real");
        });
      });

      describe("Approver Routing", { todo: true }, () => {
        it("Approver Routing Needs Tests", { fails: true }, () => {
          throw new Error("Replace this test with something real");
        });
      });
    });
  });

  describe("Insights/Expenses Aggregation", () => {
    describe.each([
      { pivot: "costcenter" },
      { pivot: "merchant" },
      { pivot: "expensetype" },
      { pivot: "employee" },
    ])("GET /expenses/v3.0/spendby/$pivot", ({ pivot }) => {
      const endDate = moment().utc().format();
      const MTD = {
        amountTotal: -1,
        transactionCount: 0,
        expenseCount: 0,
      };
      //let prevYTDTotal;
      const YTD = {
        amountTotal: -1,
        transactionCount: 0,
        expenseCount: 0,
      };

      it("should return aggregated expenses by $pivot within a month", async () => {
        const startDate = moment().utc().subtract(1, "month").format();
        const filter = encodeURIComponent(`postedDateTime[range]:${startDate},${endDate}`);

        const response = await Test.callAPI(environment, fmToken, {
          method: "GET",
          url: `/expenses/v3.0/spendby/${pivot}?filter=${filter}`,
        });
        Expect.axiosSuccess<SpendData[]>(response);

        const spendBy = response.data;
        const totalAmount = _.sumBy(spendBy, "amount");
        const totalExpenseCount = _.sumBy(spendBy, "expenseCount");
        const totalTransactionCount = _.sumBy(spendBy, "transactionCount");

        if (MTD.amountTotal == -1) {
          MTD.amountTotal = totalAmount;
          MTD.expenseCount = totalExpenseCount;
          MTD.transactionCount = totalTransactionCount;
        }

        expect(totalAmount).to.equal(MTD.amountTotal);
        expect(totalExpenseCount).to.equal(MTD.expenseCount);
        expect(totalTransactionCount).to.equal(MTD.transactionCount);
      });
      it("should return aggregated expenses by $pivot within a year", async () => {
        const startDate = moment().utc().subtract(1, "year").format();
        const filter = encodeURIComponent(`postedDateTime[range]:${startDate},${endDate}`);

        const response = await Test.callAPI(environment, fmToken, {
          method: "GET",
          url: `/expenses/v3.0/spendby/${pivot}?filter=${filter}`,
        });
        Expect.arrayResponse<SpendData>({
          statusCode: response?.status,
          body: response?.data,
        } as Test.IHTTPResponse);

        const spendBy = response?.data;
        const totalAmount = _.sumBy(spendBy, "amount");
        const totalExpenseCount = _.sumBy(spendBy, "expenseCount");
        const totalTransactionCount = _.sumBy(spendBy, "transactionCount");

        if (YTD.amountTotal == -1) {
          YTD.amountTotal = totalAmount;
          YTD.expenseCount = totalExpenseCount;
          YTD.transactionCount = totalTransactionCount;
        }

        expect(totalAmount).to.equal(YTD.amountTotal);
        expect(totalExpenseCount).to.equal(YTD.expenseCount);
        expect(totalTransactionCount).to.equal(YTD.transactionCount);
      });
    });
  });

  describe("Expense Business Purposes", () => {
    describe("GET /expenses/v3.0/purposes", () => {
      it("should return the list of purposes from the most recent expenses", async () => {
        const response = await Test.callAPI(environment, spToken, {
          method: "GET",
          url: "/expenses/v3.0/purposes",
        });
        Expect.axiosSuccess<IPurposesResponse>(response);
        expect(response.data.recent.length).to.exist;
        expect(response.data.suggested.length).to.exist;
      });
    });
  });

  describe("Expense Review Scenarios", () => {
    it("GET /expenses/v3.0/statuscodes should return the list of status codes", async () => {
      const expectStatusCode = (statusCodes: { code: unknown; count: unknown }[], code: string) => {
        const match = _.find(statusCodes, (item: any) => {
          return item.code === code;
        });
        Expect.exists(match);
        expect(match.code).to.exist;
        expect(match.code).to.equal(code);
        expect(match.count).to.exist;
      };

      const response = await Test.callAPI(environment, spToken, {
        method: "GET",
        url: "/expenses/v3.0/statuscodes",
      });
      Expect.arrayResponse<IStatusCodeResponse>({
        statusCode: response?.status,
        body: response?.data,
      } as Test.IHTTPResponse);
      const statusCodes = response?.data;

      expectStatusCode(statusCodes, "unsubmitted");
      expectStatusCode(statusCodes, "submitted");
      expectStatusCode(statusCodes, "approved");
      expectStatusCode(statusCodes, "rejected");
      expectStatusCode(statusCodes, "readyToPost");
    });
  });

  describe("Forex", () => {
    it.skip("should be able to update specific properties passed in fields object", async () => {
      // const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spToken);
      const rateCAD = 0.808309;
      const rateEUR = 1.159856;
      const expenseType = ExpenseTypes.find("Internet Services");
      expect(expenseType, "expenseType").to.exist;

      const request: any = {
        dateTime: "2021-10-27T00:06:29.000Z",
        expenseTypeID: expenseType.ID,
        isOOP: true,
        merchantName: "Arco",
      };

      let response = await Expenses.create(spToken, request, 200);
      Expect.exists(response?.data?.ID);
      const expenseID = response.data.ID;

      Expect.exists(response.data.fields?.forex);
      expect(response.data.fields.forex.originatingCurrency.name).to.equal("USD");

      response = await Expenses.getByID(spToken, expenseID, 200);
      Expect.exists(response?.data?.fields?.forex);
      expect(response.data.customFields, "customFields").to.exist;
      expect(response.data.fields.forex.originatingCurrency.name).to.equal("USD");

      const fields = {
        forex: {
          originatingCurrency: {
            name: "CAD",
          },
        },
      };

      const updateRequest1 = {
        method: "PUT",
        url: `/expenses/v3.0/${expenseID}`,
        data: { fields },
      };
      response = (await Test.callAPI<IExpense>(environment, spToken, updateRequest1))!;
      expect(response?.status).to.equal(200);
      Expect.exists(response?.data?.fields?.forex?.billingCurrency);
      expect(response?.data.fields.forex.billingCurrency.name).to.equal("USD");
      expect(response?.data.fields.forex.billingCurrency.symbol).to.equal("$");
      expect(response?.data.fields.forex.billingCurrency.amountRaw).to.equal(
        response!.data.amount ?? "DO NOT MATCH",
      );
      expect(response?.data.fields.forex.originatingCurrency.name).to.equal(
        fields.forex.originatingCurrency.name,
      );
      expect(response?.data.fields.forex.originatingCurrency.symbol).to.equal("CA$");
      expect(response?.data.fields.forex.exchangeRate).to.equal(rateCAD);

      response = await Expenses.getByID(spToken, expenseID, 200);
      Expect.exists(response?.data?.fields?.forex?.billingCurrency);
      expect(response?.data.fields.forex.billingCurrency.name).to.equal("USD");
      expect(response?.data.fields.forex.billingCurrency.amountRaw).to.equal(
        response?.data.amount ?? "DO NOT MATCH",
      );
      expect(response?.data.fields.forex.originatingCurrency.name).to.equal(
        fields.forex.originatingCurrency.name,
      );
      expect(response?.data.fields.forex.exchangeRate).to.equal(rateCAD);

      const fieldsDiff = {
        forex: {
          originatingCurrency: {
            name: "EUR",
            amountRaw: 66500,
          },
        },
      };
      const updateRequest2 = {
        method: "PUT",
        url: `/expenses/v3.0/${expenseID}`,
        data: { fields: fieldsDiff },
      };
      response = (await Test.callAPI<IExpense>(environment, spToken, updateRequest2))!;
      Expect.exists(response?.data?.fields?.forex?.originatingCurrency);
      expect(response?.data.fields.forex.originatingCurrency.name).to.equal(
        fieldsDiff.forex.originatingCurrency.name,
      );
      expect(response?.data.fields.forex.originatingCurrency.amountRaw).to.equal(
        fieldsDiff.forex.originatingCurrency.amountRaw,
      );
      expect(response?.data.fields.forex.exchangeRate).to.equal(rateEUR);
      expect(Math.round(response.data.amount)).to.equal(
        Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rateEUR),
      );

      response = await Expenses.getByID(spToken, expenseID, 200);
      Expect.exists(response?.data?.fields?.forex?.originatingCurrency);
      expect(response.data.fields.forex.originatingCurrency.name).to.equal(
        fieldsDiff.forex.originatingCurrency.name,
      );
      expect(response.data.fields.forex.originatingCurrency.amountRaw).to.equal(
        fieldsDiff.forex.originatingCurrency.amountRaw,
      );
      expect(response.data.fields.forex.exchangeRate).to.equal(rateEUR);
      expect(Math.round(response.data.amount)).to.equal(
        Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rateEUR),
      );

      // should ignore updates to amount field when there is forex OOP on an expense and the feature flag is on
      const amount = {
        amount: 10000,
      };
      const updateRequest3 = {
        method: "PUT",
        url: `/expenses/v3.0/${expenseID}`,
        data: amount,
      };
      response = (await Test.callAPI<IExpense>(environment, spToken, updateRequest3))!;
      Expect.exists(response?.data?.fields?.forex?.originatingCurrency);
      expect(response?.data.fields.forex.originatingCurrency.name).to.equal(
        fieldsDiff.forex.originatingCurrency.name,
      );
      expect(response?.data.fields.forex.originatingCurrency.amountRaw).to.equal(
        fieldsDiff.forex.originatingCurrency.amountRaw,
      );
      expect(Math.round(response.data.amount)).to.equal(
        Math.round(fieldsDiff.forex.originatingCurrency.amountRaw * rateEUR),
      );
    });

    it.skip("should be able to get new exchange rate property when only dateTime changed", async () => {
      // const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spToken);
      const rate = 0.808309;
      const expenseType = ExpenseTypes.find("Internet Services");
      expect(expenseType).to.exist;

      const request: any = {
        dateTime: "2021-10-27T00:06:29.000Z",
        expenseTypeID: expenseType.ID,
        isOOP: true,
        merchantName: "Arco",
      };
      let response = await Expenses.create(spToken, request, 200);
      Expect.exists(response?.data?.ID);
      const expenseID = response.data.ID;

      expect(response.data.fields?.forex?.originatingCurrency.name).to.equal("USD");

      const fields = {
        forex: {
          originatingCurrency: {
            name: "CAD",
            amountRaw: 66500,
          },
        },
      };
      const updateRequest = {
        method: "PUT",
        url: `/expenses/v3.0/${expenseID}`,
        data: { fields },
      };
      response = (await Test.callAPI(environment, spToken, updateRequest))!;
      expect(response?.data?.fields?.forex?.exchangeRate).to.equal(rate);

      const fieldsDiff = {
        dateTime: "2021-02-27T00:06:29.000Z",
      };
      const updateRequest2 = {
        method: "PUT",
        url: `/expenses/v3.0/${expenseID}`,
        data: fieldsDiff,
      };
      response = (await Test.callAPI(environment, spToken, updateRequest2))!;
      const newRate = 0.785108;
      expect(response?.data?.fields?.forex?.exchangeRate).to.equal(newRate);
      expect(Math.round(response.data.amount)).to.equal(
        Math.round(fields.forex.originatingCurrency.amountRaw * newRate),
      );
    });

    it.skip("should not pre-populate non-forex card(non-oop) with defaultValue for originating currency", async () => {
      // const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spToken);
      const expenseType = ExpenseTypes.find("Internet Services");
      expect(expenseType).to.exist;

      const request: any = {
        amount: 5000,
        dateTime: "2021-11-02T00:06:29.000Z",
        expenseTypeID: expenseType.ID,
        merchantName: "Arco",
      };
      let response = await Expenses.create(spToken, request, 200);
      Expect.exists(response?.data?.ID);
      const expenseID = response.data.ID;

      expect(response?.data?.fields?.forex?.originatingCurrency?.name).to.equal("USD");

      response = await Expenses.getByID(spToken, expenseID, 200);
      expect(response?.data?.customFields).to.exist;
      expect(response?.data?.fields?.forex?.originatingCurrency?.name).to.equal("USD");
    });
  });

  describe(
    "Travel",
    {
      // FIXME: this was skipped because test were running against dev. Should be safe to run them in stage.
      skip: true,
    },
    () => {
      let lastTravelExpenseID;
      beforeAll(async () => {
        // From this point on, ExpenseTypes are of the layoutV2 / beta org
        await ExpenseTypes.getAll(spTravelToken, 200);
      });

      // TODO: change test case for https://centerid.atlassian.net/browse/TRAV-1726
      it("should not pre-populate expenses with defaultValue for traveler", async () => {
        let isToggled = false;
        const toggleName = "travel.related.transactions";

        // refresh toggles
        const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spTravelToken);
        if (!_.includes(spInfo.toggles, toggleName)) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: true,
          });
          isToggled = true;
        }

        const expenseType = ExpenseTypes.find("Internet Services");
        expect(expenseType, "expenseType").to.exist;

        const request: any = {
          dateTime: "2022-06-27T00:06:29.000Z",
          expenseTypeID: expenseType.ID,
          merchantName: "AirFrance",
        };

        let response = await Expenses.create(spTravelToken, request, 200);
        Expect.exists(response?.data?.ID);
        const expenseID = response.data.ID;

        expect(response.data.fields?.travel).to.not.exist;
        expect(response.data.fields?.travel?.isTravelRelated).to.not.exist;
        expect(response.data.fields?.travel?.travelerID).to.not.exist;

        response = await Expenses.getByID(spTravelToken, expenseID, 200);
        expect(response?.data?.fields?.travel).to.not.exist;
        expect(response?.data?.fields?.travel?.isTravelRelated).to.not.exist;
        expect(response?.data?.fields?.travel?.travelerID).to.not.exist;

        if (isToggled) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: true,
          });
          isToggled = false;
        }
      });
      // TODO: change test case for https://centerid.atlassian.net/browse/TRAV-1726
      it.skip("should set fields.travel.travelerID to userID if forms.travel.tripContext is enabled and fields.travel.isTrip is true", async () => {
        let isToggled = false;
        const toggleName = "forms.travel.tripContext";

        // refresh toggles
        const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spTravelToken);
        if (!_.includes(spInfo.toggles, toggleName)) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: true,
          });
          isToggled = true;
        }

        const expenseType = ExpenseTypes.find("Internet Services");
        expect(expenseType, "expenseType").to.exist;

        const request: any = {
          amount: 500,
          dateTime: "2022-06-27T00:06:29.000Z",
          expenseTypeID: expenseType.ID,
          merchantName: "AirFrance",
        };

        let response = await Expenses.create(spTravelToken, request, 200);
        Expect.exists(response?.data?.ID);
        const expenseID = response.data.ID;

        expect(response.data.fields).to.not.exist;
        expect(response.data.fields?.travel?.isTrip).to.not.exist;
        expect(response.data.fields?.travel?.travelerID).to.not.exist;

        response = await Expenses.getByID(spTravelToken, expenseID, 200);
        expect(response?.data?.fields).to.not.exist;
        expect(response?.data?.fields?.travel?.isTrip).to.not.exist;
        expect(response?.data?.fields?.travel?.travelerID).to.not.exist;

        const fields = { travel: { isTrip: true } };

        const updateRequest = {
          method: "PUT",
          url: `/expenses/v3.0/${expenseID}`,
          data: { fields },
        };

        response = (await Test.callAPI(environment, spTravelToken, updateRequest))!;
        expect(response?.data?.fields?.travel?.isTrip).to.be.true;
        expect(response?.data?.fields?.travel?.travelerID).to.equal(
          response?.data?.userID ?? "DO NOT MATCH",
        );

        response = await Expenses.getByID(spTravelToken, expenseID, 200);
        expect(response?.data?.fields?.travel?.isTrip).to.be.true;

        expect(response?.data?.fields?.travel?.travelerID).to.equal(
          response?.data?.userID ?? "DO NOT MATCH",
        );

        if (isToggled) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: false,
          });
          isToggled = false;
        }
      });

      // Trip Context feature has been deferred
      it.skip("shouldn't set fields.travel.travelerID if travel.related.transactions is enabled and fields.travel.isTrip is false", async () => {
        let isToggled = false;
        const toggleName = "travel.related.transactions";

        // refresh toggles
        const spInfo = await Test.Users.getMe(ctx.env, "v3.0", spToken);
        if (!_.includes(spInfo.toggles, toggleName)) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: true,
          });
          isToggled = true;
        }

        const expenseType = ExpenseTypes.find("Internet Services");
        expect(expenseType, "expenseType").to.exist;

        const request: any = {
          amount: 500,
          dateTime: "2022-06-27T00:06:29.000Z",
          expenseTypeID: expenseType.ID,
          merchantName: "AirFrance",
        };

        let response = await Expenses.create(spToken, request, 200);
        Expect.exists(response?.data?.ID);
        const expenseID = response.data.ID;

        expect(response.data.fields?.travel).to.not.exist;
        expect(response.data.fields?.travel?.isTrip).to.be.undefined;
        expect(response.data.fields?.travel?.travelerID).to.not.exist;

        response = await Expenses.getByID(spToken, expenseID, 200);
        expect(response?.data?.fields?.travel).to.not.exist;
        expect(response?.data?.fields?.travel?.isTrip).to.be.undefined;
        expect(response?.data?.fields?.travel?.travelerID).to.not.exist;

        // const fields = { travel: { isTrip: false } };

        // const updateRequest1 = {
        //   method: "PUT",
        //   url: `/expenses/v3.0/${expenseID}`,
        //   data: { fields },
        // };

        // spToken org does not have the right config yet
        // TODO: when https://centerid.atlassian.net/browse/TRAV-1616
        // response = await Test.callAPI(environment, spToken, updateRequest1);
        // expect(response.data.fields?.travel?.isTrip).to.be.false;
        // expect(response.data.fields?.travel?.travelerID).to.not.exist;

        // response = await Expenses.getByID(spToken, expenseID, 200);
        // expect(response.data.fields?.travel?.isTrip).to.be.false;
        // expect(response.data.fields?.travel?.travelerID).to.not.exist;

        if (isToggled) {
          await toggleToggle({
            orgID: spInfo.orgID,
            userID: spInfo.ID,
            toggle: toggleName,
            enabled: false,
          });
          isToggled = false;
        }
      });

      it("should not attach new booking to expense - check validation", async () => {
        const emptyExpenseID = "";
        await Booking.create(emptyExpenseID, spTravelToken, 400);
        const incorrectExpenseID = "wrong expense ID";
        await Booking.create(incorrectExpenseID, spTravelToken, 404);
      });

      it("should attach new booking to expense", async () => {
        const expenseType = ExpenseTypes.find("Internet Services");
        expect(expenseType, "expenseType").to.exist;

        const createExpenseReq = {
          amount: 500,
          dateTime: "2022-06-27T00:06:29.000Z",
          expenseTypeID: expenseType.ID,
          merchantName: "AirFrance",
        };

        const expense = await Expenses.create(spTravelToken, createExpenseReq, 200);
        lastTravelExpenseID = expense.data.ID;

        // attach new booking with type none
        const bookingResponse = await Booking.create(lastTravelExpenseID, spTravelToken, 200);
        const bookingID = bookingResponse.data.fields.travel.booking.ID;
        expect(bookingID).to.exist;
        expect(bookingResponse.data.fields.travel.booking.type).to.equal("none");
      });

      it("should not update existing booking - check validation", async () => {
        const emptyExpenseID = "";
        await Booking.update(emptyExpenseID, spTravelToken, {}, 400);
        const incorrectExpenseID = "wrong expense ID";
        await Booking.update(incorrectExpenseID, spTravelToken, {}, 500);
        const nullableBody = null;
        await Booking.update(lastTravelExpenseID, spTravelToken, nullableBody, 400);
      });

      it("should update existing booking", async () => {
        const ticketNumber = 111222333;
        const passengerName = "Test Name";
        const issueDate = "2023-05-10";
        const isUnmanaged = false;
        const body = [
          {
            op: "replace",
            path: "/type",
            value: BookingType.airfare,
          },
          {
            op: "add",
            path: "/isUnmanaged",
            value: isUnmanaged,
          },
        ];
        let response = await Booking.update(lastTravelExpenseID, spTravelToken, body, 200);
        expect(response?.data.booking.type).to.equal(BookingType.airfare);
        expect(response?.data.booking.isUnmanaged).to.equal(isUnmanaged);
        const bodyWithAirfareValue = [
          {
            op: "add",
            path: "/airfare/0/ticketNumber",
            value: ticketNumber,
          },
          {
            op: "add",
            path: "/airfare/0/passengerName",
            value: passengerName,
          },
          {
            op: "add",
            path: "/airfare/0/issueDate",
            value: issueDate,
          },
        ];
        response = await Booking.update(
          lastTravelExpenseID,
          spTravelToken,
          bodyWithAirfareValue,
          200,
        );
        expect(response?.data.booking.airfare[0].ticketNumber).to.equal(ticketNumber);
        expect(response?.data.booking.airfare[0].passengerName).to.equal(passengerName);
        expect(response?.data.booking.airfare[0].issueDate).to.equal(issueDate);
      });

      it("should update existing booking if changing type from none on create", async () => {
        const body = [
          {
            op: "replace",
            path: "/type",
            value: BookingType.none,
          },
        ];
        let response = await Booking.update(lastTravelExpenseID, spTravelToken, body, 200);
        const bookingID = response.data.booking.ID;
        expect(bookingID).to.exist;
        expect(response?.data.booking.type).to.equal(BookingType.none);

        response = await Booking.create(lastTravelExpenseID, spTravelToken, 200);
        expect(response?.data.fields.travel.booking.ID).that.equal(bookingID);
      });

      it("should fail if attempt to create booking when existing type airfare", async () => {
        const body = [
          {
            op: "replace",
            path: "/type",
            value: BookingType.airfare,
          },
        ];
        let response = await Booking.update(lastTravelExpenseID, spTravelToken, body, 200);
        const bookingID = response.data.booking.ID;
        expect(bookingID).to.exist;
        expect(response?.data.booking.type).to.equal(BookingType.airfare);

        response = await Booking.create(lastTravelExpenseID, spTravelToken, 400);
        expect(response).to.exist;
        expect(response?.data.errorMessage).to.include("Invalid request");
      });

      it("should fail if attempt to create booking when existing type vehicleRental", async () => {
        const body = [
          {
            op: "replace",
            path: "/type",
            value: BookingType.vehicleRental,
          },
        ];
        let response = await Booking.update(lastTravelExpenseID, spTravelToken, body, 200);
        const bookingID = response.data.booking.ID;
        expect(bookingID).to.exist;
        expect(response?.data.booking.type).to.equal(BookingType.vehicleRental);

        response = await Booking.create(lastTravelExpenseID, spTravelToken, 400);
        expect(response).to.exist;
        expect(response?.data.errorMessage).to.include("Invalid request");
      });

      it("should fail if attempt to create booking when existing type hotel", async () => {
        const body = [
          {
            op: "replace",
            path: "/type",
            value: BookingType.hotel,
          },
        ];
        let response = await Booking.update(lastTravelExpenseID, spTravelToken, body, 200);
        const bookingID = response.data.booking.ID;
        expect(bookingID).to.exist;
        expect(response?.data.booking.type).to.equal(BookingType.hotel);

        response = await Booking.create(lastTravelExpenseID, spTravelToken, 400);
        expect(response).to.exist;
        expect(response?.data.errorMessage).to.include("Invalid request");
      });
    },
  );
});

function expectMapping({
  response,
  mappingID,
  policy,
  expenseType,
  isPersonal,
  costCenter,
  groupID,
}: {
  isPersonal: boolean;
  mappingID: string;
  policy: any;
  response: any;
  costCenter?: any;
  expenseType?: any;
  groupID?: string;
}) {
  expect(response.data.ID).to.equal(mappingID);
  expect(response.data.policyID).to.equal(policy.ID);
  expect(response.data.policyName).to.equal(policy.name);
  expect(response.data.isPersonal).to.equal(isPersonal);

  if (expenseType) expect(response.data.expenseTypeID).to.equal(expenseType.ID);
  else expect(response.data.expenseTypeID).to.not.exist;

  if (costCenter) expect(response.data.costCenterID).to.equal(costCenter.ID);
  else expect(response.data.costCenterID).to.not.exist;

  if (groupID) expect(response.data.groupID).to.equal(groupID);
  else expect(response.data.groupID).to.not.exist;
}

async function getExpenseWithRetry(token: string, expenseID: string, checkResponse): Promise<any> {
  const maxRetry = 4;
  let response = null;
  let isAsExpected = false;

  const startTime = Date.now();
  for (let retryCount = 0; retryCount < maxRetry; retryCount++) {
    // @ts-expect-error TS2322
    response = await Expenses.getByID(token, expenseID, 200);
    // @ts-expect-error TS18047
    isAsExpected = checkResponse(response.data);

    if (isAsExpected) break;
    else {
      const delay = retryCount + 1;
      const jitter = _.random(0.1, 2);
      const waitTime = (delay + jitter) * 1000;
      await Utils.wait(waitTime);
      response = null;
    }
  }

  if (!response) {
    const diff = moment.duration(Date.now() - startTime);
    const ms = diff.asMilliseconds();
    throw new Error(`Giving up on getting expense ${expenseID} after ${ms} ms`);
  }

  return response;
}

async function getValidFlagID() {
  const request = { method: "GET", url: "/flags/v3.0" };
  const response = await Test.callAPI(environment, fmToken, request);
  return response.data.items[0].ID;
}

async function clearDataWithRetry(clearData) {
  const maxAttempts = 3;
  let totalAttempts = 0;

  try {
    await clearData();
    totalAttempts++;
  } catch (e) {
    if (totalAttempts < maxAttempts) {
      console.log("Failed to clear data. Will try again.", { error: e });
      await clearData();
      totalAttempts++;
    } else {
      console.log("Reached maxAttempts. Please check logs to debug.", { error: e });
    }
  }
}

async function toggleToggle({
  orgID,
  userID,
  toggle,
  enabled,
}: {
  enabled: boolean;
  orgID: string;
  toggle: string;
  userID: string;
}) {
  Test.log(`Set toggle ${toggle} - ${enabled} for user ${userID} orgID ${orgID}...`);
  const updateRequest = {
    method: "PATCH",
    url: `/utils/v3.0/toggles/${toggle}/${orgID}/${userID}`,
    data: {
      enabled,
    },
  };
  const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
  const response = await Test.callAPI(environment, crToken, updateRequest);
  expect(response.status).to.equal(204);
}
