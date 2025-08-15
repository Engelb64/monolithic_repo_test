import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { Mongo } from "../mongo";
import { ctx, mongoAfter, testOrg } from "./setup-unit-tests";

const customerID: string = Utils.newID();

describe("Dwolla persistance", () => {
  beforeAll(async () => {
    // Clear all orgs from local mongodb
    await Mongo.deleteAllOrgs(ctx);
    // Add test org to persist Dwolla info
    await Mongo.createOrg(ctx, testOrg);
  });

  afterAll(async () => {
    await mongoAfter();
  });

  it("Should add a Dwolla customerId to an org", async () => {
    await Mongo.addDwollaCustomer(ctx, testOrg.ID, customerID);
    const org = await Mongo.getOrgByID(ctx, testOrg.ID);
    expect(org.partnerFields?.dwolla?.customerID).to.equal(customerID);
  });

  let fundingSourceID: string;
  it("Should add a Dwolla funding-source to an org", async () => {
    fundingSourceID = Utils.newID();
    const body = {
      id: fundingSourceID,
    };
    const fundingSource = {
      id: fundingSourceID,
    };
    await Mongo.addDwollaFundingSource(ctx, testOrg.ID, body);
    const orgs = await Mongo.getAllOrgs(ctx);
    expect(orgs[0]?.partnerFields?.dwolla?.fundingSources[0]).to.deep.equal(fundingSource);
  });

  it("Should get Dwolla info for an org", async () => {
    const response = await Mongo.getDwollaCustomer(ctx, testOrg.ID);
    expect(response.customerID).to.equal(customerID);
    expect(response.isDirectReimbursable).to.equal(false);
  });

  it("Should update isDirectReimbursable field", async () => {
    const response = await Mongo.getDwollaCustomer(ctx, testOrg.ID);
    expect(response.customerID).to.equal(customerID);

    await Mongo.updateDwollaCustomer(ctx, testOrg.ID, {
      isDirectReimbursable: true,
    });
    const orgs = await Mongo.getAllOrgs(ctx);
    expect(orgs[0]?.partnerFields?.dwolla?.isDirectReimbursable).to.equal(true);
  });

  it("Should delete Dwolla info from an org", async () => {
    const response = await Mongo.getDwollaCustomer(ctx, testOrg.ID);
    expect(response.customerID).to.equal(customerID);

    await Mongo.deleteDwollaCustomer(ctx, testOrg.ID);
    const orgs = await Mongo.getAllOrgs(ctx);
    expect(orgs[0]?.partnerFields?.dwolla).to.not.exist;
  });
});
