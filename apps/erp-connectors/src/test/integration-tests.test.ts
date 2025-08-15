import URL from "url";
import AWS from "aws-sdk";
import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Services, Time, Utils } from "@core/common";
import * as Test from "@core/test-utils";
import { authTestUser, Mocks, TestCredentials } from "@core/test-utils";

import { API } from "../lib/api";
import { State } from "../lib/connectors/base/State";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    IsIntegrationTest: true,
  },
  overrideEnv: environment,
});

let users;

//import { MockServiceRequest } from "./MockServiceRequest";
const { UnitTestRequest } = Mocks;
async function callLocal(token, options) {
  const callCtx = Mocks.getMockContext({
    service: "erp-connectors-tests",
    useLogger: true,
    params: {
      IsIntegrationTest: true,
      LambdaServiceRequest: Services.LambdaServiceRequest,
      S3: AWS.S3,
      SecretsManager: AWS.SecretsManager,
      SNS: AWS.SNS,
    },
  });
  Test.Expect.exists(callCtx.params);

  const api = new API(callCtx.params);

  const keys = Object.keys(users);
  for (const key of keys) {
    const user = _.get(users, key);
    if (_.get(user, "accessToken") === token) {
      callCtx.user.ID = user.ID;
      callCtx.user.loginID = user.loginID;
      callCtx.user.orgID = user.orgID;
      callCtx.mergeParams({
        LambdaServiceRequest: Services.LambdaServiceRequest,
        SecretsManager: AWS.SecretsManager,
      });
      _.set(callCtx, "user.roles", ["SP", "FM"]);

      return await UnitTestRequest.callAPI(api, options, callCtx);
    }
  }

  throw new Error("No user with specified access token.");
}

