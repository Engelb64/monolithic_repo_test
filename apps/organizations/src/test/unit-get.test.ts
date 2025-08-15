import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { Mongo } from "../mongo";
import { ctx, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

let unitTestOrgID: string;

describe("GET /organizations/{organizationID}", () => {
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

  it("should fail when the specific org ID doesn't exist", async () => {
    const orgID = Utils.newID();
    const request = TestUtils.getOrg(orgID);
    // request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpResponse(response, 404, null);

    const msg: string = response.body.errorMessage;
    expect(msg.includes("Not found.")).to.be.true;
  });

  it("should succeed when the specified org ID exists", async () => {
    const request = TestUtils.getOrg(unitTestOrgID);

    const response = await request.send();
    Expect.httpResponse(response, 200, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.sandbox).to.equal(true);
    expect(response.body.name).to.exist;
  });
});
