import * as fs from "fs";
import _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";
import { MongoInstance, transformToMongoID } from "@core/mongo";
import { Expect, Mocks } from "@core/test-utils";

import { API } from "../api";
import { Mongo } from "../mongo";
import * as OpenAPI from "../swagger.json";
import type { ICostCenter } from "../Types";
import { createUser, MockServiceRequest } from "./external-services";

const ctx = Mocks.getMockContext({
  service: "test-cost-centers",
  params: {
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS: Mocks.SNS,
    IsUnitTest: true,
    OpenAPI,
  },
  useLogger: true,
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

const api = new API(ctx.params);

const centerID = Utils.newID();

const userSP = createUser(centerID, [RoleCode.SP], "user2");
const userFM = createUser(centerID, [RoleCode.FM], "Finance Manager");
const userSP3 = createUser(centerID, [RoleCode.SP], "user3");
userSP3.toggles = [];
const userED = createUser(centerID, [RoleCode.SP, RoleCode.expenseDelegate], "Expense Delegate");
userED.hasToggle = (toggleName) => {
  return _.includes(userED.toggles, toggleName);
};
// userED is a delegate of user3
userED.delegateOf = [
  {
    ID: userSP3.ID,
    firstName: userSP3.firstName,
    lastName: userSP3.lastName,
  },
];

async function mockRequest(thisApi, request, thisCtx) {
  const { UnitTestRequest } = Mocks;

  request.showLogs = false;
  const result = await UnitTestRequest.callAPI(thisApi, request, thisCtx);

  return result;
}

function findCostCenterByName(costCenters, costCenterName) {
  return _.find(costCenters, (costCenter: any) => {
    return costCenter.name === costCenterName;
  });
}

async function getCostCenter(costCenterID, expectedStatusCode?) {
  const request = {
    httpMethod: "GET",
    url: "/v3.0/{costCenterID}",
    pathParams: { costCenterID },
  };

  const response = await mockRequest(api, request, ctx);
  if (expectedStatusCode) expect(response.statusCode).to.equal(expectedStatusCode);
  return response;
}

async function getCostCenters(thisCtx, searchString = "") {
  const response = await mockRequest(
    api,
    { httpMethod: "GET", url: "/v3.0", queryParams: { searchString } },
    thisCtx,
  );
  return response.statusCode === 200 ? response.body : null;
}

async function getCostCentersForUser(userID, thisCtx) {
  const request = {
    httpMethod: "GET",
    url: "/v3.0",
    queryParams: { userid: userID },
  };

  const response = await mockRequest(api, request, thisCtx);
  return response.statusCode === 200 ? response.body : null;
}

async function getMyCostCenters(thisCtx, delegateOf?) {
  const request = {
    httpMethod: "GET",
    url: "/v3.0/me",
    queryParams: {},
  };

  if (delegateOf) {
    // @ts-expect-error these parameters don't match signatures
    request.queryParams.delegateof = delegateOf;
  }

  const response = await mockRequest(api, request, thisCtx);
  return response;
}

async function getRootCostCenter(thisCtx, name = "Company") {
  const ccs = await getCostCenters(thisCtx);
  const rootCostCenter = findCostCenterByName(ccs, name);
  expect(rootCostCenter).to.exist;
  return rootCostCenter;
}

describe("Cost Centers Unit Tests", { sequential: true, timeout: 30000 }, () => {
  beforeAll(async () => {
    // Clear all data from local mongodb
    const instance = new MongoInstance(ctx);
    const costCenterCollection = await instance.getCollection("CostCenter");
    await costCenterCollection.deleteMany({});
  });

  afterAll(async () => {
    // Close mongodb connection
    await MongoInstance.close();
  });

  describe("POST /costcenters", () => {
    it("should create a root cost center when none exists", async () => {
      ctx.user = userFM;

      const request = {
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          name: "Company",
        },
      };

      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    });

    it("should fail to add a second root cost center", async () => {
      ctx.user = userFM;

      const request = {
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          name: "Company",
        },
      };

      const response = await mockRequest(api, request, ctx);
      Expect.httpInvalidRequest(response, "Invalid request. Root already exists.");
    });

    it("should add a child cost center", async () => {
      ctx.user = userFM;

      // get Root costcenter

      const rootCostCenter = await getRootCostCenter(ctx);

      const request = {
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          name: "Sales",
          parentCostCenterID: rootCostCenter.ID,
        },
      };

      // special overload requests mockRequest to NOT trigger the eventBus receive if call successful
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    });

    it("should add a child if parentID is provided", async () => {
      ctx.user = userFM;
      const rootCostCenter = await getRootCostCenter(ctx);

      const request = {
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          name: "Custom",
          parentID: rootCostCenter.ID,
        },
      };

      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    });

    it("should fail to create a duplicate cost center", async () => {
      ctx.user = userFM;

      const rootCostCenter = await getRootCostCenter(ctx);

      const request = {
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          name: "Sales",
          parentCostCenterID: rootCostCenter.ID,
        },
      };

      const response = await mockRequest(api, request, ctx);
      Expect.httpInvalidRequest(
        response,
        "Invalid request. The specified cost center already exists.",
      );
    });
  });

  describe("GET /costcenters", () => {
    beforeAll(async () => {
      const rootCostCenter = await getRootCostCenter(ctx);

      // Add initial data
      const instance = new MongoInstance(ctx);
      const costCenterCollection = await instance.getCollection("CostCenter");

      const archivedCostCenter = {
        _id: transformToMongoID(Utils.newID(), centerID),
        name: "Archived",
        archived: true,
        parentID: transformToMongoID(rootCostCenter.ID, centerID),
      };

      // @ts-expect-error these parameters don't match signatures
      await costCenterCollection.insertOne(archivedCostCenter);
    });

    it("should return an array of all cost centers for FM", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      expect(costCenters).toHaveLength(4);
    });

    it("should return an array of all cost centers based on search string", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx, "Sales");
      expect(costCenters).toHaveLength(1);
      expect(costCenters[0].name).toEqual("Sales");
    });

    it("should return an array of all cost centers based on search string (case-insensitive)", async () => {
      ctx.user = userFM;

      let costCenters = await getCostCenters(ctx, "ales");
      expect(costCenters).toHaveLength(1);
      expect(costCenters[0].name).toEqual("Sales");

      costCenters = await getCostCenters(ctx, "ALE");
      expect(costCenters).toHaveLength(1);
      expect(costCenters[0].name).toEqual("Sales");
    });

    it("should return an sorted array of costCenters by name when called by FM WITH", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const maySortedcostCenters = await getCostCenters(ctx);
      maySortedcostCenters.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      expect(maySortedcostCenters).to.deep.equal(costCenters);
    });

    it("should return no cost centers when the user is not assigned to a cost center", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCentersForUser(userSP.ID, ctx);

      expect(costCenters?.length).to.exist;
      expect(costCenters.length).to.equal(0);
    });

    // CV3-6478 return archived by default for backward compat
    it("should return an array of costCenters when called by FM WITH archived", async () => {
      ctx.user = userFM;

      const request = new Mocks.UnitTestRequest(api, "GET", "/v3.0", ctx);
      const response = await request.send();

      expect(response).to.exist;
      const items: ICostCenter[] = response.body;
      const containsArchived = _.find(items, (item) => {
        return item.archived == true;
      });
      expect(containsArchived).to.exist;
      // @ts-expect-error these parameters don't match signatures
      expect(containsArchived.name).to.equal("Archived");
      //expect(1 == response.length).to.be.true;
    });

    it("should return an array of costCenters when called by FM excluding ARCHIVED", async () => {
      ctx.user = userFM;

      const request = new Mocks.UnitTestRequest(api, "GET", "/v3.0", ctx);
      request.queryParams["archived"] = "false";
      const response = await request.send();

      expect(response).to.exist;
      const items: ICostCenter[] = response.body;
      const containsArchived = _.find(items, (item) => {
        return item.archived == true;
      });
      expect(containsArchived).to.not.exist;
    });

    // FIXME: this does not work (does "filter" param even exist any more?)
    it.fails("should return an array of one cost center for SP", async () => {
      ctx.user = userSP;

      const request = new Mocks.UnitTestRequest(api, "GET", "/v3.0", ctx);
      request.queryParams["filter"] = "me";
      const response = await request.send();

      expect(response.body).to.exist;
      expect(response.body).to.have.lengthOf(1);
    });
  });

  describe("GET /costcenters/me", () => {
    beforeAll(async () => {
      const rootCostCenter = await getRootCostCenter(ctx);

      // Add initial data
      const instance = new MongoInstance(ctx);
      const costCenterCollection = await instance.getCollection("CostCenter");

      const companyCostCenter = {
        _id: transformToMongoID(Utils.newID(), centerID),
        name: "Company",
        archived: false,
        parentID: transformToMongoID(rootCostCenter.ID, centerID),
      };

      // @ts-expect-error these parameters don't match signatures
      await costCenterCollection.insertOne(companyCostCenter);
    });

    it("should return costcenters of impersonated user to expense delegate", async () => {
      // as FM get all cost centers
      ctx.user = userFM;
      const costCenters = await getCostCenters(ctx);
      expect(costCenters?.length).to.exist;
      expect(costCenters.length).to.be.above(0);

      // as FM add spender user3 to the Company cost center
      const costCenter = findCostCenterByName(costCenters, "Company");
      const request = {
        httpMethod: "POST",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID: costCenter.ID },
        body: { userID: userSP3.ID },
      };
      const responseAdd = await mockRequest(api, request, ctx);
      expect(responseAdd.statusCode).to.equal(204);

      // as SP user3 get my costcenters
      ctx.user = userSP3;
      const oldResponse = await getMyCostCenters(ctx);
      expect(oldResponse.statusCode).to.equal(200);

      // as SP userED get my costcenters
      ctx.user = userED;
      const newResponse = await getMyCostCenters(ctx);
      expect(newResponse.statusCode).to.equal(200);

      // as SP userED get my costcenters again as delegate to user3
      const response = await getMyCostCenters(ctx, userSP3.ID);
      expect(response.statusCode).to.equal(200);

      // userED expects same response when acting as delegate for user3 as user3 calling for themselves
      expect(JSON.stringify(response.body)).to.equal(JSON.stringify(oldResponse.body));

      // userED expects different response when NOT acting as delegate for user3
      expect(JSON.stringify(response.body)).to.not.equal(JSON.stringify(newResponse.body));
    });
  });

  describe("GET /costcenters/export", () => {
    const dir = `${__dirname}/filesForTests`;
    const fileName = "export-CC.csv";
    const filePath = `${dir}/${fileName}`;

    beforeAll(() => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir);
      }
      if (fs.existsSync(filePath)) {
        fs.rmSync(filePath);
      }
    });

    afterAll(() => {
      if (fs.existsSync(filePath)) {
        fs.rmSync(filePath);
      }
    });

    it("Download CSV with cost centers", async () => {
      ctx.user = userFM;

      const request = {
        httpMethod: "GET",
        url: "/v3.0/export",
        queryParams: {},
      };

      const exportResponse = await mockRequest(api, request, ctx);
      expect(exportResponse.body).to.be.a("string");
      expect(exportResponse.statusCode).to.equal(200);
      const buffer = Buffer.from("\ufeff" + exportResponse.body);
      fs.writeFileSync(filePath, buffer, "utf8");
      let bufferFromFile;
      try {
        bufferFromFile = fs.readFileSync(filePath);
      } catch {
        bufferFromFile = "error";
      }
      expect(bufferFromFile).to.not.equal("error");
      expect(bufferFromFile.length).to.not.equal(0);
    });
  });

  describe("GET /costcenters/{costCenterID}", () => {
    it("should return not found when the cost center doesn't exist", async () => {
      ctx.user = userFM;

      const costCenterID = "be021153-aed8-40cc-b9a5-a25c4fab6f55"; // just a fake-but-valid uuid
      const response = await getCostCenter(costCenterID, 404);
      expect(response).to.exist;
    });

    it("should return the specified cost center when the cost center ID is valid", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const [firstCostCenter] = costCenters;

      const response = await getCostCenter(firstCostCenter.ID, 200);
      expect(response.body).to.exist;
    });
  });

  describe("PATCH /costcenters/v3.0/{costCenterID}", () => {
    it("should return 404 if invalid costCenterID", async () => {
      ctx.user = userFM;

      const costCenterID = "foo";

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID },
        body: { name: "new name" },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(404);
    });

    it("should return 400 if no body provided", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const [firstCostCenter] = costCenters;
      const costCenterID = firstCostCenter.ID;

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
    });

    it("should return 400 if empty body provided", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const [firstCostCenter] = costCenters;
      const costCenterID = firstCostCenter.ID;

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID },
        body: {},
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
    });

    it("should return 400 if trying to make a cost center's descendant into its parent", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const root = costCenters.find((costCenter) => _.isNil(costCenter.parentID));
      const notRoot = costCenters.find(
        (costCenter) => !_.isNil(costCenter.parentID) && !costCenter.archived,
      );
      const body = {
        parentID: notRoot.ID,
      };

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: root.ID },
        body,
      };

      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
    });

    it("should return 400 if PATCH would create a duplicate of an existing cost center", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      expect(costCenters.length > 1).to.be.true;
      const [firstCostCenter] = costCenters;
      const otherCostCenter = costCenters.at(-1);
      //const root = costCenters.find(costCenter => _.isNil(costCenter.parentID));

      // this should trigger a duplicate violation because they share a parent and have the same name
      const body = {
        ID: firstCostCenter.ID,
        parentCostCenterID: otherCostCenter.parentID,
        name: otherCostCenter.name,
      };

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body,
      };

      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
    });

    it("should return 200 if PATCH would specify unarchive (reactivation)", async () => {
      ctx.user = userFM;

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);

      // Archived cost center
      const archivedCostCenter = costCenters.find((costCenter) => costCenter.archived);

      let costCenter = await Mongo.getCostCenter(ctx, centerID, archivedCostCenter.ID);
      expect(costCenter?.archived == true).to.be.true;

      const body = {
        ID: archivedCostCenter.ID,
        archived: false,
        name: archivedCostCenter.name,
        spenderIDs: [],
        parentCostCenterID: archivedCostCenter.parentCostCenterID,
      };

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: archivedCostCenter.ID },
        body,
      };

      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body.archived == false).to.be.true;
      costCenter = await Mongo.getCostCenter(ctx, centerID, archivedCostCenter.ID);
      expect(costCenter?.archived == false).to.be.true;
    });

    it("should return 400 if try update archived cost center", async () => {
      ctx.user = userFM;
      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);

      // Archive cost center
      const costCenterForArchive = costCenters.find((costCenter) => costCenter.name === "Archived");
      const deleteRequest = {
        httpMethod: "DELETE",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: costCenterForArchive.ID },
      };
      let response = await mockRequest(api, deleteRequest, ctx);
      expect(response.statusCode == 204).to.be.true;

      let costCenter = await Mongo.getCostCenter(ctx, centerID, costCenterForArchive.ID);
      expect(costCenter?.archived == true).to.be.true;

      const body = {
        ID: costCenterForArchive.ID,
        name: costCenterForArchive.name,
        spenderIDs: [],
        parentCostCenterID: costCenterForArchive.parentID,
      };

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: costCenterForArchive.ID },
        body,
      };

      response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
      costCenter = await Mongo.getCostCenter(ctx, centerID, costCenterForArchive.ID);
      expect(costCenter?.archived == true).to.be.true;
    });

    it("should update the cost center name", async () => {
      ctx.user = userFM;

      const newName = "New Center ID";

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const firstCostCenter = costCenters.find((costCenter) => !costCenter.archived);

      let request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { name: newName },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal(newName);

      // change the name back to original
      request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { name: firstCostCenter.name },
      };
      response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal(firstCostCenter.name);
    });

    it("should update the cost center code", async () => {
      ctx.user = userFM;

      const newCode = "42";

      //Get all cost centers so we can get an ID.
      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const firstCostCenter = costCenters.find((costCenter) => !costCenter.archived);

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: {
          name: firstCostCenter.name,
          parentCostCenterID: firstCostCenter.parentID,
          externalID: newCode,
        },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.externalID).to.equal(newCode);
    });

    it("should update the cost center code if name is provided", async () => {
      ctx.user = userFM;

      const newCode = "42";

      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const firstCostCenter = costCenters.find((costCenter) => !costCenter.archived);

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { externalID: newCode, name: firstCostCenter.name },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.externalID).to.equal(newCode);
      expect(response.body.name).to.equal(firstCostCenter.name);
    });

    it("should update the cost center code if name is not provided", async () => {
      ctx.user = userFM;

      const newCode = "42";

      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const firstCostCenter = costCenters.find((costCenter) => !costCenter.archived);

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { externalID: newCode },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.externalID).to.equal(newCode);
      expect(response.body.name).to.equal(firstCostCenter.name);
    });

    it("should update the cost center name and trim it", async () => {
      ctx.user = userFM;

      const newName = " New Center ID ";

      const costCenters = await getCostCenters(ctx);
      expect(costCenters.length).to.not.equal(0);
      const firstCostCenter = costCenters.find((costCenter) => !costCenter.archived);

      let request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { name: newName },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal(newName.trim());

      // change the name back to original
      request = {
        httpMethod: "PATCH",
        url: "/v3.0/{costCenterID}",
        pathParams: { costCenterID: firstCostCenter.ID },
        body: { name: firstCostCenter.name },
      };
      response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.name).to.equal(firstCostCenter.name);
    });
  });

  describe("POST /costcenters/v3.0/{costCenterID}/spenders", () => {
    it("should add a spender to the cost center", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenter = findCostCenterByName(costCenters, "Company");

      const request = {
        httpMethod: "POST",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID: costCenter.ID },
        body: { userID: userSP.ID },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);

      response = await getCostCenter(costCenter.ID, 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;
    });

    it("should not add a duplicate spender to the cost center", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenter = findCostCenterByName(costCenters, "Company");

      const request = {
        httpMethod: "POST",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID: costCenter.ID },
        body: { userID: userSP.ID },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);
      response = await getCostCenter(costCenter.ID, 200);
      let users = _.filter(response.body.spenders, (spenderID) => {
        return spenderID === userSP.ID;
      });
      expect(users.length).to.equal(1);

      //Add the user again.
      response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);
      response = await getCostCenter(costCenter.ID, 200);
      users = _.filter(response.body.spenders, (spenderID) => {
        return spenderID === userSP.ID;
      });
      expect(users.length).to.equal(1);
    });
  });

  describe("PUT /costcenters/v3.0/{costCenterID}/spenders", () => {
    it("should add a spender to a cost center", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenterID = findCostCenterByName(costCenters, "Company").ID;
      const spenders = [];
      // @ts-expect-error these parameters don't match signatures
      spenders.push(userSP.ID);

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID },
        body: { spenders },
      };

      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);

      response = await getCostCenter(costCenterID, 200);
      expect(_.isArray(request.body.spenders)).to.be.true;
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;

      ctx.user = userSP;
      response = await getMyCostCenters(ctx);
    });
  });

  describe("PUT /costcenters/v3.0/{costCenterID}/spenders", () => {
    it("should return 400 if invalid body", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenterID = findCostCenterByName(costCenters, "Company").ID;
      const spenders = "invalid_request_body";

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID },
        body: { spenders },
      };

      const response = await mockRequest(api, request, ctx);
      expect(_.isArray(request.body.spenders)).to.be.false;
      expect(response.statusCode).to.equal(400);
    });
  });

  describe("PUT /costcenters/v3.0/{costCenterID}/spenders", () => {
    it("should return 404 if costCenter ID is invalid", async () => {
      ctx.user = userFM;

      const costCenterID = "invalid_cost_center_id";
      const spenders = [];

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/{costCenterID}/spenders",
        pathParams: { costCenterID },
        body: { spenders },
      };

      const response = await mockRequest(api, request, ctx);

      expect(response.statusCode).to.equal(404);
    });
  });

  describe("PUT /costcenters/v3.0/spenders/{userID}", () => {
    it("should add a spender to multiple cost centers", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenterIDs = [
        findCostCenterByName(costCenters, "Company").ID,
        findCostCenterByName(costCenters, "Sales").ID,
      ];
      const request = {
        httpMethod: "PUT",
        url: "/v3.0/spenders/{userID}",
        pathParams: { userID: userSP.ID },
        body: { costCenters: costCenterIDs },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);

      response = await getCostCenter(costCenterIDs[0], 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;
      response = await getCostCenter(costCenterIDs[1], 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;
    });
  });

  describe("PUT /costcenters/v3.0/spenders/{userID}", () => {
    it("should return 404 since costCenter ID is invalid", async () => {
      ctx.user = userFM;

      const costCenterIDs = [];
      // @ts-expect-error these parameters don't match signatures
      costCenterIDs.push("invalid_cost_center_id");

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/spenders/{userID}",
        pathParams: { userID: userSP.ID },
        body: { costCenters: costCenterIDs },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(404);
    });
  });

  describe("PUT /costcenters/v3.0/spenders/{userID}", () => {
    it("should return 400 if invalid body", async () => {
      ctx.user = userFM;

      const costCenterIDs = "invalid_cost_center_id";

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/spenders/{userID}",
        pathParams: { userID: userSP.ID },
        body: { costCenters: costCenterIDs },
      };
      const response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(400);
    });
  });

  describe("DELETE /costcenters/v3.0/{costCenterID}/spenders/{userID}", () => {
    it("should remove spender from the cost center", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenter = findCostCenterByName(costCenters, "Company");

      const request = {
        httpMethod: "DELETE",
        url: "/v3.0/{costCenterID}/spenders/{userID}",
        pathParams: { costCenterID: costCenter.ID, userID: userSP.ID },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);

      await Utils.wait(500);
      response = await getCostCenter(costCenter.ID, 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.false;
    });
  });

  describe("PUT /v3.0/bulk", () => {
    it("should add a spender to multiple cost centers", async () => {
      ctx.user = userFM;

      const costCenters = await getCostCenters(ctx);
      const costCenterIDs = [
        findCostCenterByName(costCenters, "Company").ID,
        findCostCenterByName(costCenters, "Sales").ID,
      ];

      const request = {
        httpMethod: "PUT",
        url: "/v3.0/bulk",
        body: { [userSP.ID]: costCenterIDs },
      };
      let response = await mockRequest(api, request, ctx);
      expect(response.statusCode).to.equal(204);

      response = await getCostCenter(costCenterIDs[0], 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;
      response = await getCostCenter(costCenterIDs[1], 200);
      expect(_.includes(response.body.spenders, userSP.ID)).to.be.true;
    });
  });
});
