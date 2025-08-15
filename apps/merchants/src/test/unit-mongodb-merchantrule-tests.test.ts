import { describe, expect } from "vitest";

import type { IMerchantRule } from "@core/center-sdk";
import { CIDError } from "@core/common";
import { fake } from "@core/fake-data";
import { testLog } from "@core/test-utils";

import { MongoMerchantRule } from "../MongoMerchantRule";
import { merchantRuleCollection } from "../schema";
import { beforeEach, it, setup } from "./setup-unit-tests";

const homeDepotMerchantID = fake.cid.ID();
const lowesMerchantID = fake.cid.ID();
const lowesMarketMerchantID = fake.cid.ID();

const testRules: IMerchantRule[] = [
  {
    ID: fake.cid.ID(),
    merchantID: homeDepotMerchantID,
    name: { regex: "^homedepot.com", not: false },
    mcc: { eq: "5200", not: false },
    enabled: true,
    weight: 1,
  },
  {
    ID: fake.cid.ID(),
    merchantID: homeDepotMerchantID,
    name: { regex: "^the home depot", not: false },
    mcc: { eq: "5200", not: false },
    enabled: true,
    weight: 1,
  },
  {
    ID: fake.cid.ID(),
    merchantID: homeDepotMerchantID,
    name: { eq: "homedepot", not: false },
    mcc: { eq: "6540", not: true },
    enabled: true,
    weight: 1,
  },
  {
    ID: fake.cid.ID(),
    merchantID: lowesMerchantID,
    name: { regex: "^lowe'?s\\b", not: false },
    mcc: { eq: "5200", not: false },
    enabled: true,
    weight: 1,
  },
  {
    ID: fake.cid.ID(),
    merchantID: lowesMerchantID,
    // this intentionally overlaps the regex rule above
    name: { eq: "lowe's hardware", not: false },
    mcc: { eq: "5200", not: false },
    enabled: true,
    weight: 2,
  },
  {
    ID: fake.cid.ID(),
    merchantID: lowesMarketMerchantID,
    name: { regex: "^lowe'?s\\b", not: false },
    mcc: { eq: "5411", not: false },
    enabled: true,
    weight: 1,
  },
  {
    ID: fake.cid.ID(),
    merchantID: lowesMarketMerchantID,
    // put "the" in front so we don't overlap with the regex rules
    name: { in: ["the lowes market", "the lowe's market"], not: false },
    mcc: { eq: "5411", not: false },
    enabled: true,
    weight: 1,
  },
  {
    // Make sure this remains the last entry in the list, as an "update" test expects this.
    // This high-weight disabled rule exists to ensure matching excludes disabled rules.
    ID: fake.cid.ID(),
    merchantID: fake.cid.ID(),
    name: { regex: ".", not: false },
    mcc: { regex: ".", not: false },
    enabled: false,
    weight: 99999,
  },
];