describe(
  "ERP Connector Integration Tests",
  {
    // @FIXME Many of these tests fail with `500` errors from the server. (They have been skipped since before the move to core)
    skip: true,
    timeout: 30_000,
    retry: 2,
  },
  () => {
    beforeAll(async () => {
      Test.log(`Test environment is ${environment}.`);
      users = {
        financeManager: await authTestUser(ctx, TestCredentials.v3test.FM),
        spender: await authTestUser(ctx, TestCredentials.v3test.SP3),
      };
    }, 30000);

    describe("All Connector Types", () => {
      describe("GET /v3.0", () => {
        it.skip("should not return 200 when called by a spender", async () => {
          const response = await Test.callAPI(environment, users.spender.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/",
          });
          expect(response?.status).to.not.equal(200);
        });

        it("should return 200 and a list of available connectors when called by an FM", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.length).to.exist;
        });
      });

      describe("GET /v3.0/oauth2/{path}", () => {
        it("should return 404 when {path} is not 'callback'", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/oauth2/missingpage?realmId=foo&state=bar",
          });

          expect(response.status).to.equal(404);
          expect(response.data.errorMessage).to.equal("Not found.");
        });
      });

      describe("GET /v3.0/authorizationurl", () => {
        it("should return 400 when missing the url query parameter", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/authorizationurl?connectortype=quickbooks",
          });

          expect(response.status).to.equal(400);
          expect(response.data.errorMessage).to.equal(
            "Invalid request. Missing url query parameter.",
          );
        });

        it("should return 400 when missing the connectortype query parameter", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/authorizationurl?url=http://localhost",
          });

          expect(response.status).to.equal(400);
          expect(response.data.errorMessage).to.equal(
            "Invalid request. Missing connectortype query parameter.",
          );
        });

        it("should return 200 and a auth URL when a value is passed in the url query param", async () => {
          const landingPageURL = "http://localhost";

          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: `/erpconnectors/v3.0/authorizationurl?connectortype=quickbooks&url=${encodeURI(
              landingPageURL,
            )}`,
          });

          expect(response.status).to.equal(200);
          expect(response.data.URL).to.exist;

          const authURL = response.data.URL;

          const { state } = URL.parse(authURL, true).query;
          // @ts-expect-error TS2345
          const stateValues = State.parse(state);

          expect(stateValues.orgID).to.exist;
          expect(stateValues.connectorType).to.equal("quickbooks");
          expect(stateValues.antiForgeryToken).to.exist;
          expect(stateValues.landingPageURL).to.equal(landingPageURL);
        });
      });

      describe("GET /v3.0/oauth2/callback", () => {
        it("should return 400 when missing the code query parameter", async () => {
          const orgID = Buffer.from(users.financeManager.orgID).toString("base64");
          const connectorType = Buffer.from("quickbooks").toString("base64");
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: `/erpconnectors/v3.0/oauth2/callback?realmId=foo&state=${orgID}:${connectorType}:bar:baz`,
          });

          expect(response.status).to.equal(400);
          expect(response.data.errorMessage).to.equal(
            "Invalid request. Missing code query parameter.",
          );
        });

        it("should return 400 when missing the state query parameter", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/oauth2/callback?code=foo&realmId=bar",
          });

          expect(response.status).to.equal(400);
          expect(response.data.errorMessage).to.equal(
            "Invalid request. Missing state query parameter.",
          );
        });
      });

      describe("GET /v3.0/changelist", () => {
        it("should return 400 when fromdate query param is not passed", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/changelist?todate=2020-04-01&postingdate=2020-04-15",
          });
          expect(response?.status).to.equal(400);
          expect(response?.data.errorMessage).to.equal("Invalid request. Missing fromdate.");
        });

        it("should return 400 when todate query param is not passed", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/changelist?fromdate=2020-04-01&postingdate=2020-04-15",
          });
          expect(response?.status).to.equal(400);
          expect(response?.data.errorMessage).to.equal("Invalid request. Missing todate.");
        });

        it("should return 400 when todate is before fromdate", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/changelist?fromdate=2020-04-01&todate=2020-01-01&postingdate=2020-04-15",
          });
          expect(response?.status).to.equal(400);
          expect(response?.data.errorMessage).to.equal(
            "Invalid request. todate must be after fromdate.",
          );
        });

        it("should return 200 when request is valid but no expenses exist for the specified date range", async () => {
          const fromDate = new Date("2020-01-01").toISOString();
          const postingDate = new Date("2020-01-02").toISOString();

          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: `/erpconnectors/v3.0/changelist?fromdate=${fromDate}&todate=${postingDate}&postingdate=${postingDate}`,
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.total).to.exist;
          expect(response?.data.changeSets).to.exist;
          expect(response?.data.changeSets.length).to.exist;
          expect(response?.data.changeSets.length).to.equal(0);
        });

        it("should return 200 when request is valid", async () => {
          const fromDate = new Date("2020-01-01").toISOString();
          const postingDate = Time.now();

          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: `/erpconnectors/v3.0/changelist?fromdate=${fromDate}&todate=${postingDate}&postingdate=${postingDate}`,
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.total).to.exist;
          expect(response?.data.changeSets).to.exist;
          expect(response?.data.changeSets.length).to.exist;
          expect(response?.data.changeSets.length).to.not.equal(-1);
        });
      });

      describe("POST /v3.0/changeset", () => {
        it("should return 400 when expenseID is missing", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "POST",
            url: "/erpconnectors/v3.0/changeset",
            data: {
              target: "system",
              entityType: "journalEntry",
              data: {
                ID: Utils.newID(),
              },
            },
          });
          expect(response.status).to.equal(400);
          expect(response.data.errorMessage).to.equal(
            'Invalid request. instance requires property "expenseID"',
          );
        });

        it("should execute a changeset", async () => {
          const fromDate = new Date("2020-01-01").toISOString();
          const postingDate = Time.now();

          let response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: `/erpconnectors/v3.0/changelist?fromdate=${fromDate}&todate=${postingDate}&postingdate=${postingDate}`,
          });
          expect(response?.status).to.equal(200);
          expect(response?.data.total).to.exist;
          expect(response?.data.changeSets).to.exist;

          const { changeSets } = response?.data ?? {};

          expect(changeSets.length).to.exist;
          expect(changeSets.length).to.not.equal(-1);

          if (changeSets.length !== 0) {
            for (const changeSet of changeSets) {
              if (changeSet.errors.length === 0) {
                response = await Test.callAPI(environment, users.financeManager.accessToken, {
                  method: "POST",
                  url: "/erpconnectors/v3.0/changeset",
                  data: changeSet,
                });
                expect(response?.status).to.equal(204);
              }
            }
          }
        });

        it.skip("LOCAL API CALLS: should execute a changeset", async () => {
          const fromDate = new Date("2020-01-01").toISOString();
          const postingDate = Time.now();

          let response = await callLocal(users.financeManager.accessToken, {
            httpMethod: "GET",
            url: "/v3.0/changelist",
            queryParams: {
              fromdate: fromDate,
              todate: postingDate,
              postingdate: postingDate,
            },
          });

          expect(response.statusCode).to.equal(200);
          expect(response.body.total).to.exist;
          expect(response.body.changeSets).to.exist;

          const { changeSets } = response.body;

          expect(changeSets.length).to.exist;
          expect(changeSets.length).to.not.equal(-1);

          if (changeSets.length > 0) {
            for (const changeSet of changeSets) {
              if (changeSet.errors.length === 0) {
                response = await callLocal(users.financeManager.accessToken, {
                  httpMethod: "POST",
                  url: "/v3.0/changeset",
                  body: changeSet,
                });
                expect(response.statusCode).to.equal(204);
              }
            }

            //Show the expense for each changeset to make sure it got updated..
            // for (let i = 0; i < changeSets.length; i++) {
            // 	response = await Test.callAPI(environment, users.financeManager.accessToken, {
            // 		method: "GET",
            // 		url: `/expenses/v3.0/${changeSets[i].expenseID}`
            // 	});
            // }
          }
        });

        it.skip("LOCAL API CALLS: should execute a changeset for expense creation", async () => {
          const postingDate = Time.now();

          const changeSet = {
            expenseID: "a2fbfb7c-c5b5-408b-939e-4a6ef8195e6e",
            changes: [
              {
                target: "ERP",
                entityType: null,
                data: {
                  amount: 0,
                  expenseAccount: {
                    externalID: "35",
                    name: "Checking",
                  },
                  isOOP: false,
                  isPersonal: false,
                  merchantName: "Test Merchant",
                  paymentAccount: {
                    externalID: "35",
                    name: "Checking",
                  },
                  postingDate,
                  spender: {
                    ID: "5e710dbab2de670cf1b86d77",
                    name: "Finance Manager",
                  },
                  transactionDate: "2020-05-22T02:49:33.674Z",
                },
              },
            ],
            errors: [],
          };

          // @ts-expect-error TS2532
          changeSet.changes[0].entityType = "journalEntry";
          // @ts-expect-error TS2532
          changeSet.changes[0].data.amount = 2005;
          // @ts-expect-error TS2532
          changeSet.changes[0].data.isOOP = true;
          // @ts-expect-error TS2532
          changeSet.changes[0].data.isPersonal = false;

          let response = await callLocal(users.financeManager.accessToken, {
            httpMethod: "POST",
            url: "/v3.0/changeset",
            body: changeSet,
          });
          expect(response.statusCode).to.equal(204);

          const changeSet2 = {
            expenseID: "72cb7439-a27d-4c11-818a-6f20c9f0e2a7",
            changes: [
              {
                target: "ERP",
                entityType: null,
                data: {
                  amount: 0,
                  expenseAccount: {
                    externalID: "10",
                    name: "Dues & Subscriptions",
                  },
                  isOOP: true,
                  isPersonal: false,
                  merchantName: "& PIZZA IAD",
                  paymentAccount: {
                    externalID: "35",
                    name: "Checking",
                  },
                  postingDate,
                  spender: {
                    ID: "5e710dbab2de670cf1b86d77",
                    name: "Finance Manager",
                  },
                  transactionDate: "2020-05-17T05:39:26.000Z",
                },
              },
            ],
            errors: [],
          };

          // @ts-expect-error TS2532
          changeSet2.changes[0].entityType = "journalEntry";
          // @ts-expect-error TS2532
          changeSet2.changes[0].data.amount = 1011;
          // @ts-expect-error TS2532
          changeSet2.changes[0].data.isOOP = true;
          // @ts-expect-error TS2532
          changeSet2.changes[0].data.isPersonal = false;

          response = await callLocal(users.financeManager.accessToken, {
            httpMethod: "POST",
            url: "/v3.0/changeset",
            body: changeSet2,
          });
          expect(response.statusCode).to.equal(204);
        });
      });
    });

    describe.skip("QuickBooks Online", () => {
      describe("GET /v3.0/accounts", () => {
        it("should return 200 and a list of accounts when called by an FM", async () => {
          let response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.length).to.exist;

          const connector = _.find(response?.data, ({ type }: Record<string, unknown>) => {
            return type === "quickbooks";
          });
          if (!connector.connected) {
            Test.log("No connected connector. Skipping.");
            return;
          }

          response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/accounts",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.length).to.be.greaterThan(0);
          response?.data.forEach((account) => {
            expect(account.ID).to.exist;
            expect(account.name).to.exist;
            expect(account.type).to.exist;
          });
        });
      });

      describe("GET /v3.0/oauth2/callback", () => {
        it.skip("should return 400 when missing the realmId query parameter", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/oauth2/callback?code=foo&state=bar",
          });

          expect(response?.status).to.equal(400);
          expect(response?.data.errorMessage).to.equal(
            "Invalid request. Missing realmId query parameter.",
          );
        });
      });

      describe("GET /v3.0/configuration", () => {
        it("should return 200 and the configuration when called by an FM", async () => {
          const response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/configuration",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.exportSettings).to.exist;
          expect(response?.data.importSettings).to.exist;
        });
      });

      describe("GET /v3.0/costcenters", () => {
        it("should return 200 and a list of org units when called by an FM", async () => {
          let response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.length).to.exist;

          const connector = _.find(response?.data, (_connector: Record<string, unknown>) => {
            return _connector.type === "quickbooks";
          });
          if (!connector.connected) {
            Test.log("No connected connector. Skipping.");
            return;
          }

          response = await Test.callAPI(environment, users.financeManager.accessToken, {
            method: "GET",
            url: "/erpconnectors/v3.0/costcenters",
          });

          expect(response?.status).to.equal(200);
          expect(response?.data.length).to.be.greaterThan(0);
          response?.data.forEach((account) => {
            expect(account.ID).to.exist;
            expect(account.name).to.exist;
          });
        });
      });
    });
  },
);
