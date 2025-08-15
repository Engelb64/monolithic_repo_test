import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode } from "@core/common";

import { Mongo } from "../mongo";
import { ctx, getAPIRequest, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

const postNewOrg = async function (orgID: string, name?: string) {
  const body = {
    name: name ?? "Name-" + orgID,
    currencyCode: "USD",
    timeZone: "Australia/Sydney",
  };
  const request = TestUtils.postOrg(body);
  const res = await request.send();
  expect(res.statusCode).to.equal(200);
};

describe("POST /organizations", () => {
  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);

    await Mongo.deleteAllOrgs(ctx);
  });

  afterAll(async () => {
    ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    await mongoAfter();
  });

  it("should find no orgs if none exists", async () => {
    const request = getAPIRequest("POST", "/v3.0/search/orgs/private");
    request.queryParams = { limit: -1 };
    const res = await request.send();
    expect(res.statusCode === 404).to.be.true;
  });

  it("should succeed when the organization doesn't exist", async () => {
    const body = {
      name: "Test",
      currencyCode: "USD",
      email: "text@email.com",
      timeZone: "America/Los_Angeles",
    };
    const request = TestUtils.postOrg(body);
    const res = await request.send();
    expect(res.statusCode).to.equal(200);
    expect(res.body.ID).to.exist;
  });

  it("should succeed when posting multiple orgs", { timeout: 60000 }, async () => {
    const orgCount = 18;
    for (let id = 0; id < orgCount; id++) {
      await postNewOrg(`UNIT_TEST${id}`);
    }

    const request = TestUtils.getAllOrgs();
    const response = await request.send();
    expect(response).to.exist;
    expect(response.body.items.length).to.equal(19);
  });

  it("should insert the test org", async () => {
    const body = {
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
    };

    const request = TestUtils.postOrg(body);
    const res = await request.send();
    expect(res.statusCode).to.equal(200);
  });
});
