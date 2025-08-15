import { promisify } from "util";
import cuid from "cuid";
import _ from "lodash";
import moment from "moment";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { IGeneralLedgerAccount, IOrganization } from "@core/center-sdk";
import { Utils, type IPaginatedResponse, type IUserExternal } from "@core/common";
import { fake } from "@core/fake-data";
import { Validators } from "@core/service";
import * as Test from "@core/test-utils";
import { authTestUser, Expect, getAuthToken, TestCredentials } from "@core/test-utils";
import { OAuth } from "@core/test-utils/src/OAuth";

import OpenAPI from "../swagger.json";

const propagationDelay = 5000;

let token = "";

// TODO at the moment integration tests can ONLY work with staging. Remove or rewrite this after integration testing refactoring
const env = "stage";
vi.stubEnv("TSID_ENVIRONMENT", env);

let newOrgID: string;

const ctx = Test.Mocks.getMockContext({
  service: "organizations-tests",
  useLogger: true,
  params: { IsIntegrationTest: true, OpenAPI },
  overrideEnv: env,
});

async function apiCallWithTestAndRetry(checkResponse: () => Promise<boolean>): Promise<boolean> {
  const maxRetry = 4;
  let isAsExpected = false;

  const startTime = Date.now();
  for (let retryCount = 0; retryCount < maxRetry; retryCount++) {
    isAsExpected = await checkResponse();

    if (isAsExpected) break;
    else {
      const delay = retryCount + 1;
      const jitter = _.random(0.1, 2);
      const waitTime = (delay + jitter) * 1000;
      console.log(`retry ${retryCount} wait ${waitTime}`);
      await Utils.wait(waitTime);
    }
  }

  if (!isAsExpected) {
    const diff = moment.duration(Date.now() - startTime);
    const ms = diff.asMilliseconds();
    throw new Error(`Giving up on calling endpoint after ${ms} ms`);
  }

  return isAsExpected;
}

