import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { IOrganization } from "@core/center-sdk";
import { RoleCode } from "@core/common";

import { Mongo } from "../mongo";
import { ctx, getAPIRequest, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

const postNewOrg = async (name: string) => {
  const res = await TestUtils.postOrg({
    name,
    currencyCode: "USD",
    timeZone: "Australia/Sydney",
  }).send();
  expect(res.statusCode).to.equal(200);
};

const resourcePath = "/v3.0/search/{accountCode}/private";

describe("POST /search/{accountCode}/private", () => {
  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);
    try {
      await Mongo.deleteAllOrgs(ctx);

      const response = await TestUtils.postOrg({
        createdOn: "2018-10-01T23:04:56.478Z",
        currencyCode: "USD",
        name: "MockOrg",
        shippingAddress: {
          address1: "855 106th Ave NE, #100",
          city: "Bellevue",
          country: "USA",
          postalCode: "98004",
          state: "WA",
        },
        timeZone: "America/Los_Angeles",
      }).send();

      const orgID = response.body.ID;

      await TestUtils.verifyOrg(orgID).send();

      await TestUtils.postCardPrograms(orgID, "Comdata Credit", {
        accountCode: "testAccountCodeX",
        customerID: "testCustomerID",
      }).send();

      const orgNames = ["MockOrg", "Norton Utilities", "I'm a duck", "November Rain", "Bridges"];
      for (const index of [1, 2, 3, 4, 5]) {
        for (const name of orgNames) {
          await postNewOrg(`${name}_${index}`);
        }
      }
    } finally {
      ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    }
  });

  afterAll(async () => {
    await mongoAfter();
  });

  it("should fail the query if accountCode is not provided", async () => {
    const request = getAPIRequest("POST", resourcePath);
    request.pathParams = { accountCode: "" };
    const res = await request.send();
    expect(res.statusCode === 400).to.be.true;
  });

  it("should fail the query if org with given accountCode does not exist", async () => {
    const request = getAPIRequest("POST", resourcePath);
    request.pathParams = { accountCode: "Letterkenny" };
    const res = await request.send();
    expect(res.statusCode === 404).to.be.true;
  });
  // Serhii can we look at this test. for whatever reason it fails when run in parallel but not by itself
  it.skip("should succeed if org with given accountCode exists", async () => {
    const request = getAPIRequest("POST", resourcePath);
    request.pathParams = { accountCode: "testAccountCodeX" };
    const res = await request.send();
    expect(res.statusCode).to.equal(200);
    expect(res.body.name).to.equal("MockOrg");
    expect(res.body.cardPrograms[0].ID).to.equal("testAccountCodeX|testCustomerID");
  });

  it("should succeed the query if limit == -1", async () => {
    const request = getAPIRequest("POST", "/v3.0/search/orgs/private");
    request.queryParams = { limit: "-1", orgidsonly: true };
    const res = await request.send();
    const orgs: IOrganization[] = res.body;
    expect(res.statusCode === 200).to.be.true;
    expect(orgs.length).to.be.above(25);
  });
});
