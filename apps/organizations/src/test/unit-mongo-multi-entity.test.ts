import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Mongo } from "../mongo";
import { ctx, mongoAfter, secondTestOrg, testOrg } from "./setup-unit-tests";

describe("Multi Entity", () => {
  beforeAll(async () => {
    // Clear all orgs from local mongodb
    await Mongo.deleteAllOrgs(ctx);
    await Mongo.createOrg(ctx, testOrg);
    await Mongo.createOrg(ctx, secondTestOrg);
  });

  afterAll(async () => {
    await mongoAfter();
  });

  it("Mongo.getOrgsByIDs()", async () => {
    const response = await Mongo.getOrgsByIDs(ctx, [testOrg.ID, secondTestOrg.ID]);
    const isFirstOrgInResponse = response.some((org) => org.ID === testOrg.ID);
    const isSecondOrgInResponse = response.some((org) => org.ID === secondTestOrg.ID);
    expect(isFirstOrgInResponse).to.be.true;
    expect(isSecondOrgInResponse).to.be.true;
  });
});
