import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode } from "@core/common";
import { Expect, type IHTTPResponse } from "@core/test-utils";

import { Mongo } from "../mongo";
import { ctx, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

let unitTestOrgID: string;

describe("PUT /organizations", () => {
  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);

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
      sandbox: true,
    }).send();

    unitTestOrgID = response.body.ID;
  });

  afterAll(async () => {
    ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    await mongoAfter();
  });

  it("should update when the organization exists", async () => {
    const body = {
      timeZone: "America/Los_Angeles",
      partnerFields: {
        spotnana: { name: "spotnana", orgID: "123BBQ", legalEntityID: "TBH" },
        test: { name: "test", orgID: "789BOB" },
      },
    };

    let request = TestUtils.putOrg(unitTestOrgID, body);
    let response: IHTTPResponse = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getOrg(unitTestOrgID);
    response = await request.send();
    Expect.httpSuccess<{ ID: string }>(response);
    expect(response.body.ID).to.equal(unitTestOrgID);
  });

  it("should delete a partner from partnerFields when set to null", async () => {
    const body = {
      timeZone: "America/Los_Angeles",
      partnerFields: {
        test: null,
      },
    };

    let request = TestUtils.putOrg(unitTestOrgID, body);
    let response: IHTTPResponse = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getOrg(unitTestOrgID);
    response = await request.send();
    Expect.httpSuccess<{ ID: string; partnerFields: { test: null } }>(response);
    const responseBody = response.body;
    expect(responseBody.ID).to.equal(unitTestOrgID);
    expect(responseBody.partnerFields.test).to.not.exist;
  });

  it("should add a partner from partnerFields when not set to null", async () => {
    const body = {
      timeZone: "America/Los_Angeles",
      partnerFields: {
        test: {
          name: "Test Partner",
          orgID: "XYZZY",
        },
      },
    };

    let request = TestUtils.putOrg(unitTestOrgID, body);
    let response: IHTTPResponse = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getOrg(unitTestOrgID);
    response = await request.send();
    Expect.httpSuccess<{ ID: string; partnerFields: { test: Record<string, string> } }>(response);
    const responseBody = response.body;
    expect(responseBody.ID).to.equal(unitTestOrgID);
    expect(responseBody.partnerFields.test).to.exist;
    expect(responseBody.partnerFields.test.orgID).to.equal("XYZZY");
  });

  it("should update a partner from partnerFields when it is changed", async () => {
    const body = {
      timeZone: "America/Los_Angeles",
      partnerFields: {
        test: {
          name: "Special Test Partner",
          orgID: "PLOUGH",
        },
      },
    };

    let request = TestUtils.putOrg(unitTestOrgID, body);
    let response: IHTTPResponse = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getOrg(unitTestOrgID);
    response = await request.send();
    Expect.httpSuccess<{ ID: string; partnerFields: { test: Record<string, string> } }>(response);
    const responseBody = response.body;
    expect(responseBody.ID).to.equal(unitTestOrgID);
    expect(responseBody.partnerFields.test).to.exist;
    expect(responseBody.partnerFields.test.orgID).to.equal("PLOUGH");
  });
});
