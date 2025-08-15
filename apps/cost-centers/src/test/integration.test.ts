import _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Utils, type IUser, type IUserExternal } from "@core/common";
import * as Test from "@core/test-utils";
import {
  authTestUser,
  getAuthToken,
  TestCredentials,
  type TTestAuth,
} from "@core/test-utils/src/Credentials";

import type { ICostCenter } from "../Types";

const environment = "stage"; // ignore process.env.TSID_ENVIRONMENT; tests only work in staging
const ctx = Test.Mocks.getMockContext({
  service: "cost-centers-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

let fmAccessToken: string;
let sp: IUserExternal;

describe("CostCenters 3.0", { timeout: 20_000, retry: 2 }, () => {
  let spCreds: TTestAuth;
  beforeAll(async () => {
    fmAccessToken = await getAuthToken(ctx, TestCredentials.v3test.FM);
    spCreds = await authTestUser(ctx, TestCredentials.v3test.SP);

    sp = await Test.Users.getByLoginID(environment, "v3.0", spCreds.loginID, fmAccessToken);
  }, 20_000);

  describe("POST /costcenters/v3.0", () => {
    it("should not create a new root", async () => {
      const request1 = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request1);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const root = _.find(response?.data, (costCenter) => !costCenter.parentID);

      const request2 = {
        method: "POST",
        url: "/costcenters/v3.0",
        data: {
          name: "New Root",
        },
      };

      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      if (root) {
        Test.log("Correctly failed to create duplicate root");
        expect(response2?.status).to.equal(400);
        expect(response2?.data.errorMessage).to.equal("Invalid request. Root already exists.");
      } else {
        Test.log("new root created");
        expect(response2?.status).to.equal(200);
      }
    });

    it("should not create a duplicate child cost center", async () => {
      const request1 = {
        method: "GET",
        url: "/costcenters/v3.0",
      };
      const response = await Test.callAPI(environment, fmAccessToken, request1);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const root = _.find(response?.data, (costCenter) => !costCenter.parentID);

      const request2 = {
        method: "POST",
        url: "/costcenters/v3.0",
        data: {
          name: "Integration Test CC",
          parentID: root.ID,
        },
      };

      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      expect(response2?.status).to.equal(400);
    });
  });

  describe("GET /costcenters/v3.0", () => {
    it("should return a non-paginated response with archived costcenters", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0?includeSpenders=true",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      let archiveFound = false;
      response?.data.forEach((costCenter) => {
        expect(costCenter.ID).to.exist;
        expect(costCenter.name).to.exist;
        expect(costCenter.spenders).to.exist;
        if (costCenter.archived) archiveFound = true;
      });
      expect(archiveFound).to.be.true;
    });
  });

  describe("GET /costcenters/v3.0", () => {
    it("should return a non-paginated response with NO archived costcenters", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0?includeSpenders=true&archived=false",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      let archiveFound = false;
      response?.data.forEach((costCenter) => {
        expect(costCenter.ID).to.exist;
        expect(costCenter.name).to.exist;
        expect(costCenter.archived).to.be.false;
        expect(costCenter.spenders).to.exist;
        if (costCenter.archived) archiveFound = true;
      });
      expect(archiveFound).to.be.false;
    });
  });

  describe("GET /costcenters/v3.0/me", () => {
    it("should return a non-paginated response", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0/me",
      };

      const response = await Test.callAPI(environment, spCreds.accessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      response?.data.forEach((costCenter) => {
        expect(costCenter.ID).to.exist;
        expect(costCenter.name).to.exist;
        expect(costCenter.archived).to.be.false;
        expect(costCenter.spenders).to.exist;
      });
    });
  });

  describe("GET /costcenters/v3.0/{costCenterID}", { timeout: 30000 }, () => {
    it("should return 404 when the cost center doesn't exist", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0/dee11d4e-63c6-4d90-983c-5c9f1e79e96c",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(404);
      expect(response?.data.errorMessage).to.equal("Not found.");
    });
  });

  describe("DELETE /costcenters/v3.0/{costCenterID}", () => {
    it("should return 204 when the cost center doesn't exist", async () => {
      const request = {
        method: "DELETE",
        url: "/costcenters/v3.0/dee11d4e-63c6-4d90-983c-5c9f1e79e96c",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(204);
      expect(response?.data).to.be.empty;
    });
  });

  const childNames = ["New Child", "Extra Child"];

  describe("POST /costcenters/v3.0", () => {
    it("should create a child", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const costCenters = response?.data as ICostCenter[];
      const root: ICostCenter | undefined = _.find(
        costCenters,
        ({ parentID }: ICostCenter) => !parentID,
      );

      const children = _.filter(
        response?.data,
        ({ parentID }: ICostCenter) => parentID == root?.ID,
      ) as ICostCenter[];

      if (root && children) {
        // ensure each child is created
        const costCenterAPI = new Test.CostCenters(environment, "v3.0", fmAccessToken);

        for (const childName of childNames) {
          const child = children.find((costCenter: ICostCenter) => costCenter.name == childName);
          if (!child) {
            const response2 = await costCenterAPI.create(childName, null, root.ID);
            expect(response2.status).to.equal(200);
          }
        }
      } else {
        Test.log("child already exist - skipping");
      }
    });

    it("should fail to create a cost center when the specified parent doesn't exist", async () => {
      const request = {
        method: "POST",
        url: "/costcenters/v3.0",
        data: {
          name: "Test Cost Center",
          parentCostCenterID: Utils.newID(), // Guaranteed to not exist.
        },
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(400);
      expect(response?.data.errorMessage).to.equal(
        "Invalid request. Parent cost center does not exist.",
      );
    });

    it("should fail to create a duplicate cost center", async () => {
      let request = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const child = _.find(response?.data, ({ parentID }) => parentID);

      if (child) {
        request = {
          method: "POST",
          url: "/costcenters/v3.0",
        };

        request["data"] = {
          name: child.name,
          externalID: child.externalID,
          parentCostCenterID: child.parentID,
        };

        Test.log("Child node found. Attempting to duplicate...");
        const response2 = await Test.callAPI(environment, fmAccessToken, request);
        expect(response2?.status).to.equal(400);
        expect(response2?.data.errorMessage).to.equal(
          "Invalid request. The specified cost center already exists.",
        );
      } else {
        //No root cost center found.
      }
    });
  });

  describe("PATCH /costcenters/3.0/{costCenterID}", { timeout: 30000 }, () => {
    const createdCostCenterIDs: string[] = [];

    afterAll(async () => {
      const costCenterAPI = new Test.CostCenters(environment, "v3.0", fmAccessToken);
      for (const costCenterID of createdCostCenterIDs) {
        await costCenterAPI.delete(costCenterID);
      }
    });

    it("should update parentID when given either a parentCostCenterID or a parentID", async () => {
      const costCenterAPI = new Test.CostCenters(environment, "v3.0", fmAccessToken);

      let response = await costCenterAPI.getCostCenters();
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));
      const costCenters = response?.data as ICostCenter[];
      const rootID: string = costCenters.find(({ parentID }: ICostCenter) => !parentID)?.ID ?? "";
      const newParent = costCenters.find((costCenter) => costCenter.name === childNames[0]);

      const newCostCenterName = `IntegrationTestCostCenter-${Utils.newID()}`;

      response = await costCenterAPI.create(newCostCenterName, null, rootID);
      response = await costCenterAPI.getCostCenter(response.data.ID);
      expect(response.status).to.equal(200);

      const newCostCenterID = response.data.ID;
      createdCostCenterIDs.push(newCostCenterID);

      // update with "parentCostCenterID"
      response = await costCenterAPI.patch(newCostCenterID, {
        parentCostCenterID: newParent?.ID,
      });
      Test.Expect.axiosSuccess(response);

      response = await costCenterAPI.getCostCenter(newCostCenterID);

      expect(response.data.parentID, "altered with parentCostCenterID").to.equal(newParent?.ID);

      // update with "parentID"
      response = await costCenterAPI.patch(newCostCenterID, { parentID: rootID });
      Test.Expect.axiosSuccess(response);
      response = await costCenterAPI.getCostCenter(newCostCenterID);
      expect(response.data.parentID, "altered with parentID").to.equal(rootID);
    });
  });

  describe("POST /costcenters/3.0/{costCenterID}/spenders", () => {
    it("should add a user to a costcenter", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const child = _.find(response?.data, ({ name }) => name == childNames[1]);

      const request2 = {
        method: "POST",
        url: `/costcenters/v3.0/${child.ID}/spenders`,
        data: {
          userID: sp.ID,
        },
      };

      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      expect(response2?.status).to.equal(204);

      // delay because sns events are not instant
      await new Promise((resolve) => setTimeout(resolve, 5000));

      // verify user record updated
      const found: boolean | null = await Utils.retryWithDelay(async (): Promise<boolean> => {
        const candidate = await Test.Users.getMe(environment, "v3.0", spCreds.accessToken);
        expect(candidate).to.exist;
        const { costCenters } = candidate;
        expect(_.isArray(costCenters));
        const match = _.find(costCenters, (cc) => cc.ID == child.ID);
        return !!match;
      });

      expect(found).to.be.true;
    });

    it("should remove a user from a costcenter", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0?cc=A",
      };
      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const child = _.find(response?.data, ({ name }) => name == childNames[1]);

      // add spender to another cost center because spender must be
      // atleast in one cost center
      const anotherChild = _.find(response?.data, ({ name }) => name == childNames[0]);
      const request2 = {
        method: "POST",
        url: `/costcenters/v3.0/${anotherChild.ID}/spenders`,
        data: {
          userID: sp.ID,
        },
      };
      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      expect(response2?.status).to.equal(204);

      const request3 = {
        method: "DELETE",
        url: `/costcenters/v3.0/${child.ID}/spenders/${sp.ID}`,
      };
      const response3 = await Test.callAPI(environment, fmAccessToken, request3);
      expect(response3?.status).to.equal(204);

      // verify they were removed
      const request4 = {
        method: "GET",
        url: "/costcenters/v3.0/me",
      };

      const response4 = await Test.callAPI(environment, spCreds.accessToken, request4);
      expect(response4?.status).to.equal(200);
      expect(response4?.data).to.exist;
      expect(_.isArray(response4?.data));
      const match = _.find(response4?.data, (cc) => cc.ID == child.ID);
      expect(!match).to.be.true;

      // delay because sns events are not instant
      await new Promise((resolve) => setTimeout(resolve, 5000));

      // verify user record updated
      const removed: boolean | null = await Utils.retryWithDelay(async (): Promise<boolean> => {
        const candidate = await Test.Users.getMe(environment, "v3.0", spCreds.accessToken);
        expect(candidate).to.exist;
        const { costCenters } = candidate;
        expect(_.isArray(costCenters));
        const match2 = _.find(costCenters, (cc) => cc.ID == child.ID);
        return !match2;
      });

      expect(removed).to.be.true;
    });
  });

  describe("PUT /costcenters/3.0/{costCenterID}/spenders", { timeout: 50000 }, () => {
    it("should add spender(s) to a costcenter", async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const child = _.find(response?.data, (costCenter) => {
        return costCenter.name == childNames[1];
      });
      expect(child).to.exist;

      const request2 = {
        method: "PUT",
        url: `/costcenters/v3.0/${child.ID}/spenders/`,
        data: {
          spenders: [sp.ID],
        },
      };

      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      expect(response2?.status).to.equal(204);

      // verify cost center record updated
      const test = new Test.CostCenters(environment, "v3.0", spCreds.accessToken);
      const found: boolean | null = await Utils.retryWithDelay(async (): Promise<boolean> => {
        const candidate = await test.getCostCenter(child.ID);
        expect(candidate).to.exist;
        const costCenterSpenders = candidate.data.spenders;
        expect(_.isArray(costCenterSpenders));
        return _.includes(costCenterSpenders, sp.ID);
      });

      expect(found).to.be.true;
    });

    it("should remove spender(s) from a costcenter", { timeout: 30000 }, async () => {
      const request = {
        method: "GET",
        url: "/costcenters/v3.0",
      };

      const response = await Test.callAPI(environment, fmAccessToken, request);
      expect(response?.status).to.equal(200);
      expect(response?.data).to.exist;
      expect(_.isArray(response?.data));

      const child = _.find(response?.data, ({ name }) => name == childNames[1]);
      console.log(`ADD spender ${sp.ID} to cost center ${child.ID}`);
      const request2 = {
        method: "PUT",
        url: `/costcenters/v3.0/${child.ID}/spenders`,
        data: {
          spenders: [sp.ID],
        },
      };

      const response2 = await Test.callAPI(environment, fmAccessToken, request2);
      expect(response2?.status).to.equal(204);

      console.log(`VERIFY spender ${sp.ID} is now in cost center ${child.ID}`);
      // verify user record updated
      const found: boolean | null = await Utils.retryWithDelay(async (): Promise<boolean> => {
        const candidate = await Test.Users.getMe(environment, "v3.0", spCreds.accessToken);
        expect(candidate).to.exist;
        const { costCenters } = candidate;
        expect(_.isArray(costCenters));
        const match = _.find(costCenters, (cc) => {
          return cc.ID == child.ID;
        });
        return !!match;
      });

      expect(found).to.be.true;
      console.log(`Spender ${sp.ID} verified in cost center ${child.ID}`);
      console.log(`REMOVE all spenders from cost center ${child.ID}`);

      // REMOVE spender from cost center
      const request3 = {
        method: "PUT",
        url: `/costcenters/v3.0/${child.ID}/spenders`,
        data: {
          spenders: [],
        },
      };
      const response3 = await Test.callAPI(environment, fmAccessToken, request3);
      expect(response3?.status).to.equal(204);

      console.log(`VERIFY spender ${sp.ID} removed from cost center ${child.ID}`);

      // verify user record updated
      const missing: boolean | null = await Utils.retryWithDelay(async (): Promise<boolean> => {
        const candidate = await Test.Users.getMe(environment, "v3.0", spCreds.accessToken);
        expect(candidate).to.exist;
        const { costCenters } = candidate;
        expect(_.isArray(costCenters));
        const match = _.find(costCenters, (cc) => cc.ID == child.ID);
        return !match;
      });

      expect(missing).to.be.true;
      console.log(`Spender ${sp.ID} verified removed from cost center ${child.ID}`);
    });
  });
});
