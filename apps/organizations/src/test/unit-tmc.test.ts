import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode } from "@core/common";

import { Mongo } from "../mongo";
import travelPartnersJSON from "../travelPartners.json";
import { ctx, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

describe("Should add travel partner configuration on an org with travel partners", () => {
  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);

    await Mongo.deleteAllOrgs(ctx);
  });

  afterAll(async () => {
    ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    await mongoAfter();
  });

  it("should return the names and auth link of those TMCs", async () => {
    const body = {
      createdOn: "2018-10-01T23:04:56.478Z",
      currencyCode: "CAD",
      name: "Time & Place Travelers",
      shippingAddress: {
        address1: "888 68th Ave NE, #888",
        city: "Bellevue",
        country: "USA",
        postalCode: "98004",
        state: "WS",
      },
      partnerFields: {
        spotnana: { name: "spotnana", orgID: "123BBQ", legalEntityID: "TBH" },
        test: { name: "test", orgID: "789BOB" },
      },
      timeZone: "America/Los_Angeles",
    };

    let request = TestUtils.postOrg(body);
    let res = await request.send();
    expect(res.statusCode).to.equal(200);
    const travelOrgId = res.body.ID;
    request = TestUtils.getOrg(travelOrgId);
    res = await request.send();
    expect(res.body.partnerFields).to.exist;
    for (const [partnerName, partnerData] of Object.entries(body.partnerFields)) {
      expect(res.body.partnerFields[partnerName].ssoLink).to.equal(
        travelPartnersJSON[ctx.env][partnerName].ssoLink,
      );
      expect(res.body.partnerFields[partnerName].label).to.equal(
        travelPartnersJSON[ctx.env][partnerName].label,
      );
      expect(res.body.partnerFields[partnerName].orgID).to.equal(partnerData.orgID);
      expect(res.body.partnerFields[partnerName].name).to.equal(partnerData.name);
      if (partnerName === "spotnana") {
        expect(res.body.partnerFields[partnerName].legalEntityID).to.equal(
          // @ts-expect-error type doesn't exist?
          partnerData.legalEntityID,
        );
      }
    }
  });
});
