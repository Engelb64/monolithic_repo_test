import { describe, expect } from "vitest";

import { allMCCs, MCCGroups } from "@core/merchants-sdk";

import { beforeEach, it, setup } from "./setup-unit-tests";

describe("Merchant API Tests: MCC", () => {
  beforeEach(async (context) => {
    return await setup(context, { withMongo: false });
  });

  it("Should get all MCCs", async ({ merchantsApi }) => {
    const response = await merchantsApi.getMCCs({
      expectedStatusCode: 200,
    });
    expect(response.body).toEqual(allMCCs);
  });

  it("Should get specific MCC", async ({ merchantsApi }) => {
    const testMCC = "4722";
    const response = await merchantsApi.getMCC({
      mcc: testMCC,
      expectedStatusCode: 200,
    });
    expect(response.body).toEqual(allMCCs[testMCC]);
  });

  it("Should get MCC Groups", async ({ merchantsApi }) => {
    const testGroup = "miscLodging";
    const testMCC = "4722";
    const response = await merchantsApi.getMCCGroups({
      expectedStatusCode: 200,
    });
    expect(response.body).toEqual(MCCGroups);
    // Sanity check that we are including the entire MCC record, not just the MCC string
    expect(response.body?.[testGroup]?.mccs[testMCC]).toEqual(allMCCs[testMCC]);
  });
});
