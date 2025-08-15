import * as uuid from "uuid";
import { beforeAll, describe, expect, it } from "vitest";

import { MongoInstance } from "@core/mongo";
import { Mocks } from "@core/test-utils";

import { Mongo } from "../mongo";
import type { ICostCenter } from "../Types";

const ctx = Mocks.getMockContext({
  service: "test-cost-centers",
  params: { IsUnitTest: true },
  useLogger: true,
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

const orgID = uuid.v4();
ctx.user.orgID = orgID;
const rootCostCenterID = uuid.v4();
const childCostCenterID = uuid.v4();

describe("Mongo Cost Center", () => {
  beforeAll(async () => {
    const instance = new MongoInstance(ctx);
    const costCenterCollection = await instance.getCollection("CostCenter");
    await costCenterCollection.deleteMany({});
  });

  it("root cost center should not exist", async () => {
    const isRootCostCenterExist = await Mongo.isRootCostCenterExists(ctx, orgID);
    expect(isRootCostCenterExist).to.equal(false);
  });

  it("should create cost center", async () => {
    await Mongo.createCostCenter(
      ctx,
      orgID,
      // @ts-expect-error these parameters don't match signatures
      {
        ID: rootCostCenterID,
        archived: false,
        name: "Test Cost Center",
        externalID: "testExternalID",
        parentID: null,
      } as ICostCenter,
    );

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: false,
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should not get cost center from another org", async () => {
    const costCenterID = uuid.v4();
    const anotherOrgID = uuid.v4();

    ctx.user.orgID = anotherOrgID;
    await Mongo.createCostCenter(ctx, anotherOrgID, {
      ID: costCenterID,
      archived: false,
      name: "Test Cost Center",
      externalID: "testExternalID",
      parentID: costCenterID,
    } as ICostCenter);

    ctx.user.orgID = orgID;
    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: false,
    });

    expect(costCenters.length).to.equal(1);
  });

  it("root cost center should exist", async () => {
    const isRootCostCenterExists = await Mongo.isRootCostCenterExists(ctx, orgID);
    expect(isRootCostCenterExists).to.equal(true);
  });

  it("cost center should exist by ID", async () => {
    const isCostCenterExists = await Mongo.isCostCenterExists(ctx, {
      orgID,
      ID: rootCostCenterID,
    });
    expect(isCostCenterExists).to.equal(true);
  });

  it("should create cost center with a parentID as root ID", async () => {
    await Mongo.createCostCenter(ctx, orgID, {
      ID: childCostCenterID,
      archived: false,
      name: "My Cost Center",
      externalID: "testExternalID2",
      parentID: rootCostCenterID,
    } as ICostCenter);
  });

  it("should get cost center by ID", async () => {
    const costCenter = await Mongo.getCostCenter(ctx, orgID, childCostCenterID);
    expect(costCenter?.name).to.equal("My Cost Center");
  });

  it("cost center should exist by name and parentID", async () => {
    const isCostCenterExists = await Mongo.isCostCenterExists(ctx, {
      orgID,
      name: "My Cost Center",
      parentID: rootCostCenterID,
    });

    expect(isCostCenterExists).to.equal(true);
  });

  it("should add spender", async () => {
    await Mongo.addUser(ctx, {
      orgID,
      costCenterID: childCostCenterID,
      userID: "spender1",
    });

    const costCenter = await Mongo.getCostCenter(ctx, orgID, childCostCenterID);
    expect(costCenter?.spenders?.length).to.equal(1);
  });

  it("should get cost centers for user", async () => {
    const costCenters = await Mongo.getCostCentersForUser(ctx, {
      orgID,
      userID: "spender1",
      archived: false,
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should update cost center", async () => {
    await Mongo.updateCostCenter(ctx, {
      orgID,
      ID: childCostCenterID,
      data: {
        archived: true,
      },
    });

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: false,
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should not include archived cost centers in getter for user", async () => {
    const costCenters = await Mongo.getCostCentersForUser(ctx, {
      orgID,
      userID: "spender1",
      archived: false,
    });

    expect(costCenters.length).to.equal(0);
  });

  it("should include archived cost centers in getter", async () => {
    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: true,
    });

    expect(costCenters.length).to.equal(2);
  });

  it("should include archived cost centers in getter for user", async () => {
    const costCenters = await Mongo.getCostCentersForUser(ctx, {
      orgID,
      userID: "spender1",
      archived: true,
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should get cost centers by spenderID", async () => {
    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: true,
      spenderID: "spender1",
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should get cost centers by array of cost centers IDs", async () => {
    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: true,
      costCenterIDs: [childCostCenterID],
    });

    expect(costCenters.length).to.equal(1);
  });

  it("should not include archived cost centers in count", async () => {
    const count = await Mongo.getCostCentersCount(ctx, orgID, false);
    expect(count).to.equal(1);
  });

  it("should include archived cost centers in count", async () => {
    const count = await Mongo.getCostCentersCount(ctx, orgID, true);
    expect(count).to.equal(2);
  });

  it("should count cost centers which includes specific spender", async () => {
    const count = await Mongo.countSpenderInCostCenters(ctx, orgID, "spender1");
    expect(count).to.equal(1);
  });

  it("should remove spender", async () => {
    await Mongo.removeUser(ctx, {
      orgID,
      costCenterID: childCostCenterID,
      userID: "spender1",
    });

    const costCenter = await Mongo.getCostCenter(ctx, orgID, childCostCenterID);
    // @ts-expect-error these parameters don't match signatures
    expect(costCenter.spenders.length).to.equal(0);
  });

  it("should delete cost center by ID", async () => {
    await Mongo.deleteCostCenter(ctx, orgID, childCostCenterID);
    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: true,
    });

    expect(costCenters.length).to.equal(1);
  });
});