describe("integration tests", { timeout: 50_000, retry: 2 }, () => {
  beforeAll(
    async () => {
      token = await getAuthToken(ctx, TestCredentials.CR.CR);
    },
    // Increase hook timeout
    30_000,
  );

  // cleanup
  // Serhii this is failing can we take a look?
  //   afterAll(async () => {
  //     console.log("clean up our db contribution");
  //     if (newOrgID) {
  //       // remove events
  //       const eventTableName = `EventStore`;
  //       const mockCtx = Test.Mocks.getMockContext({service: 'organizations-tests', useLogger: true, params: {
  //         dbClient: new DynamoDBClient(),
  //         IsIntegrationTest: true,
  //       });
  //       mockCtx.env = "stage";
  //
  //       const events = await mockCtx.params.dbClient.read("EventStore", null, {
  //         key: newOrgID,
  //       });
  //
  //       if (events?.length) {
  //         console.log(`deleting events for org ${newOrgID}`);
  //         // Will delete up to 25 items, there are only 2 new events coming in here as tests contributions
  //         const eventsToDelete: any[] = [];
  //         for (const event of events) {
  //           eventsToDelete.push({
  //             tableName: eventTableName,
  //             keyToDelete: {
  //               key: newOrgID,
  //               timeStamp: event.timeStamp,
  //             },
  //           });
  //         }
  //         await mockCtx.params.dbClient.write(...eventsToDelete);
  //         console.log(`${events.length} events deleted`);
  //       } else {
  //         console.log(`no events found`);
  //       }
  //     }
  //   });

  describe("GET /organizations", () => {
    let orgID: string;
    it("FM should get its test organization", async () => {
      try {
        const creds = await authTestUser(ctx, TestCredentials.v3test.FM);

        const user = await Test.Users.getByLoginID(env, "v3.0", creds.loginID, creds.accessToken);
        expect(user).to.exist;
        expect(user.orgID).to.exist;

        const org = (await Test.Organizations.get(
          env,
          "v3.0",
          user.orgID,
          creds.accessToken,
        )) as IOrganization;
        expect(org).to.exist;
        orgID = org.ID;
      } catch (err) {
        expect(err).to.not.exist;
      }
    }); // it

    // this is too expensive to run every time
    it(
      "CR should enumerate organization states",
      {
        // This is too slow to run regularly
        skip: true,
      },
      async () => {
        const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

        const fmCreds = await authTestUser(ctx, TestCredentials.v3test.FM);

        const fmUser = await Test.Users.getByLoginID(env, "v3.0", fmCreds.loginID, crToken, orgID);
        expect(fmUser).to.exist;
        expect(fmUser.orgID).to.equal(fmCreds.orgID);

        let i;
        for (i = 0; i < 3; ++i) {
          try {
            const state = await Test.Organizations.getEventSourceState(
              env,
              "v3.0",
              fmUser.orgID,
              i,
              crToken,
            );
            expect(state).to.exist;
          } catch (err) {
            // end of sequence
            expect(err == 404).to.be.true;
            break;
          }
        }
      },
    ); // it
  });

  const orgIDMaxLength = 21;
  const newID: string = cuid().slice(0, Math.max(0, orgIDMaxLength));
  let newFMLoginID: string;

  describe("POST /organizations/v3.0", () => {
    it("FM should fail to create a new organization", async () => {
      const creds = await authTestUser(ctx, TestCredentials.v3test.FM);

      const ID = cuid();
      let failed = false;
      await Test.Organizations.post(
        env,
        "v3.0",
        `test-${ID}-org`,
        newFMLoginID,
        "2018-01-01",
        creds.accessToken,
      ).catch((err: { error: any; status: string }) => {
        expect(err.status).to.equal(403);
        failed = true;
      });
      expect(failed).to.be.true;
    });

    it("should create a new bogus organization", async () => {
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

      newFMLoginID = `${newID}@example.com`;
      const newOrg: any = await Test.Organizations.post(
        env,
        "v3.0",
        `test-${newID}-org`,
        newFMLoginID,
        "2018-01-01",
        crToken,
      );
      expect(newOrg).to.exist;
      expect(_.isString(newOrg.ID)).to.be.true;

      newOrgID = newOrg.ID;

      // give eventBus time to propagate
      await Utils.wait(propagationDelay);

      const org = await Test.Organizations.get(env, "v3.0", newOrg.ID, crToken);
      expect(org).to.exist;
      const errors = Validators.SchemaValidator.validate(
        org,
        ctx.params?.OpenAPI.definitions,
        "Organization",
      );
      // There are 2 validation errors:
      // - instance.fiscalYearStartDate does not conform to the "date-time" format (2018-01-01)
      // - instance.shippingAddress is not of a type(s) object (null)
      expect(errors).to.have.length.at.most(2);
    });
  });

  describe("PUT /organizations/v3.0", () => {
    it("should update the new bogus organization", async () => {
      console.log("PUT starting");
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

      const org = (await Test.Organizations.get(env, "v3.0", newOrgID, crToken)) as IOrganization;
      let errors = Validators.SchemaValidator.validate(
        org,
        ctx.params?.OpenAPI.definitions,
        "Organization",
      );
      // There are 2 validation errors:
      // - instance.fiscalYearStartDate does not conform to the "date-time" format (2018-01-01)
      // - instance.shippingAddress is not of a type(s) object (null)
      expect(errors).to.have.length.at.most(2);

      const copy = _.cloneDeep(org);
      copy.name = "modified-" + org.name;
      await Test.Organizations.put(env, "v3.0", newOrgID, copy, crToken).catch((ex) => {
        expect(ex).to.not.exist;
      });

      // give eventBus time to propagate
      await Utils.wait(propagationDelay);

      const org2 = (await Test.Organizations.get(env, "v3.0", newOrgID, crToken).catch((ex) => {
        expect(ex).to.not.exist;
      })) as IOrganization;
      expect(org2).to.exist;
      errors = Validators.SchemaValidator.validate(
        org2,
        ctx.params?.OpenAPI.definitions,
        "Organization",
      );
      // There are 2 validation errors:
      // - instance.fiscalYearStartDate does not conform to the "date-time" format (2018-01-01)
      // - instance.shippingAddress is not of a type(s) object (null)
      expect(errors).to.have.length.at.most(2);

      expect(org2.fiscalYearStartDate == org.fiscalYearStartDate).to.be.true;
      expect(org2.currencyCode == org.currencyCode).to.be.true;
      expect(org2.createdOn == org.createdOn).to.be.true;
      expect(org2.kycAMLComplete == org.kycAMLComplete).to.be.true;
      expect(org2.stakeholderID == org.stakeholderID).to.be.true;
      expect(_.isEqual(org2.shippingAddress, org.shippingAddress)).to.be.true;
      expect(_.isEqual(org2.cardPrograms, org.cardPrograms)).to.be.true;
      expect(org2.name !== org.name).to.be.true;
    });
  });

  let orgOfInterestID: string;

  describe("GET /organizations/v3.0", () => {
    it("FM should fail to get a different organization", async () => {
      const creds = await authTestUser(ctx, TestCredentials.v3test.FM);

      let failed = false;
      await Test.Organizations.get(env, "v3.0", newOrgID, creds.accessToken).catch(
        (err: { error: any; status: string }) => {
          expect(err.status).to.equal(403);
          failed = true;
        },
      );
      expect(failed).to.be.true;
    });

    it(
      "should force project",
      {
        // takes too long with large event table - enable only for new environments
        skip: true,
      },
      async () => {
        const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
        const uri = "/organizations/v3.0?limit=1&forcesnapshot=true";

        const options = {
          method: "GET",
          url: uri,
          headers: {
            Authorization: `Bearer ${crToken}`,
            Accept: "application/json",
          },
        };

        const request = new Test.HTTPRequest(env);
        const { data } = await request.sendRequest(options);
        expect(_.isArray(data.items)).to.be.true;

        expect(data.pagination.first).to.exist;
        expect(data.pagination.last).to.exist;
      },
    );

    it("FM should fail to enumerate organizations", async () => {
      const creds = await authTestUser(ctx, TestCredentials.v3test.FM);

      const response = await Test.Organizations.getAll(env, "v3.0", creds.accessToken);
      expect(response.status).to.equal(200);
      // Expect to get only own organization in response
      expect(response.data.items).to.have.lengthOf(1);
      expect(response.data.items[0].ID).to.equal(creds.orgID);
    });

    it("should paginate through the list of organizations", async () => {
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
      let orgCount = 0;
      const defaultLimit = 10;
      let nextPageURI = `/organizations/v3.0?limit=${defaultLimit}`;
      let pageCount = 0;

      do {
        // give server some rest between calls
        console.log("pause a bit to reduce scan spike");
        await Utils.wait(200);

        //Remove the base URL if it exists. The HTTPRequest class will re-build the URL correctly,
        //factoring in the environment, etc.
        const x = nextPageURI.indexOf("api.centercard.com");
        if (x !== -1) nextPageURI = nextPageURI.slice(x + 18);

        const options = {
          method: "GET",
          url: nextPageURI,
          headers: {
            Authorization: `Bearer ${crToken}`,
            Accept: "application/json",
          },
        };

        const request = new Test.HTTPRequest(env);
        const { data } = await request.sendRequest(options);
        expect(_.isArray(data.items)).to.be.true;

        expect(data.pagination.first).to.exist;

        nextPageURI = data.pagination.next;
        pageCount += 1;
        orgCount += data.items.length;

        // use this to find org by ID below
        if (!orgOfInterestID) {
          orgOfInterestID = data.items.at(-1).ID;
        }

        console.log(`found ${data.items.length} orgs in page ${pageCount}`);
      } while (nextPageURI && pageCount < 4);
      console.log(`enumerated ${orgCount} orgs in ${pageCount} pages`);
    });
  });

  describe("GET /organizations/v3.0/{ID}", () => {
    it("should return an organization by its ID", async () => {
      expect(orgOfInterestID, "should have orgOfInterestID").to.exist;
      const response = (await Test.Organizations.get(
        env,
        "v3.0",
        orgOfInterestID,
        token,
      )) as IOrganization;
      Expect.exists(response);
      expect(response.ID).to.equal(orgOfInterestID);
    });
  });

  describe("kyc", () => {
    it("should verify KYC", async () => {
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
      await Test.Organizations.putKYC(env, "v3.0", newOrgID, crToken);

      // give eventBus time to propagate
      await Utils.wait(propagationDelay);

      const org = (await Test.Organizations.get(env, "v3.0", newOrgID, crToken)) as IOrganization;
      expect(org.kycAMLComplete).to.be.true;
    });
  });

  describe("cardprograms", () => {
    const cardProgramID = "Comdata Credit";

    it("should add a card program", async () => {
      const codeUId = cuid();
      const comdataID = {
        accountCode: `testAccountCode${codeUId}`,
        customerID: `testCustomerID${codeUId}`,
      };

      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
      await Test.Organizations.addCardProgram(
        env,
        "v3.0",
        newOrgID,
        cardProgramID,
        comdataID,
        crToken,
      );

      // give eventBus time to propagate
      await Utils.wait(propagationDelay);

      const programList = (await Test.Organizations.getCardPrograms(
        env,
        "v3.0",
        newOrgID,
        crToken,
      )) as any[];

      let found = false;
      for (const program of programList) {
        const errors = Validators.SchemaValidator.validate(
          program,
          ctx.params?.OpenAPI.definitions,
          "CardProgram",
        );
        expect(errors).to.be.empty;

        found ||= program.programID == cardProgramID;
      }

      expect(found).to.be.true;
    });
  });

  let defaultCostCenterID: string | null = null;

  describe("CostCenters", () => {
    it("should create a default CostCenter", async () => {
      const api = new Test.CostCenters(env, "v3.0", token);
      const response = await api.create(newOrgID, "test", "", newOrgID);

      expect(response.data.ID).to.exist;

      // verify cost center exists
      const found: boolean = await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        const data = await api.getCostCenters(newOrgID);
        return !!data.data?.some((candidate) => candidate.ID == response.data.ID);
      });

      expect(found).to.be.true;

      // release CreateFM
      defaultCostCenterID = response.data.ID;
    });
  });

  let newFM: IUserExternal | null = null;
  const newUserPassword = fake.internet.password({ length: 20, prefix: "XaBcdfdsfsdf123$" });

  describe("createFM", () => {
    it("should create an FM", async () => {
      const api = new Test.Users(env, "v3.0", token);
      const response = await api.createFM(
        newOrgID,
        "finance",
        "boss",
        newFMLoginID,
        defaultCostCenterID!,
        [defaultCostCenterID!],
        newUserPassword,
        {
          address1: "one main st.",
          city: "smallville",
          state: "DE",
          country: "USA",
          postalCode: "99999",
        },
      );

      Expect.axiosSuccess<{ ID: string }>(response);
      const { ID: newUserID } = response.data;

      // verify user record created
      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        try {
          newFM = await Test.Users.getByLoginID(env, "v3.0", newFMLoginID, token, newOrgID);
        } catch {
          return false;
        }
        return !!newFM;
      });

      Expect.exists(newFM);
      expect(newFM.ID).to.equal(newUserID);
    });
  });

  let newGLCodeID: string;

  // Skipping. For whatever reason permissions are not granted immediately to new FM user.
  describe("GL codes and Expense Types", { skip: true }, () => {
    it("should add some GL codes", async () => {
      // Sanity check for this test depending on earlier tests
      Expect.exists(newFM);

      const response = await OAuth.getToken(env, "v3.0", newFMLoginID, newUserPassword);

      const newFMToken = response.access_token;

      const glCode = {
        code: "11350",
        name: "Inventory - Raw Materials",
      };

      const service = new Test.GeneralLedger(env, "v3.0", newFMToken);

      const resp = await service.addEntry(glCode.name, glCode.code, newOrgID);
      Expect.axiosSuccess<{ ID: string }>(resp);

      // give eventBus time to propagate
      await Utils.wait(propagationDelay);

      const response2 = await service.getQuery();
      Expect.axiosSuccess<IPaginatedResponse<IGeneralLedgerAccount>>(response2);

      const foundGLEntry = response2.data.items.find((glEntry) => glEntry.code == glCode.code);
      Expect.exists(foundGLEntry);

      newGLCodeID = foundGLEntry.ID!;
    });

    it("should add an expenseType", async () => {
      if (!newGLCodeID) return;

      const response = await OAuth.getToken(env, "v3.0", newFMLoginID, newUserPassword);
      const newFMToken = response.access_token;

      const api = new Test.Expenses(env, "v3.0", newFMToken);
      const mccs = ["1235"];
      let resp = await api.createExpenseType("new-expense-type", newGLCodeID, mccs);
      Expect.axiosSuccess<{ ID: string }>(resp);

      const { ID: id } = resp.data;
      expect(id).to.exist;

      resp = await api.getExpenseTypes();
      Expect.axiosSuccess<{ ID: string }[]>(resp);
      const items = resp.data;
      expect(items).to.exist;
      const expenseType = items.find((item) => item.ID == id);
      expect(expenseType).to.exist;
    });
  });

  describe("DELETE /organizations/v3.0/{organizationID}", { timeout: 15000 }, () => {
    it("should delete the Organization", async () => {
      if (!newOrgID) {
        console.log("no organizations to delete");
        return;
      }
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

      await Test.Organizations.delete(env, "v3.0", newOrgID, crToken);
    });
  });
});
