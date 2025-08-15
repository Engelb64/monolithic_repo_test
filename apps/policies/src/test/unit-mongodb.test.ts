import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MongoInstance } from "@core/mongo";

import { ctx, MONGO_COLLECTIONS, MONGO_DB_NAME, setupMongo, teardown } from "./setup-unit-tests";

let mongo;

const [TravelPolicy, TravelPolicyRuleGroup] = MONGO_COLLECTIONS;
describe("Expense policy", () => {
  beforeAll(async () => {
    await setupMongo();
    mongo = new MongoInstance(ctx, MONGO_DB_NAME);
  });

  afterAll(teardown);

  describe("Setup mongo collections", () => {
    it("TravelPolicy collection should be exist", async () => {
      // @ts-expect-error TS18048
      const isExist = await mongo.collectionExists(TravelPolicy.name);
      expect(isExist).to.be.true;
    });
    it("TravelPolicyGroupRule collection should be exist", async () => {
      // @ts-expect-error TS18048
      const isExist = await mongo.collectionExists(TravelPolicyRuleGroup.name);
      expect(isExist).to.be.true;
    });
  });
});