describe("Mongo MerchantRules", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: [merchantRuleCollection] });

    context.mongoMerchantRule = new MongoMerchantRule(context.ctx);

    try {
      const work: Promise<unknown>[] = [];
      for (const rule of testRules) {
        work.push(context.mongoMerchantRule.createMerchantRule(rule));
      }
      await Promise.all(work);
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      testLog(JSON.stringify(error, undefined, 2));
      throw error;
    }

    return runAfter;
  });

  describe("Create, retrieve, and delete MerchantRules", () => {
    it("should get merchantRule by ID", async ({ mongoMerchantRule }) => {
      const testRule = fake.helpers.arrayElement(testRules);
      const rule = await mongoMerchantRule.getMerchantRuleByID(testRule.ID);
      // @ts-expect-error TS18047
      expect(rule.ID).to.equal(testRule.ID);
      // @ts-expect-error TS18047
      expect(rule.merchantID).to.equal(testRule.merchantID);
    });

    it("should get merchantRules by merchantID", async ({ mongoMerchantRule }) => {
      const homeDepotRuleIDs = testRules
        .filter((rule) => rule.merchantID == homeDepotMerchantID)
        .map((rule) => rule.ID);
      const rules = await mongoMerchantRule.getMerchantRulesByMerchantID(homeDepotMerchantID);
      expect(rules).to.have.lengthOf(homeDepotRuleIDs.length);
      for (const rule of rules) {
        expect(
          homeDepotRuleIDs,
          "homeDepotRuleIDs should contain all matching rule IDs",
        ).to.contain(rule.ID);
      }
    });

    it("should delete a merchantRule", async ({ mongoMerchantRule }) => {
      // There are multiple home depot rules, so this is a good one to check for
      const homeDepotRuleIDs = testRules
        .filter((rule) => rule.merchantID == homeDepotMerchantID)
        .map((rule) => rule.ID);
      const idToDelete = fake.helpers.arrayElement(homeDepotRuleIDs);
      await mongoMerchantRule.deleteMerchantRule(idToDelete);
      const rules = await mongoMerchantRule.getMerchantRulesByMerchantID(homeDepotMerchantID);
      expect(rules).to.have.lengthOf(homeDepotRuleIDs.length - 1);
    });
  });

  describe("Update MerchantRule", () => {
    it("should update MerchantRule to enable it", async ({ mongoMerchantRule }) => {
      const rule = testRules.at(-1);
      // @ts-expect-error TS18048
      expect(rule.weight, "test data weight value has not been altered").to.equal(99999);
      // @ts-expect-error TS18048
      expect(rule.enabled, "test data enabled value has not been altered").to.be.false;

      // @ts-expect-error TS18048
      const updatedRule = await mongoMerchantRule.updateMerchantRule(rule.ID, {
        $set: { enabled: true },
      });
      expect(updatedRule.enabled).to.be.true;
    });
  });

  describe("Match MerchantRule", () => {
    it("should match regex rule (idx=0)", async ({ mongoMerchantRule }) => {
      const matches = await mongoMerchantRule.evaluateRules({ name: "homedepot.com", mcc: "5200" });
      expect(matches, "should find one match for homedepot.com").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(matches[0].merchantID, "merchantID should be home depot").to.equal(
        homeDepotMerchantID,
      );
      // @ts-expect-error TS2532
      expect(matches[0].ID, "rule id should match first rule").to.equal(testRules[0].ID);
    });

    it('should match "eq" rule with mcc exclusion (idx=2)', async ({ mongoMerchantRule }) => {
      const matchMCC = "5200";
      // @ts-expect-error TS2532
      expect(testRules[2].mcc.not, "test data mcc value has not been altered").to.be.true;
      // @ts-expect-error TS2532
      expect(testRules[2].mcc.eq, "test data mcc value has not been altered").to.not.equal(
        matchMCC,
      );

      let matches = await mongoMerchantRule.evaluateRules({
        // @ts-expect-error TS2532
        name: testRules[2].name.eq,
        // @ts-expect-error TS2532
        mcc: testRules[2].mcc.eq,
      }); // this has "not" so should not match
      expect(matches, "should not match with disallowed mcc").to.have.lengthOf(0);

      matches = await mongoMerchantRule.evaluateRules({
        // @ts-expect-error TS2532
        name: testRules[2].name.eq,
        mcc: matchMCC,
      });
      expect(matches, "should find one match for testRules[2].name.eq").to.have.lengthOf(1);
      // @ts-expect-error TS2532
      expect(matches[0].merchantID, "merchantID should be home depot").to.equal(
        homeDepotMerchantID,
      );
      // @ts-expect-error TS2532
      expect(matches[0].ID, "rule id should match expected rule").to.equal(testRules[2].ID);
    });

    it("should multi-match and sort by weight rule(idx=3,4)", async ({ mongoMerchantRule }) => {
      // @ts-expect-error TS2532
      expect(testRules[4].weight, "test data weight value has not been altered").to.be.greaterThan(
        // @ts-expect-error TS2532
        testRules[3].weight,
      );

      const matches = await mongoMerchantRule.evaluateRules({
        name: "lowe's hardware",
        mcc: "5200",
      });
      expect(matches, "should find two matches for lowe's hardware").to.have.lengthOf(2);
      // @ts-expect-error TS2532
      expect(matches[0].merchantID, "merchantID should be lowesMerchant").to.equal(lowesMerchantID);
      // @ts-expect-error TS2532
      expect(matches[0].ID, "First rule id should match higher weight rule").to.equal(
        // @ts-expect-error TS2532
        testRules[4].ID,
      );
      // @ts-expect-error TS2532
      expect(matches[0].weight, "First rule weight should match higher weight").to.equal(
        // @ts-expect-error TS2532
        testRules[4].weight,
      );
      // @ts-expect-error TS2532
      expect(matches[1].ID, "Second rule id should match expected rule").to.equal(testRules[3].ID);
    });

    it('should match "in" rule(idx=6)', async ({ mongoMerchantRule }) => {
      for (const idx of [0, 1]) {
        const matches = await mongoMerchantRule.evaluateRules({
          // @ts-expect-error TS2532
          name: testRules[6].name.in[idx].toUpperCase(),
          // @ts-expect-error TS2532
          mcc: testRules[6].mcc.eq,
        });
        expect(matches, `should find one match for testRules[5].name.in[${idx}]`).to.have.lengthOf(
          1,
        );
        // @ts-expect-error TS2532
        expect(matches[0].merchantID, "merchantID should be lowesMarketMerchant").to.equal(
          lowesMarketMerchantID,
        );
        // @ts-expect-error TS2532
        expect(matches[0].ID, "rule id should match expected rule").to.equal(testRules[6].ID);
      }
    });
  });
});
