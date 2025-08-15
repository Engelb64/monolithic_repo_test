import _ from "lodash";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

describe("GET /organizations", () => {
  const resourcePath = "/v3.0";

  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);
    try {
      await Mongo.deleteAllOrgs(ctx);

      const orgNames = ["MockOrg", "Norton Utilities", "I'm a duck", "November Rain", "Bridges"];

      for (const name of orgNames) {
        await postNewOrg(name);
      }
    } finally {
      ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    }
  });

  afterAll(async () => {
    await mongoAfter();
  });

  it("should return all organizations when no org ID is specified", async () => {
    const copy = _.cloneDeep(ctx.user);
    try {
      ctx.user.roles.push(RoleCode.CR);

      const request = TestUtils.getAllOrgs();
      const response = await request.send();
      expect(response).to.exist;
      expect(response.body.items.length > 0).to.be.true;
    } finally {
      ctx.user = copy;
    }
  });

  it("query should blow up for SP", async () => {
    const copy = _.cloneDeep(ctx.user);
    try {
      ctx.user.roles = [RoleCode.SP];

      const request = TestUtils.getAllOrgs();
      _.set(request, "queryParams.prefix", "banana");
      const response = await request.send();
      expect(response).to.exist;
      expect(response.statusCode == 403).to.be.true;
    } finally {
      ctx.user = copy;
    }
  });

  it("simple GET should succeed for SP but ONLY include their org", async () => {
    const copy = _.cloneDeep(ctx.user);
    try {
      ctx.user.roles = [RoleCode.CR];
      const orgs = await TestUtils.getAllOrgs().send();
      ctx.user.orgID = orgs.body.items[1].ID;
      ctx.user.roles = [RoleCode.SP];

      const response = await TestUtils.getAllOrgs().send();
      expect(response).to.exist;
      expect(response.statusCode == 200).to.be.true;
      expect(response.body.items.length).to.equal(1);
      const [responseOrg] = response.body.items;
      expect(responseOrg.ID).to.equal(ctx.user.orgID);
    } finally {
      ctx.user = copy;
    }
  });

  it("should only return the one that contains the prefix (MockOrg)", async () => {
    const copy = _.cloneDeep(ctx.user);
    try {
      ctx.user.roles.push(RoleCode.CR);

      const request = getAPIRequest("GET", resourcePath);
      request.queryParams = { prefix: "Mock" };
      const res = await request.send();
      expect(res).to.exist;
      const { items } = res.body;
      const found = items.find((item) => item.name.includes("MockOrg"));
      expect(found).to.exist;
    } finally {
      ctx.user = copy;
    }
  });

  it("should only return the one that contains the prefix (November Rain)", async () => {
    const copy = _.cloneDeep(ctx.user);
    try {
      ctx.user.roles.push(RoleCode.CR);

      const request = getAPIRequest("GET", resourcePath);
      request.queryParams = { prefix: "Novem" };
      const res = await request.send();

      expect(res).to.exist;
      const { items } = res.body;
      const found = items.find((item) => item.name.includes("November"));
      expect(found).to.exist;
    } finally {
      ctx.user = copy;
    }
  });
});
